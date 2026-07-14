// Chạy 1 lần để tạo bảng trong Neon Postgres:
//   DATABASE_URL="postgres://...neon..." node scripts/init-db.js
// hoặc: đặt DATABASE_URL trong file .env.local rồi chạy `npm run db:init`
require("dotenv").config({ path: ".env.local" });
const fs = require("fs");
const path = require("path");
const { neon } = require("@neondatabase/serverless");

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("Thiếu biến môi trường DATABASE_URL. Hãy set trong .env.local hoặc truyền trực tiếp khi chạy lệnh.");
    process.exit(1);
  }
  const sql = neon(process.env.DATABASE_URL);
  const schema = fs.readFileSync(path.join(__dirname, "..", "lib", "schema.sql"), "utf8");
  const statements = schema
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const stmt of statements) {
    await sql(stmt);
  }
  console.log("✅ Đã tạo xong bảng match_state và champions trong database.");
}

main().catch((err) => {
  console.error("❌ Lỗi khi khởi tạo database:", err);
  process.exit(1);
});
