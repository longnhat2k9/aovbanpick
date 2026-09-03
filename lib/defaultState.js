import { DEFAULT_PHASES } from "./draftSequence";

// GHI CHÚ VỀ MÔ HÌNH DỮ LIỆU
// Theo luật thi đấu Liên Quân Mobile, 2 đội sẽ ĐỔI BÊN (xanh/đỏ) giữa các ván đấu
// trong 1 trận (BoX). Vì vậy thông tin đội (tên, logo, đội hình, tỉ số) được lưu độc
// lập theo "team A / team B", còn "xanh / đỏ" chỉ là 1 lựa chọn cho VÁN ĐẤU HIỆN TẠI
// (chọn ở Phần 5 - Cột 1). Cấm/chọn tướng (draft) và Last Pick vẫn hiển thị theo
// bên xanh/đỏ trên khung hình (đúng như layout đã thiết kế), nhưng lịch sử tướng đã
// dùng (Last Pick) được lưu theo team A/B để không bị lẫn khi đổi bên.

function emptyTeam(name) {
  return {
    name,
    logo: "",
    lineup: ["", "", "", "", ""],
    score: 0
  };
}

function emptySide() {
  return {
    bans: [null, null, null, null],
    picks: [null, null, null, null, null]
  };
}

export function createDefaultState() {
  return {
    matchInfo: {
      roundName: "AOGS26 — Vòng bảng",
      bo: "Bo3",
      gameNumber: 1
    },
    teams: {
      A: emptyTeam("Team A"),
      B: emptyTeam("Team B")
    },
    // A hay B đang đứng bên Xanh trong ván hiện tại. Bên còn lại tự động là Đỏ.
    blueSide: "A",
    draft: {
      blue: emptySide(),
      red: emptySide()
    },
    lastPicks: {
      // mỗi phần tử là 1 ván đã đấu, 5 ô/ván — lưu theo team A/B (không theo bên)
      A: [[null, null, null, null, null]],
      B: [[null, null, null, null, null]]
    },
    control: {
      phaseSeconds: 30,
      currentPhaseIndex: 0,
      timer: {
        remainingSeconds: 30,
        running: false,
        lastStartedAt: null
      },
      // true từ lúc bấm Start (lần đầu) tới lúc bấm Reset — overlay dựa vào cờ này để
      // phát/dừng nhạc nền, độc lập với việc Stop/Continue tạm dừng đồng hồ đếm giờ.
      bgMusicPlaying: false,
      // true từ lúc bấm Start tới lúc bấm Reset — quyết định overlay hiện khối Ban/Pick +
      // Last Pick hay chỉ hiện màn hình chờ (tên đội + tỉ số).
      draftStarted: false,
      // Bật/tắt hiển thị khối Last Pick (G1-G6) trên overlay — điều khiển bằng nút riêng ở
      // Cột 3, độc lập với draftStarted.
      showLastPick: true,
      // Bật/tắt hiển thị khối Ban/Pick (bảng tỉ số ở giữa vẫn luôn hiện) — điều khiển bằng
      // nút riêng ở Cột 3, độc lập với draftStarted.
      showBanPick: true,
      // Sự kiện âm thanh 1 lần (ban/pick vừa chốt xong) — overlay lắng nghe thay đổi
      // `id` để phát hiệu ứng đúng 1 lần, không phát lại khi poll trùng dữ liệu cũ.
      soundEvent: { type: null, id: 0 }
    },
    audio: {
      bgMusicUrl: "",
      banSoundUrl: "",
      pickSoundUrl: ""
    },
    phases: DEFAULT_PHASES,
    updatedAt: Date.now()
  };
}
