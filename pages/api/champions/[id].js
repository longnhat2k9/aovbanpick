import { sql } from "../../../lib/db";

export default async function handler(req, res) {
  const { id } = req.query;
  const champId = parseInt(id, 10);
  if (!Number.isFinite(champId)) return res.status(400).json({ error: "id không hợp lệ" });

  try {
    if (req.method === "PUT") {
      const { name, image_url, role } = req.body || {};
      const rows = await sql`
        UPDATE champions
        SET name = COALESCE(${name}, name),
            image_url = COALESCE(${image_url}, image_url),
            role = COALESCE(${role}, role)
        WHERE id = ${champId}
        RETURNING id, name, image_url, role
      `;
      if (rows.length === 0) return res.status(404).json({ error: "Không tìm thấy tướng" });
      return res.status(200).json({ champion: rows[0] });
    }

    if (req.method === "DELETE") {
      await sql`DELETE FROM champions WHERE id = ${champId}`;
      return res.status(200).json({ ok: true });
    }

    res.setHeader("Allow", ["PUT", "DELETE"]);
    return res.status(405).end(`Method ${req.method} Not Allowed`);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: String(err.message || err) });
  }
}
