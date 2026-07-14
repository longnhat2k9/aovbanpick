import { neon } from "@neondatabase/serverless";

// Dùng chung 1 connection string cho toàn bộ API routes.
// DATABASE_URL lấy từ Neon, khai báo trong .env.local (local) hoặc Vercel Env Variables (production).
if (!process.env.DATABASE_URL) {
  console.warn(
    "[db] Chưa cấu hình DATABASE_URL — các API /api/state và /api/champions sẽ báo lỗi cho tới khi bạn set biến môi trường này."
  );
}

export const sql = neon(process.env.DATABASE_URL || "");
