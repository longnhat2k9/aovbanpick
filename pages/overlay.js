import { useEffect, useMemo, useState } from "react";
import Head from "next/head";
import { useMatchState, useChampions, computeRemainingSeconds, useDraftAudio } from "../lib/hooks";

// MỘT trang overlay DUY NHẤT — dán link này vào OBS Browser Source, không còn các link
// ?view=... riêng lẻ nữa. Toàn bộ hiển thị/ẩn (Last Pick, Ban/Pick) đều điều khiển từ
// /control (nút Start/Reset và nút "Khối Last Pick" ở Cột 3).
//
// Quy tắc hiển thị theo đúng 7 ảnh mẫu:
// - Chưa bấm Start (hoặc vừa Reset): chỉ hiện màn hình chờ (tên đội to + tỉ số).
// - Sau khi bấm Start: hiện Last Pick (G1-G6, có thể ẩn/hiện riêng) + khối Ban/Pick.
// - Ô đang tới lượt mà CHƯA chọn tướng: tô màu nền theo đội (xanh/đỏ).
// - Ô đang tới lượt mà ĐÃ chọn nhưng CHƯA khoá (chưa bấm Next): tô vàng (đang "nháy").
// - Ô đã khoá (không còn là phase hiện tại nữa): hiện ảnh tướng thật (ban = xám).
// - Thanh thời gian: 1 đường trắng full chiều ngang toàn khối, đè lên là 1 thanh xanh chạy
//   từ giữa lớn dần ra 2 bên theo thời gian — dùng chung cho MỌI phase (kể cả swap).
export default function OverlayPage() {
  const { state, loading, error } = useMatchState(1000);
  const { champions } = useChampions();
  const [, forceTick] = useState(0);

  const imageFor = (name) => champions.find((c) => c.name === name)?.image_url || null;

  const currentPhase = useMemo(() => (state ? state.phases[state.control.currentPhaseIndex] : null), [state]);

  // Tick riêng mỗi 60ms để thanh thời gian chạy mượt liên tục, độc lập với chu kỳ poll
  // state 1 giây/lần (nếu chỉ dựa vào poll, thanh sẽ nhảy giật 1 lần/giây).
  useEffect(() => {
    if (!state?.control?.timer?.running) return;
    const id = setInterval(() => forceTick((t) => t + 1), 60);
    return () => clearInterval(id);
  }, [state?.control?.timer?.running]);

  const remaining = state ? computeRemainingSeconds(state.control.timer) : 0;
  const remainingPct = state ? Math.max(0, Math.min(100, (remaining / state.control.phaseSeconds) * 100)) : 0;

  useDraftAudio(state, true);

  if (loading || (!state && !error)) return null;

  if (!state && error) {
    return <div className="p-4 text-red-400 bg-black/70 rounded w-fit text-sm font-body">Overlay lỗi: {error}</div>;
  }

  const redSide = state.blueSide === "A" ? "B" : "A";
  const blue = state.teams[state.blueSide];
  const red = state.teams[redSide];

  return (
    <div className="min-h-screen bg-transparent text-white font-body">
      <Head>
        <title>AOV Ban Pick — Overlay</title>
      </Head>
      <style jsx global>{`
        html,
        body {
          background: transparent !important;
        }
      `}</style>

      {!state.control.draftStarted ? (
        <IdleMatchPanel state={state} blue={blue} red={red} />
      ) : (
        <>
          {state.control.showLastPick && (
            <div className="flex items-start justify-between p-3">
              <LastPickGrid state={state} teamKey={state.blueSide} imageFor={imageFor} side="blue" />
              <LastPickGrid state={state} teamKey={redSide} imageFor={imageFor} side="red" />
            </div>
          )}
          <div className="fixed bottom-0 left-0 right-0 flex justify-center pb-2">
            <DraftHud
              state={state}
              blue={blue}
              red={red}
              imageFor={imageFor}
              currentPhase={currentPhase}
              remainingPct={remainingPct}
              redSide={redSide}
            />
          </div>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------
// Màn hình chờ (chưa Start / vừa Reset) — ảnh mẫu 1
// ---------------------------------------------------------------------------------------
function IdleMatchPanel({ state, blue, red }) {
  return (
    <div className="fixed bottom-0 left-0 right-0 flex items-center justify-center gap-6 bg-black/70 px-8 py-5">
      <span className="text-3xl font-display font-extrabold uppercase tracking-wide">{blue.name}</span>
      <TeamBox team={blue} size={90} />
      <div className="text-center px-4">
        <div className="text-xl font-display font-bold text-white">{state.matchInfo.roundName}</div>
        <div className="flex items-center gap-3 mt-1">
          <span className="text-4xl font-display font-extrabold tabular-nums">{blue.score}</span>
          <span className="text-sm text-white/50 font-display">vs</span>
          <span className="text-4xl font-display font-extrabold tabular-nums">{red.score}</span>
        </div>
      </div>
      <TeamBox team={red} size={90} />
      <span className="text-3xl font-display font-extrabold uppercase tracking-wide">{red.name}</span>
    </div>
  );
}

function TeamBox({ team, size }) {
  return (
    <div className="bg-black/40 border border-white/15 overflow-hidden flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      {team.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={team.logo} alt="" className="w-full h-full object-cover" />
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------------------
// Last Pick — lưới G1-G6, góc trên trái (xanh) / phải (đỏ)
// ---------------------------------------------------------------------------------------
function LastPickGrid({ state, teamKey, imageFor, side }) {
  const rows = (state.lastPicks[teamKey] || [])
    .map((row, i) => ({ row, gameNo: i + 1 }))
    .filter((r) => r.row.some(Boolean));
  const reverse = side === "red";
  if (rows.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      {rows.map(({ row, gameNo }) => (
        <div key={gameNo} className={`flex items-center gap-1 ${reverse ? "flex-row-reverse" : ""}`}>
          <span className="text-sm font-display font-bold w-7 text-center">G{gameNo}</span>
          {row.map((champ, i) => (
            <div
              key={i}
              className={`w-8 h-8 bg-black/40 border overflow-hidden ${side === "blue" ? "border-arena-blue" : "border-arena-red"}`}
            >
              {champ && imageFor(champ) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={imageFor(champ)} alt={champ} className="w-full h-full object-cover" />
              ) : null}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------------------
// Khối Ban/Pick chính, cố định ở dưới cùng
// ---------------------------------------------------------------------------------------
const BAN_W = 40;
const BAN_H = 40;
const CARD_W = 112;
const CARD_H = 112;
const SIDE_W = CARD_W * 5;
const CENTER_W = 240;

function DraftHud({ state, blue, red, imageFor, currentPhase, remainingPct, redSide }) {
  return (
    <div className="bg-black/75 border border-white/10">
      {/* hàng ban — tên vòng đấu nằm cùng hàng, ở giữa */}
      <div className="flex items-center" style={{ height: BAN_H + 6 }}>
        <div style={{ width: SIDE_W }} className="flex items-center gap-1 px-1">
          <BanRow side="blue" state={state} imageFor={imageFor} currentPhase={currentPhase} />
        </div>
        <div style={{ width: CENTER_W }} className="flex items-center justify-center px-2">
          <span className="text-arena-gold font-display font-bold text-sm tracking-wide uppercase truncate">
            {state.matchInfo.roundName}
          </span>
        </div>
        <div style={{ width: SIDE_W }} className="flex items-center gap-1 px-1 flex-row-reverse">
          <BanRow side="red" state={state} imageFor={imageFor} currentPhase={currentPhase} />
        </div>
      </div>

      {/* thanh thời gian: full chiều ngang toàn khối, nằm dưới hàng ban, dùng chung cho MỌI phase kể cả swap */}
      <CenterOutTimerBar remainingPct={remainingPct} />

      {/* hàng pick + bảng trận đấu */}
      <div className="flex items-stretch">
        <div style={{ width: SIDE_W }} className="flex">
          <PickRow side="blue" state={state} team={blue} imageFor={imageFor} currentPhase={currentPhase} />
        </div>
        <div style={{ width: CENTER_W }}>
          <CompactMatchPanel state={state} blue={blue} red={red} />
        </div>
        <div style={{ width: SIDE_W }} className="flex">
          <PickRow side="red" state={state} team={red} imageFor={imageFor} currentPhase={currentPhase} reverse />
        </div>
      </div>
    </div>
  );
}

// 1 đường trắng chạy hết chiều ngang toàn khối (cả 2 bên), đè lên trên là 1 thanh xanh lớn
// dần từ chính giữa ra 2 mép khi thời gian trôi qua — áp dụng cho MỌI phase, kể cả swap.
// Không dùng CSS transition (dễ giật khi cập nhật không đều) — thay vào đó overlay tự tick
// mỗi 60ms nên width đã tự mượt theo từng khung hình.
function CenterOutTimerBar({ remainingPct }) {
  const elapsedPct = 100 - remainingPct;
  return (
    <div className="relative w-full" style={{ height: 4 }}>
      <div className="absolute inset-0 bg-white/80" />
      <div
        className="absolute top-0 h-full bg-arena-blue"
        style={{ left: `${50 - elapsedPct / 2}%`, width: `${elapsedPct}%` }}
      />
    </div>
  );
}

function BanRow({ side, state, imageFor, currentPhase }) {
  const bans = state.draft[side].bans;
  const isActive = (slot) =>
    currentPhase && currentPhase.team === side && currentPhase.type === "ban" && currentPhase.slots?.includes(slot);
  const teamBg = side === "blue" ? "bg-arena-blue" : "bg-arena-red";
  const teamBorder = side === "blue" ? "border-arena-blue" : "border-arena-red";

  return (
    <>
      {bans.map((champ, i) => {
        const active = isActive(i);
        const previewing = active && champ; // đã chọn nhưng chưa bấm Next (chưa khoá)
        const locked = champ && !active; // đã qua phase này -> đã khoá
        return (
          <div
            key={i}
            style={{ width: BAN_W, height: BAN_H }}
            className={`relative border overflow-hidden ${teamBorder} ${
              active && !champ ? teamBg : "bg-black/50"
            }`}
          >
            {champ && imageFor(champ) && (
              previewing ? (
                // đang nháy: ảnh thu nhỏ vào trong, chừa viền vàng lộ ra xung quanh
                <div className="absolute inset-[3px] border border-arena-gold overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imageFor(champ)} alt={champ} className="w-full h-full object-cover grayscale" />
                </div>
              ) : (
                // đã khoá: ảnh phóng to phủ kín toàn bộ ô, không còn viền
                // eslint-disable-next-line @next/next/no-img-element
                <img src={imageFor(champ)} alt={champ} className="absolute inset-0 w-full h-full object-cover grayscale" />
              )
            )}
          </div>
        );
      })}
    </>
  );
}

function PickRow({ side, state, team, imageFor, currentPhase, reverse }) {
  const picks = state.draft[side].picks;
  const isActive = (slot) =>
    currentPhase && currentPhase.team === side && currentPhase.type === "pick" && currentPhase.slots?.includes(slot);
  const teamBg = side === "blue" ? "bg-arena-blue" : "bg-arena-red";
  const teamBorder = side === "blue" ? "border-arena-blue" : "border-arena-red";

  return (
    <div className={`flex ${reverse ? "flex-row-reverse" : ""}`}>
      {picks.map((champ, i) => {
        const nickname = team.lineup[i] || "";
        const active = isActive(i);
        const previewing = active && champ; // đã chọn nhưng chưa bấm Next (chưa khoá)
        return (
          <div key={i} style={{ width: CARD_W, height: CARD_H }} className={`relative border overflow-hidden ${teamBorder}`}>
            {/* nền màu team khi đang tới lượt mà chưa chọn tướng */}
            {active && !champ && <div className={`absolute inset-0 z-0 ${teamBg}`} />}

            {champ &&
              imageFor(champ) &&
              (previewing ? (
                // đang nháy: ảnh thu nhỏ vào trong, chừa viền vàng lộ ra xung quanh
                <div className="absolute inset-1.5 z-0 border-2 border-arena-gold overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imageFor(champ)} alt={champ} className="w-full h-full object-cover" />
                </div>
              ) : (
                // đã khoá: ảnh phóng to phủ kín toàn bộ ô, không còn viền
                // eslint-disable-next-line @next/next/no-img-element
                <img src={imageFor(champ)} alt={champ} className="absolute inset-0 z-0 w-full h-full object-cover" />
              ))}

            {/* tên tuyển thủ LUÔN hiện, kể cả khi chưa chọn/chưa khoá tướng */}
            <div className="absolute bottom-0 left-0 right-0 z-10 bg-black/55 py-1 text-center">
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

function CompactMatchPanel({ state, blue, red }) {
  return (
    <div className="h-full flex items-center justify-center bg-black/40 px-2 py-1 gap-4">
      <div className="flex flex-col items-center gap-1">
        <TeamBox team={blue} size={64} />
        <span className="text-2xl font-display font-bold tabular-nums">{blue.score}</span>
      </div>
      <span className="text-xs text-white/50 font-display">VS</span>
      <div className="flex flex-col items-center gap-1">
        <TeamBox team={red} size={64} />
        <span className="text-2xl font-display font-bold tabular-nums">{red.score}</span>
      </div>
    </div>
  );
}
