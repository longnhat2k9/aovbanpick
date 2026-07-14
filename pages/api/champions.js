import { sql } from "../../lib/db";
import { uniqueSeedChampions } from "../../lib/seedChampions";

async function ensureSeeded() {
  const rows = await sql`SELECT COUNT(*)::int AS count FROM champions`;
  if (rows[0].count > 0) return;
  const seed = uniqueSeedChampions();
  for (let i = 0; i < seed.length; i++) {
    const [name, role] = seed[i];
    await sql`
      INSERT INTO champions (name, role, image_url, sort_order)
      VALUES (${name}, ${role}, '', ${i})
      ON CONFLICT (name) DO NOTHING
    `;
  }
}

export default async function handler(req, res) {
  try {
    if (req.method === "GET") {
      await ensureSeeded();
      const rows = await sql`SELECT id, name, image_url, role FROM champions ORDER BY sort_order ASC, name ASC`;
      return res.status(200).json({ champions: rows });
    }

    if (req.method === "POST") {
      const { name, image_url, role } = req.body || {};
      if (!name || !name.trim()) return res.status(400).json({ error: "Thiếu tên tướng" });
      const rows = await sql`
        INSERT INTO champions (name, image_url, role, sort_order)
        VALUES (${name.trim()}, ${image_url || ""}, ${role || ""}, 9999)
        ON CONFLICT (name) DO UPDATE SET image_url = EXCLUDED.image_url, role = EXCLUDED.role
        RETURNING id, name, image_url, role
      `;
      return res.status(200).json({ champion: rows[0] });
    }

    res.setHeader("Allow", ["GET", "POST"]);
    return res.status(405).end(`Method ${req.method} Not Allowed`);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: String(err.message || err) });
  }
}
