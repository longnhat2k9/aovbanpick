import { sql } from "../../lib/db";
import { createDefaultState } from "../../lib/defaultState";
import { DEFAULT_PHASES } from "../../lib/draftSequence";

// GET  -> trả về state hiện tại (tạo mới nếu chưa có dòng nào)
// POST -> ghi đè toàn bộ state (body = { data: {...} })
// PATCH-> merge nông (shallow) 1 phần state (body = { patch: {...} }) — tiện cho các
//         thao tác nhỏ như bật/tắt timer mà không cần gửi lại toàn bộ object.
//
// QUAN TRỌNG (2 lớp bảo vệ chống lệch schema giữa code mới và dữ liệu cũ trong DB):
//
// 1) `phases` (thứ tự các lượt ban/pick) KHÔNG bao giờ tin theo dữ liệu đã lưu trong DB —
//    luôn bị ép về đúng DEFAULT_PHASES đang có trong code (lib/draftSequence.js).
//
// 2) Mỗi khi thêm field MỚI vào lib/defaultState.js (ví dụ `audio`, `control.bgMusicPlaying`,
//    `control.soundEvent`...), các trận đấu đã được tạo trong DB TỪ TRƯỚC sẽ không tự có field
//    đó → gây lỗi "Cannot read properties of undefined" ở giao diện. Để tránh việc này lặp lại
//    mỗi lần thêm tính năng mới, `withDefaults()` bên dưới sẽ đắp (deep-merge) dữ liệu đã lưu
//    LÊN TRÊN 1 bộ khung mặc định đầy đủ (createDefaultState()) trước khi trả về / trước khi
//    lưu — field nào DB đã có thì giữ nguyên giá trị đã lưu, field nào DB chưa có thì tự điền
//    giá trị mặc định, không cần chỉnh gì thêm ở phía client hay xoá dữ liệu trong Neon.
function withDefaults(data) {
  return deepMerge(createDefaultState(), data || {});
}
function withCurrentPhases(data) {
  return { ...data, phases: DEFAULT_PHASES };
}
function normalize(data) {
  return withCurrentPhases(withDefaults(data));
}

async function getOrCreateState() {
  const rows = await sql`SELECT data FROM match_state WHERE id = 1`;
  if (rows.length > 0) return normalize(rows[0].data);
  const initial = createDefaultState();
  await sql`INSERT INTO match_state (id, data) VALUES (1, ${JSON.stringify(initial)}::jsonb)
            ON CONFLICT (id) DO NOTHING`;
  return normalize(initial);
}

export default async function handler(req, res) {
  try {
    if (req.method === "GET") {
      const data = await getOrCreateState();
      return res.status(200).json({ data, serverTime: Date.now() });
    }

    if (req.method === "POST") {
      const { data } = req.body || {};
      if (!data) return res.status(400).json({ error: "Thiếu field 'data'" });
      const normalized = normalize(data);
      normalized.updatedAt = Date.now();
      await sql`
        INSERT INTO match_state (id, data, updated_at)
        VALUES (1, ${JSON.stringify(normalized)}::jsonb, now())
        ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()
      `;
      return res.status(200).json({ data: normalized, serverTime: Date.now() });
    }

    if (req.method === "PATCH") {
      const { patch } = req.body || {};
      if (!patch) return res.status(400).json({ error: "Thiếu field 'patch'" });
      const current = await getOrCreateState();
      const merged = normalize(deepMerge(current, patch));
      merged.updatedAt = Date.now();
      await sql`
        INSERT INTO match_state (id, data, updated_at)
        VALUES (1, ${JSON.stringify(merged)}::jsonb, now())
        ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()
      `;
      return res.status(200).json({ data: merged, serverTime: Date.now() });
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
