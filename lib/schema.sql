-- Bảng lưu trạng thái ban-pick hiện tại (chỉ có đúng 1 dòng, id = 1)
CREATE TABLE IF NOT EXISTS match_state (
  id INTEGER PRIMARY KEY DEFAULT 1,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT single_row CHECK (id = 1)
);

-- Bảng danh sách tướng (dùng cho Phần 4 + bộ chọn tướng ở Phần 2/3)
CREATE TABLE IF NOT EXISTS champions (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  image_url TEXT DEFAULT '',
  role TEXT DEFAULT '',
  sort_order INTEGER DEFAULT 0
);
