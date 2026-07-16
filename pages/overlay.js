import { useMemo } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import { useMatchState, useChampions, computeRemainingSeconds, useDraftAudio } from "../lib/hooks";

// Trang dán vào OBS Browser Source (nền trong suốt).
// Bố cục mặc định (?view=all hoặc không truyền view) = 1 khối HUD gọn duy nhất, giống ảnh mẫu:
//   Hàng trên (mỏng)  : icon CẤM tướng (đen trắng, nhỏ) — trái + phải, ở giữa là thanh thời
//                        gian co dần từ 2 đầu vào giữa (không có chữ số giây / tên phase).
//   Hàng dưới (chính) : 5 thẻ CHỌN tướng mỗi bên (ảnh tướng lớn + tên người chơi) hai bên,
//                        ở giữa là bảng: tên vòng đấu, logo 2 đội + VS, tỉ số + thể thức (BoX).
//
// Nếu muốn dùng dải Last Pick (ván trước) làm 1 Browser Source riêng, gán ?view=lastpick.
export default function OverlayPage() {
  const router = useRouter();
  const view = router.query.view || "all";
  const { state, loading, error } = useMatchState(1000);
  const { champions } = useChampions();

  const imageFor = (name) => champions.find((c) => c.name === name)?.image_url || null;

  const currentPhase = useMemo(() => (state ? state.phases[state.control.currentPhaseIndex] : null), [state]);
  const remaining = state ? computeRemainingSeconds(state.control.timer) : 0;
  const remainingPct = state ? Math.max(0, Math.min(100, (remaining / state.control.phaseSeconds) * 100)) : 0;

  // Chỉ phát âm thanh ở overlay chính (Ban/Pick) — tránh phát trùng nếu bạn còn mở thêm
  // 2 overlay Last Pick riêng (lastpick-a / lastpick-b) làm Browser Source khác trong OBS.
  const audioEnabled = !["lastpick", "lastpick-a", "lastpick-b"].includes(view);
  useDraftAudio(state, audioEnabled);

  if (loading || (!state && !error)) return null;

  if (!state && error) {
    return <div className="p-4 text-red-400 bg-black/70 rounded w-fit text-sm font-body">Overlay lỗi: {error}</div>;
  }

  const redSide = state.blueSide === "A" ? "B" : "A";

  if (view === "lastpick") {
    return (
      <div className="min-h-screen bg-transparent text-white font-body p-3 flex items-start justify-between">
        <LastPickCorner state={state} teamKey={state.blueSide} imageFor={imageFor} align="left" />
        <LastPickCorner state={state} teamKey={redSide} imageFor={imageFor} align="right" />
      </div>
    );
  }

  if (view === "lastpick-a" || view === "lastpick-b") {
    const teamKey = view === "lastpick-a" ? "A" : "B";
    return (
      <div className="min-h-screen bg-transparent text-white font-body p-3">
        <TeamLastPickPanel state={state} teamKey={teamKey} imageFor={imageFor} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent text-white font-body flex items-end justify-center p-2">
      <Head>
        <title>AOV Ban Pick — Overlay</title>
      </Head>
      <DraftHud state={state} imageFor={imageFor} currentPhase={currentPhase} remainingPct={remainingPct} redSide={redSide} />
    </div>
  );
}

// ---------------------------------------------------------------------------------------
// Khối HUD chính: ban (trên) + pick + bảng trận đấu (dưới), gộp thành 1 dải gọn
// ---------------------------------------------------------------------------------------
const CARD_W = 92; // bề rộng 1 thẻ pick, dùng để căn hàng ban thẳng hàng phía trên
const SIDE_W = CARD_W * 5;
const CENTER_W = 260;

function DraftHud({ state, imageFor, currentPhase, remainingPct, redSide }) {
  const blue = state.teams[state.blueSide];
  const red = state.teams[redSide];

  return (
    <div className="bg-black/70 rounded-md overflow-hidden border border-white/10">
      {/* hàng trên: thanh thời gian chạy full chiều ngang (sát viền trái/phải, co dần vào giữa) */}
      <div className="relative" style={{ height: 26 }}>
        <div className="absolute left-0 right-0 bottom-0 h-[3px] bg-white/10 overflow-hidden">
          <div
            className="h-full mx-auto bg-arena-gold transition-all duration-300"
            style={{ width: `${remainingPct}%` }}
          />
        </div>
        <div className="relative flex items-center h-full">
          <div style={{ width: SIDE_W }} className="flex items-center justify-center gap-1.5">
            <BanRow side="blue" state={state} imageFor={imageFor} currentPhase={currentPhase} />
          </div>
          <div style={{ width: CENTER_W }} />
          <div style={{ width: SIDE_W }} className="flex items-center justify-center gap-1.5">
            <BanRow side="red" state={state} imageFor={imageFor} currentPhase={currentPhase} />
          </div>
        </div>
      </div>

      {/* hàng dưới: pick + bảng trận đấu */}
      <div className="flex items-stretch">
        <div style={{ width: SIDE_W }} className="flex">
          <PickRow side="blue" state={state} team={blue} imageFor={imageFor} currentPhase={currentPhase} accent="red" />
        </div>
        <div style={{ width: CENTER_W }}>
          <MatchPanel state={state} blue={blue} red={red} />
        </div>
        <div style={{ width: SIDE_W }} className="flex">
          <PickRow side="red" state={state} team={red} imageFor={imageFor} currentPhase={currentPhase} accent="orange" reverse />
        </div>
      </div>
    </div>
  );
}

function BanRow({ side, state, imageFor, currentPhase }) {
  const bans = state.draft[side].bans;
  const isActive = (slot) =>
    currentPhase && currentPhase.team === side && currentPhase.type === "ban" && currentPhase.slots?.includes(slot);
  const activeBorder = side === "blue" ? "border-arena-blue" : "border-arena-red";
  const activeBg = side === "blue" ? "bg-arena-blue" : "bg-arena-red";
  return (
    <>
      {bans.map((champ, i) => {
        const active = isActive(i);
        return (
          <div
            key={i}
            className={`w-5 h-5 border overflow-hidden ${active ? activeBorder : "border-white/20"} ${
              active && !champ ? activeBg : "bg-black/60"
            }`}
          >
            {champ && imageFor(champ) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageFor(champ)} alt={champ} className="w-full h-full object-cover grayscale" />
            ) : null}
          </div>
        );
      })}
    </>
  );
}

const ACCENTS = {
  red: "from-[#5a0d12] via-[#2a0509] to-black border-red-600",
  orange: "from-[#5a2a08] via-[#2a1204] to-black border-orange-500"
};

function PickRow({ side, state, team, imageFor, currentPhase, accent, reverse }) {
  const picks = state.draft[side].picks;
  const isActive = (slot) =>
    currentPhase && currentPhase.team === side && currentPhase.type === "pick" && currentPhase.slots?.includes(slot);
  const activeRing = side === "blue" ? "ring-arena-blue" : "ring-arena-red";
  const activeBg = side === "blue" ? "bg-arena-blue" : "bg-arena-red";

  return (
    <div className={`flex ${reverse ? "flex-row-reverse" : ""}`}>
      {picks.map((champ, i) => {
        const nickname = team.lineup[i] || "";
        const active = isActive(i);
        return (
          <div
            key={i}
            style={{ width: CARD_W, height: 110 }}
            className={`relative overflow-hidden ${
              active && !champ ? activeBg : `bg-gradient-to-b ${ACCENTS[accent]}`
            } border-b-[3px] ${active ? `ring-2 ${activeRing}` : ""}`}
          >
            {champ && imageFor(champ) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageFor(champ)} alt={champ} className="absolute inset-0 w-full h-full object-cover" />
            ) : null}
            <div className="absolute bottom-0 left-0 right-0 bg-black/55 py-1 text-center">
              <span className="text-[11px] font-display font-bold uppercase tracking-wide truncate px-0.5 block">
                {nickname}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function MatchPanel({ state, blue, red }) {
  return (
    <div className="h-full flex flex-col items-center justify-center bg-black/40 px-2 py-1 gap-1">
      <div className="text-arena-gold font-display font-bold text-base tracking-wide uppercase">
        {state.matchInfo.roundName}
      </div>
      <div className="flex items-center gap-3">
        <TeamLogo team={blue} />
        <span className="text-[10px] text-white/50 font-display">VS</span>
        <TeamLogo team={red} />
      </div>
      <div className="flex items-center gap-3 font-display">
        <span className="text-xl font-bold tabular-nums">{blue.score}</span>
        <span className="text-[11px] text-white/50">{state.matchInfo.bo}</span>
        <span className="text-xl font-bold tabular-nums">{red.score}</span>
      </div>
    </div>
  );
}

function TeamLogo({ team }) {
  return (
    <div className="w-9 h-9 rounded-full bg-black/40 border border-white/20 overflow-hidden flex items-center justify-center shrink-0">
      {team.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={team.logo} alt="" className="w-full h-full object-cover" />
      ) : (
        <span className="text-[7px] text-white/40">LOGO</span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------
// Overlay riêng cho Last Pick của 1 đội (Team A hoặc Team B) — đồng bộ trực tiếp với
// mục "2. Last Pick" ở trang /control, hiện đầy đủ TẤT CẢ các ván đã ghi nhận.
// Dùng riêng biệt: /overlay?view=lastpick-a  và  /overlay?view=lastpick-b
// ---------------------------------------------------------------------------------------
function TeamLastPickPanel({ state, teamKey, imageFor }) {
  const team = state.teams[teamKey];
  const rows = state.lastPicks[teamKey];

  return (
    <div className="inline-flex flex-col gap-1.5 bg-black/70 border border-white/10 rounded-md px-3 py-2">
      <div className="flex items-center gap-2 pb-1 border-b border-white/10">
        <div className="w-6 h-6 rounded-full bg-black/40 border border-white/20 overflow-hidden flex items-center justify-center shrink-0">
          {team.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={team.logo} alt="" className="w-full h-full object-cover" />
          ) : null}
        </div>
        <span className="text-sm font-display font-bold uppercase tracking-wide">{team.name}</span>
        <span className="text-[10px] text-white/40 ml-auto">Last Pick</span>
      </div>
      {rows.map((row, rowIdx) => (
        <div key={rowIdx} className="flex items-center gap-2">
          <span className="text-[10px] text-white/50 w-10 shrink-0">Ván {rowIdx + 1}</span>
          <div className="flex gap-1">
            {row.map((champ, i) => (
              <div key={i} className="w-8 h-8 bg-black/50 border border-white/15 overflow-hidden flex items-center justify-center">
                {champ && imageFor(champ) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={imageFor(champ)} alt={champ} className="w-full h-full object-cover" />
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------------------
// Dải Last Pick riêng (chỉ hiện khi gán ?view=lastpick cho 1 Browser Source khác)
// ---------------------------------------------------------------------------------------
function LastPickCorner({ state, teamKey, imageFor, align }) {
  const rows = state.lastPicks[teamKey];
  const lastRow = rows[rows.length - 1] || [];
  const reverse = align === "right";
  return (
    <div className={`flex items-center gap-1 ${reverse ? "flex-row-reverse" : ""}`}>
      <div className="bg-arena-gold text-black text-[11px] font-display font-bold px-1.5 py-0.5 rounded-sm">
        G{state.matchInfo.gameNumber}
      </div>
      <div className={`flex gap-0.5 ${reverse ? "flex-row-reverse" : ""}`}>
        {lastRow.map((champ, i) => (
          <div key={i} className="w-7 h-7 bg-black/60 border border-white/20 overflow-hidden flex items-center justify-center">
            {champ && imageFor(champ) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageFor(champ)} alt={champ} className="w-full h-full object-cover" />
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
