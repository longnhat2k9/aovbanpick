import { useEffect, useMemo, useRef, useState } from "react";
import Head from "next/head";
import { useMatchState, useChampions, computeRemainingSeconds, useDraftAudio } from "../lib/hooks";

// MỘT trang overlay DUY NHẤT — dán link này vào OBS Browser Source.
//
// Khi bấm Start: TOÀN BỘ layout Ban/Pick trượt mượt từ dưới lên, ĐỒNG THỜI toàn bộ màn
// hình chờ mờ dần biến mất — cả 2 chạy cùng lúc trong TRANSITION_MS, dùng CSS transition
// (không phải đổi state 1 phát là nhảy lên luôn) nên mượt liên tục.
// Đồng hồ đếm giờ thật chỉ bắt đầu chạy SAU khi animation này xong (được /control hẹn giờ
// trễ đúng bằng TRANSITION_MS, xem INTRO_ANIMATION_MS ở control.js).
// Nếu overlay được load/refresh giữa lúc draft đã chạy sẵn thì vào thẳng trạng thái cuối,
// không replay lại animation.
const TRANSITION_MS = 700;

// Bề ngang cố định của toàn bộ khối Ban/Pick — dùng chung để màn hình chờ có bề ngang
// bằng đúng khối này (không trải dài hết màn hình) và để khối HUD chính canh giữa.
const BAN_W = 40;
const CARD_W = 112;
const SIDE_W = CARD_W * 5;
const CENTER_W = 240;
const HUD_WIDTH = SIDE_W * 2 + CENTER_W;

// Hook dùng chung cho hiệu ứng hiện/ẩn có animation: khi target=false, phần tử vẫn được
// giữ trong DOM thêm `durationMs` để chạy hết hiệu ứng mờ dần/trượt rồi mới gỡ hẳn; khi
// target=true, mount ngay rồi kích hoạt "shown" ở khung hình kế tiếp để CSS transition
// thực sự chạy (không bị nhảy thẳng lên trạng thái cuối).
function useToggleAnimation(target, durationMs) {
  const [mounted, setMounted] = useState(target);
  const [shown, setShown] = useState(target);
  const hideTimeoutRef = useRef(null);

  useEffect(() => {
    if (target) {
      if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
      setMounted(true);
      requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
    } else {
      setShown(false);
      if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
      hideTimeoutRef.current = setTimeout(() => setMounted(false), durationMs);
    }
    return () => {
      if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
    };
  }, [target, durationMs]);

  return { mounted, shown };
}

const LASTPICK_TRANSITION_MS = 500;
const BANPICK_TRANSITION_MS = 500;

export default function OverlayPage() {
  const { state, loading, error, getServerNow } = useMatchState(250);
  const { champions } = useChampions();
  const [, forceTick] = useState(0);
  const [hudEntered, setHudEntered] = useState(false); // trigger trượt HUD lên (rAF, gần như ngay lập tức)
  const [idleVisible, setIdleVisible] = useState(true); // giữ màn chờ mount đủ TRANSITION_MS để mờ dần trọn vẹn
  const prevDraftStartedRef = useRef(null);
  const idleTimeoutRef = useRef(null);

  const imageFor = (name) => champions.find((c) => c.name === name)?.image_url || null;

  const currentPhase = useMemo(() => (state ? state.phases[state.control.currentPhaseIndex] : null), [state]);

  // Tick riêng mỗi 60ms để thanh thời gian chạy mượt liên tục, độc lập với chu kỳ poll
  // state 1 giây/lần (nếu chỉ dựa vào poll, thanh sẽ nhảy giật 1 lần/giây).
  useEffect(() => {
    if (!state?.control?.timer?.running) return;
    const id = setInterval(() => forceTick((t) => t + 1), 60);
    return () => clearInterval(id);
  }, [state?.control?.timer?.running]);

  // Theo dõi thời điểm draftStarted đổi false -> true để kích hoạt animation chuyển cảnh:
  // HUD bắt đầu trượt lên ngay (hudEntered=true qua rAF), còn màn chờ vẫn giữ mount đủ
  // TRANSITION_MS để hiệu ứng mờ dần của nó chạy trọn vẹn rồi mới gỡ khỏi DOM.
  useEffect(() => {
    if (!state) return;
    const started = state.control.draftStarted;
    const prev = prevDraftStartedRef.current;

    if (prev === null) {
      // Lần đầu nhận state (vừa load/refresh trang) — vào thẳng trạng thái tương ứng,
      // không replay animation nếu draft đã đang chạy sẵn từ trước.
      setHudEntered(started);
      setIdleVisible(!started);
    } else if (!prev && started) {
      if (idleTimeoutRef.current) clearTimeout(idleTimeoutRef.current);
      requestAnimationFrame(() => setHudEntered(true));
      idleTimeoutRef.current = setTimeout(() => setIdleVisible(false), TRANSITION_MS);
    } else if (prev && !started) {
      if (idleTimeoutRef.current) clearTimeout(idleTimeoutRef.current);
      setHudEntered(false);
      setIdleVisible(true);
    }
    prevDraftStartedRef.current = started;
  }, [state?.control?.draftStarted]);

  const remaining = state ? computeRemainingSeconds(state.control.timer, getServerNow()) : 0;
  const remainingPct = state ? Math.max(0, Math.min(100, (remaining / state.control.phaseSeconds) * 100)) : 0;

  const { mounted: lastPickMounted, shown: lastPickShown } = useToggleAnimation(
    Boolean(state?.control?.draftStarted && state?.control?.showLastPick),
    LASTPICK_TRANSITION_MS
  );

  useDraftAudio(state, true);

  if (loading || (!state && !error)) return null;

  if (!state && error) {
    return <div className="p-4 text-red-400 bg-black/70 rounded w-fit text-sm font-body">Overlay lỗi: {error}</div>;
  }

  const redSide = state.blueSide === "A" ? "B" : "A";
  const blue = state.teams[state.blueSide];
  const red = state.teams[redSide];
  // draftStarted=false ngay từ đầu (chưa từng bấm Start) -> không cần render HUD/last-pick gì cả.
  const showMainLayout = state.control.draftStarted;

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

      {/* màn hình chờ — mờ dần biến mất ngay khi bắt đầu trượt lên, gỡ khỏi DOM sau khi mờ xong */}
      {idleVisible && <IdleMatchPanel state={state} blue={blue} red={red} fadeOut={showMainLayout} />}

      {showMainLayout && (
        <>
          {lastPickMounted && (
            <div
              className="flex items-start justify-between p-3"
              style={{
                opacity: lastPickShown ? 1 : 0,
                transform: lastPickShown ? "translateY(0)" : "translateY(24px)",
                transition: `opacity ${LASTPICK_TRANSITION_MS}ms ease-out, transform ${LASTPICK_TRANSITION_MS}ms ease-out`
              }}
            >
              <LastPickGrid state={state} teamKey={state.blueSide} imageFor={imageFor} side="blue" />
              <LastPickGrid state={state} teamKey={redSide} imageFor={imageFor} side="red" />
            </div>
          )}
          <div className="fixed bottom-0 left-0 right-0 flex justify-center pb-2">
            <div
              style={{
                opacity: hudEntered ? 1 : 0,
                transform: hudEntered ? "translateY(0)" : "translateY(140px)",
                transition: `opacity ${TRANSITION_MS}ms ease-out, transform ${TRANSITION_MS}ms ease-out`
              }}
            >
              <DraftHud
                state={state}
                blue={blue}
                red={red}
                imageFor={imageFor}
                currentPhase={currentPhase}
                remainingPct={remainingPct}
                showBanPick={state.control.showBanPick}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------
// Màn hình chờ (chưa Start / vừa Reset) — bề ngang cố định bằng đúng bề ngang khối Ban/Pick
// (HUD_WIDTH), canh giữa màn hình bằng lưới 3 cột (1fr auto 1fr) nên khối điểm số/tên vòng
// đấu luôn nằm đúng giữa, không lệch theo độ dài tên 2 đội. fadeOut=true khi bấm Start.
// ---------------------------------------------------------------------------------------
function IdleMatchPanel({ state, blue, red, fadeOut }) {
  return (
    <div
      className="fixed bottom-0 left-1/2 grid grid-cols-[1fr_auto_1fr] items-center bg-black/70 px-8 py-5 transition-opacity ease-out"
      style={{
        width: HUD_WIDTH,
        transform: "translateX(-50%)",
        opacity: fadeOut ? 0 : 1,
        transitionDuration: `${TRANSITION_MS}ms`
      }}
    >
      <div className="flex items-center justify-end gap-4">
        <span className="text-3xl font-display font-extrabold uppercase tracking-wide">{blue.name}</span>
        <TeamBox team={blue} size={90} />
      </div>
      <div className="text-center px-6">
        <div className="text-xl font-display font-bold text-white">{state.matchInfo.roundName}</div>
        <div className="flex items-center gap-3 mt-1 justify-center">
          <span className="text-4xl font-display font-extrabold tabular-nums">{blue.score}</span>
          <span className="text-sm text-white/50 font-display">vs</span>
          <span className="text-4xl font-display font-extrabold tabular-nums">{red.score}</span>
        </div>
      </div>
      <div className="flex items-center justify-start gap-4">
        <TeamBox team={red} size={90} />
        <span className="text-3xl font-display font-extrabold uppercase tracking-wide">{red.name}</span>
      </div>
    </div>
  );
}

function TeamBox({ team, size }) {
  return (
    <div
      className="bg-black/40 border border-white/15 overflow-hidden flex items-center justify-center shrink-0 transition-all duration-500 ease-out"
      style={{ width: size, height: size }}
    >
      {team.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={team.logo} alt="" className="w-full h-full object-cover" />
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------------------
// Last Pick — lưới, góc trên trái (xanh) / phải (đỏ). Chỉ hiện các ván đã thực sự có tướng.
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
const BAN_H = 40;
const CARD_H = 112;

function DraftHud({ state, blue, red, imageFor, currentPhase, remainingPct, showBanPick }) {
  const sideStyle = (dir) => ({
    width: SIDE_W,
    opacity: showBanPick ? 1 : 0,
    transform: showBanPick ? "translateX(0)" : `translateX(${dir === "left" ? -SIDE_W : SIDE_W}px)`,
    transition: `opacity ${BANPICK_TRANSITION_MS}ms ease-out, transform ${BANPICK_TRANSITION_MS}ms ease-out`
  });

  return (
    <div className="bg-black/75 border border-white/10 overflow-hidden">
      {/* hàng ban — tên vòng đấu nằm cùng hàng, ở giữa; mỗi bên trượt ra mép ngoài khi ẩn */}
      <div className="flex items-center" style={{ height: BAN_H + 6 }}>
        <div style={sideStyle("left")} className="flex items-center gap-1 px-1">
          <BanRow side="blue" state={state} imageFor={imageFor} currentPhase={currentPhase} />
        </div>
        <div style={{ width: CENTER_W }} className="flex items-center justify-center px-2">
          <span className="text-arena-gold font-display font-bold text-sm tracking-wide uppercase truncate">
            {state.matchInfo.roundName}
          </span>
        </div>
        <div style={sideStyle("right")} className="flex items-center gap-1 px-1 flex-row-reverse">
          <BanRow side="red" state={state} imageFor={imageFor} currentPhase={currentPhase} />
        </div>
      </div>

      {/* thanh thời gian: vạch trắng full chiều ngang, đè lên là thanh xanh chạy từ giữa ra 2 mép */}
      <CenterOutTimerBar remainingPct={remainingPct} />

      {/* hàng pick + bảng trận đấu */}
      <div className="flex items-stretch">
        <div style={sideStyle("left")} className="flex">
          <PickRow side="blue" state={state} team={blue} imageFor={imageFor} currentPhase={currentPhase} />
        </div>
        <div style={{ width: CENTER_W }}>
          <CompactMatchPanel state={state} blue={blue} red={red} />
        </div>
        <div style={sideStyle("right")} className="flex">
          <PickRow side="red" state={state} team={red} imageFor={imageFor} currentPhase={currentPhase} reverse />
        </div>
      </div>
    </div>
  );
}

// 1 đường trắng chạy hết chiều ngang toàn khối (cả 2 bên), đè lên trên là 1 thanh xanh lớn
// dần từ chính giữa ra 2 mép theo thời gian trôi qua — áp dụng cho MỌI phase, kể cả swap.
// Thanh xanh KHÔNG dùng CSS transition (dễ giật khi cập nhật không đều) — overlay tự tick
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
