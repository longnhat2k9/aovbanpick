import { useEffect, useMemo, useRef, useState } from "react";
import Head from "next/head";
import { useMatchState, useChampions, computeRemainingSeconds, useDraftAudio } from "../lib/hooks";

// MỘT trang overlay DUY NHẤT — dán link này vào OBS Browser Source.
//
// Chuỗi hiệu ứng khi bấm Start (điều khiển bởi introStage, xem STAGE_TIMELINE bên dưới):
//   idle -> names-out -> cards-up -> timer-draw -> bans-up -> ready
// 1) Tên đội (chữ to 2 bên) mờ dần biến mất.
// 2) Các ô pick trượt mượt từ dưới lên vị trí cuối; đồng thời logo/điểm/tên vòng đấu
//    chuyển mờ dần từ vị trí to (màn chờ) sang đúng vị trí/kích thước cuối trong khối HUD.
// 3) Vạch trắng của thanh thời gian kẻ dần từ giữa ra 2 mép.
// 4) Các ô ban trồi lên mượt từ chính vạch trắng đó.
// 5) Toàn bộ layout đã vào vị trí -> đồng hồ mới thật sự bắt đầu đếm (server-side, được
//    /control hẹn giờ bắt đầu trễ đúng bằng tổng thời lượng animation này).
// Nếu overlay được load/refresh giữa lúc draft đã chạy sẵn thì vào thẳng "ready", không
// replay lại animation.
const STAGE_TIMELINE = [
  { stage: "names-out", at: 0 },
  { stage: "cards-up", at: 400 },
  { stage: "timer-draw", at: 1100 },
  { stage: "bans-up", at: 1600 },
  { stage: "ready", at: 2000 }
];
const STAGE_ORDER = ["idle", "names-out", "cards-up", "timer-draw", "bans-up", "ready"];

export default function OverlayPage() {
  const { state, loading, error } = useMatchState(1000);
  const { champions } = useChampions();
  const [, forceTick] = useState(0);
  const [introStage, setIntroStage] = useState("idle");
  const prevDraftStartedRef = useRef(null);
  const timeoutsRef = useRef([]);

  const imageFor = (name) => champions.find((c) => c.name === name)?.image_url || null;

  const currentPhase = useMemo(() => (state ? state.phases[state.control.currentPhaseIndex] : null), [state]);

  // Tick riêng mỗi 60ms để thanh thời gian chạy mượt liên tục, độc lập với chu kỳ poll
  // state 1 giây/lần (nếu chỉ dựa vào poll, thanh sẽ nhảy giật 1 lần/giây).
  useEffect(() => {
    if (!state?.control?.timer?.running) return;
    const id = setInterval(() => forceTick((t) => t + 1), 60);
    return () => clearInterval(id);
  }, [state?.control?.timer?.running]);

  // Điều phối chuỗi animation theo thời điểm draftStarted đổi từ false -> true.
  useEffect(() => {
    if (!state) return;
    const started = state.control.draftStarted;
    const prev = prevDraftStartedRef.current;

    const clearPending = () => {
      timeoutsRef.current.forEach(clearTimeout);
      timeoutsRef.current = [];
    };

    if (prev === null) {
      // Lần đầu nhận state (vừa load/refresh trang) — vào thẳng trạng thái tương ứng,
      // không replay animation nếu draft đã đang chạy sẵn từ trước.
      setIntroStage(started ? "ready" : "idle");
    } else if (!prev && started) {
      clearPending();
      STAGE_TIMELINE.forEach(({ stage, at }) => {
        timeoutsRef.current.push(setTimeout(() => setIntroStage(stage), at));
      });
    } else if (prev && !started) {
      clearPending();
      setIntroStage("idle");
    }
    prevDraftStartedRef.current = started;
    return clearPending;
  }, [state?.control?.draftStarted]);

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
  const st = STAGE_ORDER.indexOf(introStage);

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

      {/* màn hình chờ — hiện xuyên suốt idle/names-out, mờ dần biến mất trong cards-up */}
      {st <= 2 && <IdleMatchPanel state={state} blue={blue} red={red} namesVisible={st === 0} fadeOut={st === 2} />}

      {/* khối chính — mount từ cards-up trở đi */}
      {st >= 2 && (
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
              cardsUp={st >= 2}
              timerDrawn={st >= 3}
              bansUp={st >= 4}
            />
          </div>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------
// Màn hình chờ (chưa Start / vừa Reset) — căn giữa chính xác bằng lưới 3 cột (1fr auto 1fr)
// nên khối điểm số/tên vòng đấu luôn nằm đúng giữa màn hình bất kể tên 2 đội dài ngắn khác
// nhau. namesVisible=false / fadeOut=true dùng khi đang chạy animation lúc bấm Start.
// ---------------------------------------------------------------------------------------
function IdleMatchPanel({ state, blue, red, namesVisible, fadeOut }) {
  return (
    <div
      className="fixed bottom-0 left-0 right-0 grid grid-cols-[1fr_auto_1fr] items-center bg-black/70 px-8 py-5 transition-opacity duration-300 ease-out"
      style={{ opacity: fadeOut ? 0 : 1 }}
    >
      <div className="flex items-center justify-end gap-4">
        <span
          className="text-3xl font-display font-extrabold uppercase tracking-wide transition-opacity duration-[400ms] ease-out"
          style={{ opacity: namesVisible ? 1 : 0 }}
        >
          {blue.name}
        </span>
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
        <span
          className="text-3xl font-display font-extrabold uppercase tracking-wide transition-opacity duration-[400ms] ease-out"
          style={{ opacity: namesVisible ? 1 : 0 }}
        >
          {red.name}
        </span>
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
const BAN_W = 40;
const BAN_H = 40;
const CARD_W = 112;
const CARD_H = 112;
const SIDE_W = CARD_W * 5;
const CENTER_W = 240;

function DraftHud({ state, blue, red, imageFor, currentPhase, remainingPct, cardsUp, timerDrawn, bansUp }) {
  return (
    <div className="bg-black/75 border border-white/10">
      {/* hàng ban — tên vòng đấu nằm cùng hàng, ở giữa; các ô ban trồi lên mượt từ vạch trắng */}
      <div className="flex items-center" style={{ height: BAN_H + 6 }}>
        <div
          style={{
            width: SIDE_W,
            opacity: bansUp ? 1 : 0,
            transform: bansUp ? "translateY(0)" : "translateY(10px)",
            transition: "opacity 400ms ease-out, transform 400ms ease-out"
          }}
          className="flex items-center gap-1 px-1"
        >
          <BanRow side="blue" state={state} imageFor={imageFor} currentPhase={currentPhase} />
        </div>
        <div
          style={{ width: CENTER_W, opacity: cardsUp ? 1 : 0, transition: "opacity 500ms ease-out" }}
          className="flex items-center justify-center px-2"
        >
          <span className="text-arena-gold font-display font-bold text-sm tracking-wide uppercase truncate">
            {state.matchInfo.roundName}
          </span>
        </div>
        <div
          style={{
            width: SIDE_W,
            opacity: bansUp ? 1 : 0,
            transform: bansUp ? "translateY(0)" : "translateY(10px)",
            transition: "opacity 400ms ease-out, transform 400ms ease-out"
          }}
          className="flex items-center gap-1 px-1 flex-row-reverse"
        >
          <BanRow side="red" state={state} imageFor={imageFor} currentPhase={currentPhase} />
        </div>
      </div>

      {/* thanh thời gian: vạch trắng kẻ dần từ giữa ra 2 mép, xong mới tới lượt ô ban trồi lên */}
      <CenterOutTimerBar remainingPct={remainingPct} drawn={timerDrawn} />

      {/* hàng pick + bảng trận đấu — trượt mượt từ dưới lên */}
      <div
        className="flex items-stretch"
        style={{
          opacity: cardsUp ? 1 : 0,
          transform: cardsUp ? "translateY(0)" : "translateY(60px)",
          transition: "opacity 700ms ease-out, transform 700ms ease-out"
        }}
      >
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

// 1 đường trắng chạy hết chiều ngang toàn khối (cả 2 bên), tự kẻ dần từ chính giữa ra 2 mép
// khi drawn=false->true (dùng CSS transition trên width nên mượt, không giật). Sau khi kẻ
// xong, đè lên trên là 1 thanh xanh lớn dần từ chính giữa ra 2 mép theo thời gian còn lại —
// áp dụng cho MỌI phase, kể cả swap. Thanh xanh KHÔNG dùng transition (dễ giật khi cập nhật
// không đều) — overlay tự tick mỗi 60ms nên width đã tự mượt theo từng khung hình.
function CenterOutTimerBar({ remainingPct, drawn }) {
  const elapsedPct = 100 - remainingPct;
  const trackPct = drawn ? 100 : 0;
  return (
    <div className="relative w-full" style={{ height: 4 }}>
      <div
        className="absolute top-0 h-full bg-white/80"
        style={{
          left: `${50 - trackPct / 2}%`,
          width: `${trackPct}%`,
          transition: "left 500ms ease-out, width 500ms ease-out"
        }}
      />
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
