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
      }
    },
    phases: DEFAULT_PHASES,
    updatedAt: Date.now()
  };
}
