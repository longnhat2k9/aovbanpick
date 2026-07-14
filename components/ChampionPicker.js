import { useMemo, useState } from "react";
import ChampionAvatar from "./ChampionAvatar";

// Modal chọn tướng — dùng cho cả ô Ban, ô Pick (Draft) và ô Last Pick.
// disabledNames: các tướng không được chọn nữa (đã bị cấm/đã chọn ở ván trước, v.v.)
export default function ChampionPicker({ champions, onSelect, onClose, disabledNames = [] }) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return champions;
    return champions.filter(
      (c) => c.name.toLowerCase().includes(q) || (c.role || "").toLowerCase().includes(q)
    );
  }, [champions, query]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="bg-arena-panel border border-arena-line rounded-lg w-full max-w-2xl max-h-[80vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-3 border-b border-arena-line flex items-center gap-2">
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm tướng theo tên hoặc vai trò..."
            className="flex-1 bg-arena-panel2 border border-arena-line rounded px-3 py-2 text-sm outline-none focus:border-arena-gold"
          />
          <button
            onClick={() => onSelect(null)}
            className="text-xs px-3 py-2 rounded border border-arena-line hover:border-red-500 hover:text-red-400"
          >
            Xoá ô
          </button>
          <button
            onClick={onClose}
            className="text-xs px-3 py-2 rounded border border-arena-line hover:bg-arena-panel2"
          >
            Đóng
          </button>
        </div>
        <div className="p-3 overflow-y-auto scrollbar-thin grid grid-cols-4 sm:grid-cols-6 gap-2">
          {filtered.map((c) => {
            const disabled = disabledNames.includes(c.name);
            return (
              <button
                key={c.id}
                disabled={disabled}
                onClick={() => onSelect(c.name)}
                className={`flex flex-col items-center gap-1 p-1 rounded border ${
                  disabled
                    ? "border-transparent opacity-30 cursor-not-allowed"
                    : "border-transparent hover:border-arena-gold hover:bg-arena-panel2"
                }`}
                title={disabled ? "Tướng này đang không khả dụng" : c.name}
              >
                <ChampionAvatar name={c.name} imageUrl={c.image_url} size={56} />
                <span className="text-[11px] text-center leading-tight truncate w-full">{c.name}</span>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <div className="col-span-full text-center text-sm text-arena-line py-8">
              Không tìm thấy tướng nào. Vào Phần 4 để thêm tướng mới.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
