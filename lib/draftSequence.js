// Thứ tự 15 lượt Ban/Pick theo đúng bảng bạn cung cấp (4 cấm + 5 chọn mỗi bên = 18 ô,
// nhưng 1 vài lượt "Chọn 2 tướng" gộp 2 ô vào chung 1 lượt nên chỉ còn 15 dòng).
//
// GHI CHÚ: lượt 9 trong bảng gốc bạn gửi ghi "Chọn 1 tướng" (Đỏ), nhưng theo đó tổng số ô
// của đội Đỏ sẽ bị lệch (6 chọn / 3 cấm thay vì 5 chọn / 4 cấm). Mình đã đổi lượt 9 thành
// "Cấm 1 tướng" (Đỏ) để khớp đúng 4 cấm + 5 chọn mỗi đội — nếu ý bạn thực sự là "Chọn" thì
// sửa lại `{ team: "red", type: "ban", slots: [2] }` ở dòng thứ 9 bên dưới thành
// `{ team: "red", type: "pick", slots: [...] }` là được, các phần khác của app tự chạy theo.
//
// team: "blue" | "red"
// type: "ban" | "pick" | "swap"
// slots: mảng chỉ số ô (0-based) bị ảnh hưởng trong lượt này — 1 phần tử cho lượt chọn/cấm
// 1 tướng, 2 phần tử cho lượt "Chọn 2 tướng" (cả 2 ô sẽ được highlight cùng lúc).

export const DEFAULT_PHASES = [
  { team: "blue", type: "ban", slots: [0] }, // Lượt 1
  { team: "red", type: "ban", slots: [0] }, // Lượt 2
  { team: "blue", type: "ban", slots: [1] }, // Lượt 3
  { team: "red", type: "ban", slots: [1] }, // Lượt 4
  { team: "blue", type: "pick", slots: [0] }, // Lượt 5
  { team: "red", type: "pick", slots: [0, 1] }, // Lượt 6 — Chọn 2 tướng
  { team: "blue", type: "pick", slots: [1, 2] }, // Lượt 7 — Chọn 2 tướng
  { team: "red", type: "pick", slots: [2] }, // Lượt 8
  { team: "red", type: "ban", slots: [2] }, // Lượt 9 (đã sửa từ "Chọn" -> "Cấm", xem ghi chú trên)
  { team: "blue", type: "ban", slots: [2] }, // Lượt 10
  { team: "red", type: "ban", slots: [3] }, // Lượt 11
  { team: "blue", type: "ban", slots: [3] }, // Lượt 12
  { team: "red", type: "pick", slots: [3] }, // Lượt 13
  { team: "blue", type: "pick", slots: [3, 4] }, // Lượt 14 — Chọn 2 tướng
  { team: "red", type: "pick", slots: [4] }, // Lượt 15

  // Phase tinh chỉnh cuối (không bắt buộc dùng, chỉ để đổi vị trí 2 tướng đã pick cùng đội)
  { team: "both", type: "swap", slots: [] }
];

export function phaseLabel(phase) {
  if (!phase) return "—";
  const teamLabel =
    phase.team === "blue" ? "Đội Xanh" : phase.team === "red" ? "Đội Đỏ" : "Cả 2 đội";
  const count = phase.slots?.length || 1;
  if (phase.type === "ban") return `${teamLabel} — CẤM ${count > 1 ? count + " tướng" : "tướng"}`;
  if (phase.type === "pick") return `${teamLabel} — CHỌN ${count > 1 ? count + " tướng" : "tướng"}`;
  if (phase.type === "swap") return `${teamLabel} — Tinh chỉnh (đổi tướng)`;
  return teamLabel;
}
