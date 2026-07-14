import { sql } from "../../lib/db";
import { createDefaultState } from "../../lib/defaultState";

// GET  -> trả về state hiện tại (tạo mới nếu chưa có dòng nào)
// POST -> ghi đè toàn bộ state (body = { data: {...} })
// PATCH-> merge nông (shallow) 1 phần state (body = { patch: {...} }) — tiện cho các
//         thao tác nhỏ như bật/tắt timer mà không cần gửi lại toàn bộ object.

async function getOrCreateState() {
  const rows = await sql`SELECT data FROM match_state WHERE id = 1`;
  if (rows.length > 0) return rows[0].data;
  const initial = createDefaultState();
  await sql`INSERT INTO match_state (id, data) VALUES (1, ${JSON.stringify(initial)}::jsonb)
            ON CONFLICT (id) DO NOTHING`;
  return initial;
}

export default async function handler(req, res) {
  try {
    if (req.method === "GET") {
      const data = await getOrCreateState();
      return res.status(200).json({ data });
    }

    if (req.method === "POST") {
      const { data } = req.body || {};
      if (!data) return res.status(400).json({ error: "Thiếu field 'data'" });
      data.updatedAt = Date.now();
      await sql`
        INSERT INTO match_state (id, data, updated_at)
        VALUES (1, ${JSON.stringify(data)}::jsonb, now())
        ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()
      `;
      return res.status(200).json({ data });
    }

    if (req.method === "PATCH") {
      const { patch } = req.body || {};
      if (!patch) return res.status(400).json({ error: "Thiếu field 'patch'" });
      const current = await getOrCreateState();
      const merged = deepMerge(current, patch);
      merged.updatedAt = Date.now();
      await sql`
        INSERT INTO match_state (id, data, updated_at)
        VALUES (1, ${JSON.stringify(merged)}::jsonb, now())
        ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()
      `;
      return res.status(200).json({ data: merged });
    }

    res.setHeader("Allow", ["GET", "POST", "PATCH"]);
    return res.status(405).end(`Method ${req.method} Not Allowed`);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: String(err.message || err) });
  }
}

function deepMerge(target, source) {
  if (Array.isArray(source)) return source;
  if (typeof source !== "object" || source === null) return source;
  const out = { ...target };
  for (const key of Object.keys(source)) {
    if (
      typeof source[key] === "object" &&
      source[key] !== null &&
      !Array.isArray(source[key]) &&
      typeof target?.[key] === "object" &&
      target[key] !== null
    ) {
      out[key] = deepMerge(target[key], source[key]);
    } else {
      out[key] = source[key];
    }
  }
  return out;
}
