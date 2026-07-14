import { useMemo } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import { useMatchState, useChampions, computeRemainingSeconds } from "../lib/hooks";
import { phaseLabel } from "../lib/draftSequence";

// Trang dán vào OBS Browser Source (nền trong suốt). Layout mô phỏng kiểu HUD giải đấu:
// - Góc trên trái/phải: nhãn "G{n}" + dải icon tướng của LAST PICK (ván gần nhất)
// - Dưới cùng: dải Ban (icon hình thoi) 2 bên + bảng tỉ số ở giữa + dải Pick (thẻ chân dung
//   tướng + tên tuyển thủ + icon vai trò) ngay bên dưới dải Ban.
//
// Tách theo từng phần bằng query ?view=
//   /overlay?view=lastpick  -> chỉ dải Last Pick góc trên
//   /overlay?view=draft     -> chỉ khối Ban/Pick + bảng tỉ số dưới cùng
//   /overlay (mặc định)/?view=all -> hiện cả 2 khối, đúng vị trí trên/dưới màn hình
export default function OverlayPage() {
  const router = useRouter();
  const view = router.query.view || "all";
  const { state, loading, error } = useMatchState(1000);
  const { champions } = useChampions();

  const imageFor = (name) => champions.find((c) => c.name === name)?.image_url || null;
  const roleFor = (name) => champions.find((c) => c.name === name)?.role || "";

  const currentPhase = useMemo(() => (state ? state.phases[state.control.currentPhaseIndex] : null), [state]);
  const remaining = state ? Math.ceil(computeRemainingSeconds(state.control.timer)) : 0;
  const remainingPct = state ? Math.max(0, Math.min(100, (remaining / state.control.phaseSeconds) * 100)) : 0;

  if (loading || (!state && !error)) return null;

  if (!state && error) {
    return <div className="p-4 text-red-400 bg-black/70 rounded w-fit text-sm font-body">Overlay lỗi: {error}</div>;
  }

  const redSide = state.blueSide === "A" ? "B" : "A";

  return (
    <div className="min-h-screen bg-transparent text-white font-body relative">
      <Head>
        <title>AOV Ban Pick — Overlay</title>
      </Head>

      {(view === "all" || view === "lastpick") && (
        <div className="flex items-start justify-between px-3 pt-3">
          <LastPickCorner state={state} teamKey={state.blueSide} imageFor={imageFor} align="left" />
          <LastPickCorner state={state} teamKey={redSide} imageFor={imageFor} align="right" />
        </div>
      )}

      {(view === "all" || view === "draft") && (
        <div className={view === "all" ? "absolute bottom-0 left-0 right-0" : ""}>
          <DraftHud
            state={state}
            imageFor={imageFor}
            roleFor={roleFor}
            currentPhase={currentPhase}
            remaining={remaining}
            remainingPct={remainingPct}
            redSide={redSide}
          />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------
// Góc trên: "G{n}" + dải icon Last Pick (ván gần nhất) của 1 đội
// ---------------------------------------------------------------------------------------
function LastPickCorner({ state, teamKey, imageFor, align }) {
  const rows = state.lastPicks[teamKey];
  const lastRow = rows[rows.length - 1] || [];
  const hasAny = lastRow.some(Boolean);
  const reverse = align === "right";

  return (
    <div className={`flex items-center gap-1 ${reverse ? "flex-row-reverse" : ""}`}>
      <div className="bg-arena-gold text-black text-[11px] font-display font-bold px-1.5 py-0.5 rounded-sm">
        G{state.matchInfo.gameNumber}
      </div>
      <div className={`flex gap-0.5 ${reverse ? "flex-row-reverse" : ""}`}>
        {lastRow.map((champ, i) => (
          <div
            key={i}
            className="w-7 h-7 bg-black/60 border border-white/20 overflow-hidden flex items-center justify-center"
          >
            {champ && imageFor(champ) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageFor(champ)} alt={champ} className="w-full h-full object-cover" />
            ) : (
              <span className="text-[7px] text-white/40">{champ ? champ.slice(0, 3) : ""}</span>
            )}
          </div>
        ))}
      </div>
      {!hasAny && <span className="text-[10px] text-white/30 ml-1">chưa có last pick</span>}
    </div>
  );
}

// ---------------------------------------------------------------------------------------
// Dưới cùng: dải Ban (hình thoi) + bảng tỉ số giữa + dải Pick (thẻ chân dung)
// ---------------------------------------------------------------------------------------
function DraftHud({ state, imageFor, roleFor, currentPhase, remaining, remainingPct, redSide }) {
  const blue = state.teams[state.blueSide];
  const red = state.teams[redSide];

  return (
    <div className="w-full">
      {/* dải BAN + bảng tỉ số */}
      <div className="flex items-center justify-center gap-3 px-4">
        <BanGroup side="blue" state={state} imageFor={imageFor} currentPhase={currentPhase} logo={blue.logo} />
        <ScorePanel state={state} blue={blue} red={red} remainingPct={remainingPct} remaining={remaining} currentPhase={currentPhase} />
        <BanGroup side="red" state={state} imageFor={imageFor} currentPhase={currentPhase} logo={red.logo} reverse />
      </div>

      {/* dải PICK: thẻ chân dung + tên tuyển thủ */}
      <div className="flex items-end justify-center">
        <PickRow side="blue" state={state} team={blue} imageFor={imageFor} roleFor={roleFor} currentPhase={currentPhase} accent="pink" />
        <PickRow side="red" state={state} team={red} imageFor={imageFor} roleFor={roleFor} currentPhase={currentPhase} accent="cyan" reverse />
      </div>
    </div>
  );
}

function BanGroup({ side, state, imageFor, currentPhase, logo, reverse }) {
  const bans = state.draft[side].bans;
  const isActive = (slot) => currentPhase && currentPhase.team === side && currentPhase.type === "ban" && currentPhase.slots?.includes(slot);
  return (
    <div className={`flex items-center gap-1.5 ${reverse ? "flex-row-reverse" : ""}`}>
      <div className="w-9 h-9 rounded-full bg-black/60 border border-white/20 overflow-hidden flex items-center justify-center shrink-0">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" className="w-full h-full object-cover" />
        ) : (
          <span className="text-[9px] text-white/40">LOGO</span>
        )}
      </div>
      <div className={`flex gap-1.5 ${reverse ? "flex-row-reverse" : ""}`}>
        {bans.map((champ, i) => (
          <div
            key={i}
            className={`w-8 h-8 rotate-45 border overflow-hidden relative bg-black/60 ${
              isActive(i) ? "border-arena-gold animate-pulse" : "border-white/25"
            }`}
          >
            <div className="absolute inset-0 -rotate-45 scale-150 flex items-center justify-center">
              {champ && imageFor(champ) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={imageFor(champ)} alt={champ} className="w-full h-full object-cover grayscale brightness-[0.45]" />
              ) : null}
            </div>
            {champ && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-full h-[2px] bg-red-500/90" />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function ScorePanel({ state, blue, red, remainingPct, remaining, currentPhase }) {
  return (
    <div className="flex flex-col items-center px-2">
      <div className="text-[10px] tracking-[0.2em] text-arena-gold font-display bg-black/50 px-3 py-0.5 rounded-t">
        {state.matchInfo.roundName}
      </div>
      <div className="flex items-center gap-3 bg-black/70 px-4 py-1.5 border-t border-b border-white/10">
        <TeamLogo team={blue} />
        <div className="font-display font-bold text-2xl tabular-nums">
          <span className="text-pink-400">{blue.score}</span>
          <span className="text-white/40 mx-1">:</span>
          <span className="text-cyan-400">{red.score}</span>
        </div>
        <TeamLogo team={red} />
      </div>
      <div className="text-[10px] text-white/50 bg-black/50 px-3 py-0.5 rounded-b">
        {state.matchInfo.bo} · {phaseLabel(currentPhase)} · {remaining}s
      </div>
      <div className="w-56 h-[3px] bg-white/10 mt-1 overflow-hidden rounded-full">
        <div
          className="h-full bg-gradient-to-r from-pink-400 via-arena-gold to-cyan-400 transition-all duration-300"
          style={{ width: `${remainingPct}%` }}
        />
      </div>
    </div>
  );
}

function TeamLogo({ team }) {
  return (
    <div className="w-8 h-8 rounded bg-black/40 border border-white/20 overflow-hidden flex items-center justify-center shrink-0">
      {team.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={team.logo} alt="" className="w-full h-full object-cover" />
      ) : (
        <span className="text-[8px] text-white/40">LOGO</span>
      )}
    </div>
  );
}

const ACCENTS = {
  pink: { grad: "from-[#3a0f22] via-[#1a0a12] to-black", line: "bg-pink-500", role: "bg-pink-600" },
  cyan: { grad: "from-[#0f2a3a] via-[#0a1a1f] to-black", line: "bg-cyan-400", role: "bg-cyan-600" }
};

function PickRow({ side, state, team, imageFor, roleFor, currentPhase, accent, reverse }) {
  const picks = state.draft[side].picks;
  const isActive = (slot) => currentPhase && currentPhase.team === side && currentPhase.type === "pick" && currentPhase.slots?.includes(slot);
  const a = ACCENTS[accent];

  return (
    <div className={`flex ${reverse ? "flex-row-reverse" : ""}`}>
      {picks.map((champ, i) => {
        const nickname = team.lineup[i] || `Pick ${i + 1}`;
        const role = roleFor(champ);
        return (
          <div
            key={i}
            className={`w-24 h-32 bg-gradient-to-b ${a.grad} border-b-4 ${a.line} relative flex flex-col items-center justify-end overflow-hidden ${
              isActive(i) ? "ring-2 ring-arena-gold" : "ring-1 ring-white/10"
            }`}
          >
            {role && (
              <div className={`absolute top-1.5 left-1.5 text-[8px] font-bold text-white ${a.role} rounded-full w-5 h-5 flex items-center justify-center`}>
                {role.slice(0, 1)}
              </div>
            )}
            {champ && imageFor(champ) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageFor(champ)} alt={champ} className="absolute inset-0 w-full h-full object-cover opacity-90" />
            ) : null}
            <div className="relative z-10 w-full text-center bg-black/60 py-1">
              <div className="text-[11px] font-display font-bold uppercase tracking-wide truncate px-1">{nickname}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
