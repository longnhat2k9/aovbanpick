// Thứ tự các phase Ban/Pick mặc định — mô phỏng theo thể thức phổ biến của các giải
// đấu Liên Quân Mobile (4 lượt cấm + 5 lượt chọn mỗi bên, có thêm phase "swap" cuối
// để đổi 2 tướng đã chọn trong cùng 1 đội).
//
// LƯU Ý QUAN TRỌNG: quy định ban-pick chi tiết của từng giải (bao gồm AOGS26) có thể
// khác nhau và có thể thay đổi theo mùa giải. Hãy đối chiếu với luật thi đấu chính thức
// của giải bạn đang cast và chỉnh lại mảng bên dưới cho khớp nếu cần — mỗi phần tử là
// 1 bước trong quy trình, cứ thêm/bớt/sắp xếp lại là đủ, phần còn lại của app sẽ tự
// chạy theo danh sách này (Next / Previous chỉ đơn giản là đi tới/lui trong mảng).
//
// team: "blue" | "red"
// type: "ban" | "pick" | "swap"
// slot: chỉ số ô (0-based) trong hàng ban (0-3) hoặc hàng pick (0-4) của đội đó

export const DEFAULT_PHASES = [
  // Ban phase 1 (2 lượt / đội)
  { team: "blue", type: "ban", slot: 0 },
  { team: "red", type: "ban", slot: 0 },
  { team: "blue", type: "ban", slot: 1 },
  { team: "red", type: "ban", slot: 1 },

  // Pick phase 1 (3 lượt / đội)
  { team: "blue", type: "pick", slot: 0 },
  { team: "red", type: "pick", slot: 0 },
  { team: "red", type: "pick", slot: 1 },
  { team: "blue", type: "pick", slot: 1 },
  { team: "blue", type: "pick", slot: 2 },
  { team: "red", type: "pick", slot: 2 },

  // Ban phase 2 (2 lượt / đội)
  { team: "red", type: "ban", slot: 2 },
  { team: "blue", type: "ban", slot: 2 },
  { team: "red", type: "ban", slot: 3 },
  { team: "blue", type: "ban", slot: 3 },

  // Pick phase 2 (2 lượt / đội)
  { team: "red", type: "pick", slot: 3 },
  { team: "blue", type: "pick", slot: 3 },
  { team: "blue", type: "pick", slot: 4 },
  { team: "red", type: "pick", slot: 4 },

  // Phase tinh chỉnh / đổi tướng cuối (không bắt buộc dùng)
  { team: "both", type: "swap", slot: null }
];

export function phaseLabel(phase) {
  if (!phase) return "—";
  const teamLabel =
    phase.team === "blue" ? "Đội Xanh" : phase.team === "red" ? "Đội Đỏ" : "Cả 2 đội";
  if (phase.type === "ban") return `${teamLabel} — CẤM tướng`;
  if (phase.type === "pick") return `${teamLabel} — CHỌN tướng`;
  if (phase.type === "swap") return `${teamLabel} — Tinh chỉnh (đổi tướng)`;
  return teamLabel;
}
