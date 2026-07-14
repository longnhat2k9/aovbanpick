import { useMemo } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import { useMatchState, useChampions, computeRemainingSeconds } from "../lib/hooks";
import { phaseLabel } from "../lib/draftSequence";
import ChampionAvatar from "../components/ChampionAvatar";

// Trang này dùng để dán vào OBS Browser Source. Nền trong suốt để chồng lên gameplay.
// Có thể gán nguyên trang (?view=all, mặc định) hoặc tách riêng từng phần thành nhiều
// Browser Source khác nhau trong OBS bằng query param ?view=
//   /overlay?view=matchinfo  -> chỉ thanh thông tin trận đấu
//   /overlay?view=lastpick   -> chỉ bảng Last Pick
//   /overlay?view=draft      -> chỉ khung Draft (kèm đồng hồ đếm ngược + tên phase)
//   /overlay?view=all        -> gộp cả 3 (mặc định)
export default function OverlayPage() {
  const router = useRouter();
  const view = router.query.view || "all";
  const { state, loading } = useMatchState(1000);
  const { champions } = useChampions();

  const imageFor = (name) => champions.find((c) => c.name === name)?.image_url || null;

  const currentPhase = useMemo(() => (state ? state.phases[state.control.currentPhaseIndex] : null), [state]);
  const remaining = state ? Math.ceil(computeRemainingSeconds(state.control.timer)) : 0;

  if (loading || !state) return null;

  const redSide = state.blueSide === "A" ? "B" : "A";

  return (
    <div className="min-h-screen bg-transparent text-white font-body p-4 space-y-4">
      <Head>
        <title>AOV Ban Pick — Overlay</title>
      </Head>

      {(view === "all" || view === "matchinfo") && <MatchInfoBar state={state} redSide={redSide} />}

      {(view === "all" || view === "draft") && (
        <DraftOverlay state={state} imageFor={imageFor} currentPhase={currentPhase} remaining={remaining} redSide={redSide} />
      )}

      {(view === "all" || view === "lastpick") && <LastPickOverlay state={state} imageFor={imageFor} redSide={redSide} />}
    </div>
  );
}

function MatchInfoBar({ state, redSide }) {
  const blue = state.teams[state.blueSide];
  const red = state.teams[redSide];
  return (
    <div className="flex items-center justify-center gap-6 bg-black/60 rounded-lg px-6 py-3 mx-auto w-fit backdrop-blur-sm border border-white/10">
      <TeamBadge team={blue} align="right" color="text-arena-blue" />
      <div className="text-center px-4">
        <div className="text-xs tracking-widest text-arena-gold font-display">{state.matchInfo.roundName}</div>
        <div className="text-3xl font-display font-bold tabular-nums">
          {blue.score} <span className="text-gray-500 text-xl">:</span> {red.score}
        </div>
        <div className="text-[10px] text-gray-400">{state.matchInfo.bo}</div>
      </div>
      <TeamBadge team={red} align="left" color="text-arena-red" />
    </div>
  );
}

function TeamBadge({ team, align, color }) {
  return (
    <div className={`flex items-center gap-2 ${align === "right" ? "flex-row" : "flex-row-reverse"}`}>
      <ChampionAvatar name={team.name} imageUrl={team.logo} size={44} className="rounded" />
      <div className={align === "right" ? "text-right" : "text-left"}>
        <div className={`font-display font-semibold text-lg ${color}`}>{team.name}</div>
      </div>
    </div>
  );
}

function DraftOverlay({ state, imageFor, currentPhase, remaining, redSide }) {
  const Side = ({ side }) => {
    const teamKey = side === "blue" ? state.blueSide : redSide;
    const color = side === "blue" ? "border-arena-blue bg-arena-blued/40" : "border-arena-red bg-arena-redd/40";
    const bans = state.draft[side].bans;
    const picks = state.draft[side].picks;
    const reverse = side === "red";
    const isActive = (kind, slot) => currentPhase && currentPhase.team === side && currentPhase.type === kind && currentPhase.slot === slot;

    return (
      <div className={`flex items-center gap-2 ${reverse ? "flex-row-reverse" : ""}`}>
        <div className="flex flex-col gap-1.5">
          {bans.map((champ, i) => (
            <div key={i} className={`rounded overflow-hidden ${isActive("ban", i) ? "ring-2 ring-arena-gold animate-pulse" : ""}`}>
              <ChampionAvatar name={champ} imageUrl={imageFor(champ)} size={44} dimmed={!!champ} className="border border-white/10" />
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-1.5">
          {picks.map((champ, i) => (
            <div
              key={i}
              className={`flex items-center gap-2 rounded border px-2 py-1.5 w-48 ${color} ${
                isActive("pick", i) ? "ring-2 ring-arena-gold" : ""
              } ${reverse ? "flex-row-reverse text-right" : ""}`}
            >
              <ChampionAvatar name={champ} imageUrl={imageFor(champ)} size={44} />
              <span className="text-sm font-display truncate">{champ || ""}</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex items-center gap-6 bg-black/50 rounded px-4 py-1.5 border border-white/10">
        <span className="text-xs font-display text-arena-gold tracking-wide">{phaseLabel(currentPhase)}</span>
        <span className={`text-xl font-display tabular-nums ${remaining <= 5 ? "text-red-500" : "text-white"}`}>{remaining}s</span>
      </div>
      <div className="flex items-start justify-between gap-10">
        <Side side="blue" />
        <Side side="red" />
      </div>
    </div>
  );
}

function LastPickOverlay({ state, imageFor, redSide }) {
  const rowCount = state.lastPicks.A.length;
  const Row = ({ teamKey, rowIdx, align }) => (
    <div className={`flex gap-1.5 ${align === "right" ? "flex-row-reverse" : ""}`}>
      {state.lastPicks[teamKey][rowIdx].map((champ, i) => (
        <ChampionAvatar key={i} name={champ} imageUrl={imageFor(champ)} size={36} className="border border-white/10" />
      ))}
    </div>
  );
  return (
    <div className="bg-black/50 rounded-lg border border-white/10 p-3 w-fit mx-auto space-y-1.5">
      {Array.from({ length: rowCount }).map((_, rowIdx) => (
        <div key={rowIdx} className="flex items-center gap-4">
          <Row teamKey={state.blueSide} rowIdx={rowIdx} align="right" />
          <span className="text-[10px] text-gray-400 w-10 text-center">Ván {rowIdx + 1}</span>
          <Row teamKey={redSide} rowIdx={rowIdx} align="left" />
        </div>
      ))}
    </div>
  );
}
