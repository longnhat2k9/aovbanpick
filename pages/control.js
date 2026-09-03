import { useEffect, useMemo, useState } from "react";
import Head from "next/head";
import { useMatchState, useChampions, computeRemainingSeconds } from "../lib/hooks";
import { phaseLabel } from "../lib/draftSequence";
import ChampionPicker from "../components/ChampionPicker";
import ChampionAvatar from "../components/ChampionAvatar";

const TABS = [
  { key: "info", label: "1. Thông tin trận đấu" },
  { key: "lastpick", label: "2. Last Pick" },
  { key: "draft", label: "3. Draft" },
  { key: "champions", label: "4. Quản lý tướng" },
  { key: "audio", label: "5. Âm thanh" }
];

export default function ControlPage() {
  const { state, save, patch, loading, error, getServerNow } = useMatchState(1000);
  const { champions, refresh: refreshChampions } = useChampions();
  const [activeTab, setActiveTab] = useState("info");
  const [picker, setPicker] = useState(null); // { onPick(name), disabledNames }
  const [tick, setTick] = useState(0);
  const [overlayUrl, setOverlayUrl] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOverlayUrl(`${window.location.origin}/overlay`);
    }
  }, []);

  // ép re-render mỗi 250ms khi timer đang chạy để đồng hồ đếm ngược mượt
  useEffect(() => {
    if (!state?.control?.timer?.running) return;
    const id = setInterval(() => setTick((t) => t + 1), 250);
    return () => clearInterval(id);
  }, [state?.control?.timer?.running]);

  const currentPhase = useMemo(() => {
    if (!state) return null;
    return state.phases[state.control.currentPhaseIndex] || null;
  }, [state]);

  const nextPhasePreview = useMemo(() => {
    if (!state) return null;
    return state.phases[state.control.currentPhaseIndex + 1] || null;
  }, [state]);

  const swapMode = currentPhase?.type === "swap";
  const [swapSelection, setSwapSelection] = useState(null);

  const usedChampions = useMemo(() => {
    if (!state) return [];
    const { blue, red } = state.draft;
    return [...blue.bans, ...blue.picks, ...red.bans, ...red.picks].filter(Boolean);
  }, [state]);

  if (loading || (!state && !error)) {
    return (
      <div className="h-screen flex items-center justify-center bg-arena-bg text-white font-body">
        Đang tải dữ liệu trận đấu...
      </div>
    );
  }

  if (!state && error) {
    return (
      <div className="h-screen flex items-center justify-center bg-arena-bg text-white font-body p-6">
        <div className="max-w-lg space-y-3 text-center">
          <div className="text-red-400 font-semibold">Không tải được dữ liệu trận đấu</div>
          <div className="text-sm text-gray-400 break-words">{error}</div>
          <div className="text-xs text-gray-500 text-left bg-arena-panel border border-arena-line rounded p-3 space-y-1">
            <div>Kiểm tra lại:</div>
            <div>1. Biến môi trường <code className="text-arena-gold">DATABASE_URL</code> đã được set đúng trong Vercel → Settings → Environment Variables (và đã Redeploy sau khi thêm) chưa?</div>
            <div>2. Đã chạy <code className="text-arena-gold">npm run db:init</code> ở máy local, trỏ vào đúng DATABASE_URL đó, để tạo bảng match_state/champions chưa?</div>
          </div>
        </div>
      </div>
    );
  }

  const redSide = state.blueSide === "A" ? "B" : "A";

  // ---------- helpers ghi state ----------
  const updateTeam = (teamKey, field, value) => {
    save({ ...state, teams: { ...state.teams, [teamKey]: { ...state.teams[teamKey], [field]: value } } });
  };
  const updateLineup = (teamKey, idx, value) => {
    const lineup = [...state.teams[teamKey].lineup];
    lineup[idx] = value;
    updateTeam(teamKey, "lineup", lineup);
  };
  const setScore = (teamKey, value) => {
    updateTeam(teamKey, "score", Math.max(0, parseInt(value, 10) || 0));
  };
  const setBlueSide = (teamKey) => {
    save({ ...state, blueSide: teamKey });
  };

  const setDraftSlot = (side, kind, slot, champName) => {
    const draft = JSON.parse(JSON.stringify(state.draft));
    draft[side][kind][slot] = champName;
    save({ ...state, draft });
  };


  const swapPicks = (side, slotA, slotB) => {
    const draft = JSON.parse(JSON.stringify(state.draft));
    const tmp = draft[side].picks[slotA];
    draft[side].picks[slotA] = draft[side].picks[slotB];
    draft[side].picks[slotB] = tmp;
    save({ ...state, draft });
  };

  const addLastPickRow = () => {
    const lastPicks = JSON.parse(JSON.stringify(state.lastPicks));
    lastPicks.A.push([null, null, null, null, null]);
    lastPicks.B.push([null, null, null, null, null]);
    save({ ...state, lastPicks });
  };
  const removeLastPickRow = (rowIdx) => {
    if (state.lastPicks.A.length <= 1) return;
    const lastPicks = JSON.parse(JSON.stringify(state.lastPicks));
    lastPicks.A.splice(rowIdx, 1);
    lastPicks.B.splice(rowIdx, 1);
    save({ ...state, lastPicks });
  };
  const setLastPickSlot = (teamKey, rowIdx, slot, champName) => {
    const lastPicks = JSON.parse(JSON.stringify(state.lastPicks));
    lastPicks[teamKey][rowIdx][slot] = champName;
    save({ ...state, lastPicks });
  };

  // ---------- Cột 2: nút điều khiển ----------
  const doStart = () => {
    // Chạy đồng hồ ngay lập tức khi bấm Start — không chờ animation gì cả. Chỉ có nút Stop
    // mới làm thanh thời gian dừng lại.
    patch({
      control: {
        timer: { remainingSeconds: state.control.phaseSeconds, running: true, lastStartedAt: getServerNow() },
        bgMusicPlaying: true,
        draftStarted: true
      }
    });
  };
  const doStop = () => {
    const remaining = computeRemainingSeconds(state.control.timer, getServerNow());
    patch({ control: { timer: { remainingSeconds: remaining, running: false, lastStartedAt: null } } });
  };
  const doContinue = () => {
    if (state.control.timer.running) return;
    patch({ control: { timer: { ...state.control.timer, running: true, lastStartedAt: getServerNow() } } });
  };
  const doReset = () => {
    const emptySide = () => ({ bans: [null, null, null, null], picks: [null, null, null, null, null] });
    save({
      ...state,
      draft: { blue: emptySide(), red: emptySide() },
      control: {
        ...state.control,
        currentPhaseIndex: 0,
        timer: { remainingSeconds: state.control.phaseSeconds, running: false, lastStartedAt: null },
        bgMusicPlaying: false,
        draftStarted: false
      }
    });
    setSwapSelection(null);
  };
  const doNext = () => {
    const finishedPhase = state.phases[state.control.currentPhaseIndex];
    const nextIndex = Math.min(state.control.currentPhaseIndex + 1, state.phases.length - 1);
    patch({
      control: {
        currentPhaseIndex: nextIndex,
        timer: { remainingSeconds: state.control.phaseSeconds, running: true, lastStartedAt: getServerNow() },
        soundEvent: soundEventFor(finishedPhase, state.control.soundEvent)
      }
    });
    setSwapSelection(null);
  };
  const doPrevious = () => {
    const prevIndex = Math.max(state.control.currentPhaseIndex - 1, 0);
    patch({
      control: {
        currentPhaseIndex: prevIndex,
        timer: { remainingSeconds: state.control.phaseSeconds, running: false, lastStartedAt: null }
      }
    });
    setSwapSelection(null);
  };

  const remaining = Math.ceil(computeRemainingSeconds(state.control.timer, getServerNow()));

  const openPickerFor = (opts) => setPicker(opts);

  // Chỉ phát hiệu ứng cho phase "ban"/"pick" vừa kết thúc — phase "swap" không có hiệu ứng
  // riêng, nhạc nền cứ tiếp tục chạy bình thường.
  const soundEventFor = (finishedPhase, prevEvent) => {
    if (!finishedPhase || finishedPhase.type === "swap") return prevEvent;
    return { type: finishedPhase.type, id: Date.now() };
  };

  // Gán tướng vào 1 ô ban/pick — CHỈ cập nhật ô đó, không tự động sang phase kế tiếp.
  // Việc chuyển phase luôn do bạn chủ động bấm Next (để tuyển thủ có thể đổi ý trước khi khoá).
  const setDraftSlotWithAutoAdvance = (side, kind, slot, champName) => {
    const draft = JSON.parse(JSON.stringify(state.draft));
    draft[side][kind][slot] = champName;
    save({ ...state, draft });
  };

  const onClickBan = (side, slot) => {
    openPickerFor({
      title: `Ban — ${side === "blue" ? "Xanh" : "Đỏ"} #${slot + 1}`,
      disabledNames: usedChampions.filter((n) => n !== state.draft[side].bans[slot]),
      onPick: (name) => {
        setDraftSlotWithAutoAdvance(side, "bans", slot, name);
        setPicker(null);
      }
    });
  };

  const onClickPick = (side, slot) => {
    if (swapMode) {
      if (!swapSelection) {
        setSwapSelection({ side, slot });
        return;
      }
      if (swapSelection.side === side && swapSelection.slot !== slot) {
        swapPicks(side, swapSelection.slot, slot);
        setSwapSelection(null);
        return;
      }
      setSwapSelection({ side, slot });
      return;
    }
    openPickerFor({
      title: `Pick — ${side === "blue" ? "Xanh" : "Đỏ"} #${slot + 1}`,
      disabledNames: usedChampions.filter((n) => n !== state.draft[side].picks[slot]),
      onPick: (name) => {
        setDraftSlotWithAutoAdvance(side, "picks", slot, name);
        setPicker(null);
      }
    });
  };

  const onClickLastPick = (teamKey, rowIdx, slot) => {
    openPickerFor({
      title: `Last Pick — ${state.teams[teamKey].name} — Ván ${rowIdx + 1} #${slot + 1}`,
      disabledNames: [],
      onPick: (name) => {
        setLastPickSlot(teamKey, rowIdx, slot, name);
        setPicker(null);
      }
    });
  };

  return (
    <div className="h-screen flex flex-col bg-arena-bg text-white font-body">
      <Head>
        <title>AOV Ban Pick — Control</title>
      </Head>

      {/* ---------- vùng cuộn phía trên: Phần 1-4 ---------- */}
      <div className="flex-1 overflow-y-auto scrollbar-thin">
        <div className="sticky top-0 z-10 bg-arena-bg/95 backdrop-blur border-b border-arena-line flex gap-1 px-3 pt-3">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`px-4 py-2 text-sm font-display tracking-wide rounded-t border-b-2 ${
                activeTab === t.key
                  ? "border-arena-gold text-arena-gold bg-arena-panel"
                  : "border-transparent text-gray-400 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
          {error && <span className="ml-auto text-xs text-red-400 self-center pr-3">Lỗi: {error}</span>}
        </div>

        <div className="p-4">
          {activeTab === "info" && (
            <MatchInfoTab state={state} save={save} updateTeam={updateTeam} updateLineup={updateLineup} />
          )}
          {activeTab === "lastpick" && (
            <LastPickTab
              state={state}
              champions={champions}
              onAddRow={addLastPickRow}
              onRemoveRow={removeLastPickRow}
              onClickSlot={onClickLastPick}
            />
          )}
          {activeTab === "draft" && (
            <DraftTab
              state={state}
              champions={champions}
              onClickBan={onClickBan}
              onClickPick={onClickPick}
              swapMode={swapMode}
              swapSelection={swapSelection}
              currentPhaseIndexActiveSide={currentPhase}
            />
          )}
          {activeTab === "champions" && <ChampionsTab champions={champions} refresh={refreshChampions} />}
          {activeTab === "audio" && <AudioTab state={state} save={save} />}
        </div>
      </div>

      {/* ---------- Phần 5: Control bar cố định, chiếm ~1/3 màn hình ---------- */}
      <div className="h-[33vh] min-h-[300px] border-t-2 border-arena-gold/60 bg-arena-panel flex flex-col">
        <div className="px-4 pt-2 pb-1 text-xs font-display tracking-widest text-arena-gold">6. CONTROL</div>
        <div className="flex-1 grid grid-cols-3 gap-0 divide-x divide-arena-line overflow-hidden">
          {/* Cột 1: thông tin game đấu */}
          <div className="p-3 overflow-y-auto scrollbar-thin space-y-3">
            <div className="text-xs uppercase tracking-wide text-gray-400">Cột 1 — Thông tin game đấu</div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-xs text-arena-blue">Đội bên XANH</label>
                <select
                  value={state.blueSide}
                  onChange={(e) => setBlueSide(e.target.value)}
                  className="w-full bg-arena-panel2 border border-arena-line rounded px-2 py-1.5 text-sm"
                >
                  <option value="A">{state.teams.A.name || "Team A"}</option>
                  <option value="B">{state.teams.B.name || "Team B"}</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-arena-red">Đội bên ĐỎ</label>
                <div className="w-full bg-arena-panel2/50 border border-arena-line rounded px-2 py-1.5 text-sm text-gray-400">
                  {state.teams[redSide].name || "Team " + redSide} (tự động)
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-xs text-gray-400">Tỉ số {state.teams.A.name}</label>
                <input
                  type="number"
                  min={0}
                  value={state.teams.A.score}
                  onChange={(e) => setScore("A", e.target.value)}
                  className="w-full bg-arena-panel2 border border-arena-line rounded px-2 py-1.5 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-gray-400">Tỉ số {state.teams.B.name}</label>
                <input
                  type="number"
                  min={0}
                  value={state.teams.B.score}
                  onChange={(e) => setScore("B", e.target.value)}
                  className="w-full bg-arena-panel2 border border-arena-line rounded px-2 py-1.5 text-sm"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-gray-400">Thời gian mỗi phase (giây)</label>
              <input
                type="number"
                min={5}
                value={state.control.phaseSeconds}
                onChange={(e) =>
                  patch({ control: { phaseSeconds: Math.max(5, parseInt(e.target.value, 10) || 30) } })
                }
                className="w-full bg-arena-panel2 border border-arena-line rounded px-2 py-1.5 text-sm"
              />
            </div>
          </div>

          {/* Cột 2: nút điều khiển */}
          <div className="p-3 overflow-y-auto scrollbar-thin">
            <div className="text-xs uppercase tracking-wide text-gray-400 mb-2">Cột 2 — Điều khiển</div>
            <div className="grid grid-cols-2 gap-2">
              <CtrlButton onClick={doStart} color="green" active={state.control.timer.running}>
                ▶ Start
              </CtrlButton>
              <CtrlButton onClick={doStop} color="red" disabled={!state.control.timer.running} active={state.control.timer.running}>
                ⏸ Stop
              </CtrlButton>
              <CtrlButton
                onClick={doContinue}
                disabled={state.control.timer.running || remaining <= 0}
                active={!state.control.timer.running && remaining > 0 && remaining < state.control.phaseSeconds}
                color="blue"
              >
                ⏵ Continue
              </CtrlButton>
              <CtrlButton onClick={doReset} color="gray">
                ↺ Reset
              </CtrlButton>
              <CtrlButton onClick={doPrevious} color="gray">
                ◀ Previous
              </CtrlButton>
              <CtrlButton onClick={doNext} color="gold">
                Next ▶
              </CtrlButton>
            </div>
            {swapMode && (
              <div className="mt-3 text-xs bg-arena-gold/10 border border-arena-gold/40 rounded p-2 text-arena-gold">
                Đang ở phase SWAP — bấm 2 tướng đã pick của cùng 1 đội (trong tab Draft) để đổi chỗ cho nhau.
              </div>
            )}
          </div>

          {/* Cột 3: trạng thái */}
          <div className="p-3 overflow-y-auto scrollbar-thin space-y-3">
            <div className="text-xs uppercase tracking-wide text-gray-400">Cột 3 — Trạng thái</div>
            <div>
              <div className="text-[11px] text-gray-400">Thời gian còn lại</div>
              <div
                className={`text-4xl font-display tabular-nums ${
                  remaining <= 5 ? "text-red-500" : "text-white"
                }`}
              >
                {remaining}s
              </div>
            </div>
            <div>
              <div className="text-[11px] text-gray-400">Phase hiện tại ({state.control.currentPhaseIndex + 1}/{state.phases.length})</div>
              <div className="text-sm font-medium">{phaseLabel(currentPhase)}</div>
            </div>
            <div>
              <div className="text-[11px] text-gray-400">Phase tiếp theo</div>
              <div className="text-sm text-gray-300">{nextPhasePreview ? phaseLabel(nextPhasePreview) : "— Hết phase —"}</div>
            </div>
            <div>
              <div className="text-[11px] text-gray-400">Link gán vào OBS (Browser Source)</div>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={overlayUrl}
                  onClick={(e) => e.target.select()}
                  className="flex-1 bg-arena-panel2 border border-arena-line rounded px-2 py-1 text-xs"
                />
                <button
                  onClick={() => overlayUrl && navigator.clipboard.writeText(overlayUrl)}
                  className="text-xs px-2 py-1 rounded border border-arena-line hover:border-arena-gold"
                >
                  Copy
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="text-[11px] text-gray-400 mb-1">Khối Last Pick (G1-G6)</div>
                <button
                  onClick={() => patch({ control: { showLastPick: !state.control.showLastPick } })}
                  className={`text-xs px-3 py-1.5 rounded border w-full ${
                    state.control.showLastPick
                      ? "border-arena-gold text-arena-gold bg-arena-gold/10"
                      : "border-arena-line text-gray-400 hover:bg-arena-panel2"
                  }`}
                >
                  {state.control.showLastPick ? "Đang HIỆN" : "Đang ẨN"}
                </button>
              </div>
              <div>
                <div className="text-[11px] text-gray-400 mb-1">Khối Ban/Pick</div>
                <button
                  onClick={() => patch({ control: { showBanPick: !state.control.showBanPick } })}
                  className={`text-xs px-3 py-1.5 rounded border w-full ${
                    state.control.showBanPick
                      ? "border-arena-gold text-arena-gold bg-arena-gold/10"
                      : "border-arena-line text-gray-400 hover:bg-arena-panel2"
                  }`}
                >
                  {state.control.showBanPick ? "Đang HIỆN" : "Đang ẨN"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {picker && (
        <ChampionPicker
          champions={champions}
          disabledNames={picker.disabledNames}
          onSelect={picker.onPick}
          onClose={() => setPicker(null)}
        />
      )}
    </div>
  );
}

function CtrlButton({ children, onClick, color = "gray", active, disabled }) {
  const palette = {
    green: "border-green-500 text-green-400 hover:bg-green-500/10",
    red: "border-red-500 text-red-400 hover:bg-red-500/10",
    blue: "border-arena-blue text-arena-blue hover:bg-arena-blue/10",
    gray: "border-arena-line text-gray-300 hover:bg-arena-panel2",
    gold: "border-arena-gold text-arena-gold hover:bg-arena-gold/10"
  };
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`font-display tracking-wide text-sm rounded border py-2 transition-colors ${palette[color]} ${
        active ? "bg-white/5" : ""
      } ${disabled ? "opacity-30 cursor-not-allowed" : ""}`}
    >
      {children}
    </button>
  );
}

// =====================================================================================
// PHẦN 1: THÔNG TIN TRẬN ĐẤU
// =====================================================================================
function MatchInfoTab({ state, save, updateTeam, updateLineup }) {
  return (
    <div className="space-y-6 max-w-5xl">
      <div className="grid grid-cols-3 gap-3">
        <div className="space-y-1">
          <label className="text-xs text-gray-400">Tên vòng đấu</label>
          <input
            value={state.matchInfo.roundName}
            onChange={(e) => save({ ...state, matchInfo: { ...state.matchInfo, roundName: e.target.value } })}
            className="w-full bg-arena-panel2 border border-arena-line rounded px-3 py-2 text-sm"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs text-gray-400">Thể thức (Bo mấy)</label>
          <input
            value={state.matchInfo.bo}
            onChange={(e) => save({ ...state, matchInfo: { ...state.matchInfo, bo: e.target.value } })}
            className="w-full bg-arena-panel2 border border-arena-line rounded px-3 py-2 text-sm"
            placeholder="Bo3, Bo5..."
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs text-gray-400">Ván hiện tại (Game số mấy)</label>
          <input
            type="number"
            min={1}
            value={state.matchInfo.gameNumber}
            onChange={(e) =>
              save({ ...state, matchInfo: { ...state.matchInfo, gameNumber: Math.max(1, parseInt(e.target.value, 10) || 1) } })
            }
            className="w-full bg-arena-panel2 border border-arena-line rounded px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {["A", "B"].map((teamKey) => (
          <div key={teamKey} className="border border-arena-line rounded-lg p-4 bg-arena-panel space-y-3">
            <div className="flex items-center gap-3">
              <ChampionAvatar name={state.teams[teamKey].name} imageUrl={state.teams[teamKey].logo} size={56} />
              <div className="flex-1 space-y-1">
                <label className="text-xs text-gray-400">Tên đội {teamKey}</label>
                <input
                  value={state.teams[teamKey].name}
                  onChange={(e) => updateTeam(teamKey, "name", e.target.value)}
                  className="w-full bg-arena-panel2 border border-arena-line rounded px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-gray-400">Link logo đội</label>
              <input
                value={state.teams[teamKey].logo}
                onChange={(e) => updateTeam(teamKey, "logo", e.target.value)}
                placeholder="https://..."
                className="w-full bg-arena-panel2 border border-arena-line rounded px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-gray-400">Đội hình thi đấu (5 tuyển thủ)</label>
              <div className="grid grid-cols-1 gap-1.5">
                {state.teams[teamKey].lineup.map((p, i) => (
                  <input
                    key={i}
                    value={p}
                    onChange={(e) => updateLineup(teamKey, i, e.target.value)}
                    placeholder={`Tuyển thủ ${i + 1}`}
                    className="w-full bg-arena-panel2 border border-arena-line rounded px-3 py-1.5 text-sm"
                  />
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// =====================================================================================
// PHẦN 2: LAST PICK
// =====================================================================================
function LastPickTab({ state, champions, onAddRow, onRemoveRow, onClickSlot }) {
  const rowCount = state.lastPicks.A.length;
  const imageFor = (name) => champions.find((c) => c.name === name)?.image_url || null;
  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex items-center justify-between">
        <div className="text-sm text-gray-400">Tướng đã dùng ở các ván trước — mỗi hàng tương ứng 1 ván đấu.</div>
        <button
          onClick={onAddRow}
          className="text-xs px-3 py-1.5 rounded border border-arena-gold text-arena-gold hover:bg-arena-gold/10"
        >
          + Thêm ván đấu
        </button>
      </div>

      {["A", "B"].map((teamKey) => (
        <div key={teamKey} className="space-y-2">
          <div className={`text-sm font-display ${teamKey === state.blueSide ? "text-arena-blue" : "text-arena-red"}`}>
            {state.teams[teamKey].name}
          </div>
          {Array.from({ length: rowCount }).map((_, rowIdx) => (
            <div key={rowIdx} className="flex items-center gap-2">
              <span className="text-xs text-gray-500 w-14 shrink-0">Ván {rowIdx + 1}</span>
              <div className="flex gap-2">
                {state.lastPicks[teamKey][rowIdx].map((champ, slot) => (
                  <button key={slot} onClick={() => onClickSlot(teamKey, rowIdx, slot)}>
                    <ChampionAvatar name={champ} imageUrl={imageFor(champ)} size={48} className="hover:border-arena-gold" />
                  </button>
                ))}
              </div>
              {rowCount > 1 && teamKey === "A" && (
                <button
                  onClick={() => onRemoveRow(rowIdx)}
                  className="text-[11px] text-gray-500 hover:text-red-400 ml-2"
                  title="Xoá ván này"
                >
                  ✕ xoá ván
                </button>
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

// =====================================================================================
// PHẦN 3: DRAFT
// =====================================================================================
function DraftTab({ state, champions, onClickBan, onClickPick, swapMode, swapSelection }) {
  const imageFor = (name) => champions.find((c) => c.name === name)?.image_url || null;
  const phase = state.phases[state.control.currentPhaseIndex];
  const isActive = (side, kind, slot) =>
    phase && phase.team === side && phase.type === kind && phase.slots?.includes(slot);
  const isSelected = (side, slot) => swapSelection?.side === side && swapSelection?.slot === slot;

  const Side = ({ side }) => {
    const teamKey = side === "blue" ? state.blueSide : state.blueSide === "A" ? "B" : "A";
    const color = side === "blue" ? "border-arena-blue" : "border-arena-red";
    const ringColor = side === "blue" ? "ring-arena-blue" : "ring-arena-red";
    const bgColor = side === "blue" ? "bg-arena-blue" : "bg-arena-red";
    const bans = state.draft[side].bans;
    const picks = state.draft[side].picks;
    const reverse = side === "red";
    return (
      <div className={`flex items-center gap-2 ${reverse ? "flex-row-reverse" : ""}`}>
        <div className="flex flex-col gap-1.5">
          {bans.map((champ, i) => {
            const active = isActive(side, "ban", i);
            return (
              <button
                key={i}
                onClick={() => onClickBan(side, i)}
                className={`rounded ${active ? `ring-2 ${ringColor}` : ""} ${active && !champ ? bgColor : ""}`}
              >
                <ChampionAvatar name={champ} imageUrl={imageFor(champ)} size={40} dimmed className={`border ${color}/40`} />
              </button>
            );
          })}
        </div>
        <div className="flex flex-col gap-1.5">
          {picks.map((champ, i) => {
            const active = isActive(side, "pick", i);
            return (
              <button
                key={i}
                onClick={() => onClickPick(side, i)}
                className={`flex items-center gap-2 rounded border px-2 py-1 w-44 ${
                  active && !champ ? `${bgColor} border-transparent` : `${color}/50 bg-arena-panel2`
                } ${active ? `ring-2 ${ringColor}` : ""} ${isSelected(side, i) ? "ring-2 ring-white" : ""} ${
                  reverse ? "flex-row-reverse text-right" : ""
                }`}
              >
                <ChampionAvatar name={champ} imageUrl={imageFor(champ)} size={40} />
                <span className="text-xs truncate">{champ || `Pick ${i + 1}`}</span>
              </button>
            );
          })}
        </div>
        <div className="text-xs w-16 text-gray-400 font-display">
          {state.teams[teamKey].name}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {swapMode && (
        <div className="text-xs bg-arena-gold/10 border border-arena-gold/40 rounded p-2 text-arena-gold max-w-xl">
          Chế độ SWAP: bấm 1 tướng đã pick, rồi bấm tướng thứ 2 CÙNG ĐỘI để đổi vị trí.
        </div>
      )}
      <div className="flex items-start justify-between gap-8 overflow-x-auto scrollbar-thin pb-4">
        <Side side="blue" />
        <Side side="red" />
      </div>
      <p className="text-xs text-gray-500 max-w-xl">
        Ô viền màu (xanh/đỏ) = phase đang diễn ra hiện tại. Trên overlay OBS, ô này sẽ hiện
        tướng dạng "đang nháy" (tô vàng, ẩn hình thật) cho tới khi bạn bấm <strong>Next</strong> —
        lúc đó overlay mới hiện ảnh tướng thật và thanh giờ nhảy sang đội đối diện. Ở đây (trang
        điều khiển) bạn luôn thấy đầy đủ tên/ảnh tướng đã chọn để dễ kiểm tra, và có thể bấm vào
        bất kỳ ô nào, bất cứ lúc nào để đổi ý trước khi bấm Next.
      </p>
    </div>
  );
}

// =====================================================================================
// PHẦN 4: QUẢN LÝ AVATAR TƯỚNG
// =====================================================================================
function ChampionsTab({ champions, refresh }) {
  const [editing, setEditing] = useState(null); // champion object
  const [newName, setNewName] = useState("");
  const [query, setQuery] = useState("");

  const filtered = champions.filter((c) => c.name.toLowerCase().includes(query.toLowerCase()));

  const saveChampion = async (champ) => {
    await fetch(`/api/champions/${champ.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image_url: champ.image_url, role: champ.role, name: champ.name })
    });
    setEditing(null);
    refresh();
  };

  const deleteChampion = async (id) => {
    if (!confirm("Xoá tướng này khỏi danh sách?")) return;
    await fetch(`/api/champions/${id}`, { method: "DELETE" });
    refresh();
  };

  const addChampion = async () => {
    if (!newName.trim()) return;
    await fetch("/api/champions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newName.trim() })
    });
    setNewName("");
    refresh();
  };

  return (
    <div className="max-w-5xl space-y-4">
      <div className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm tướng..."
          className="flex-1 bg-arena-panel2 border border-arena-line rounded px-3 py-2 text-sm"
        />
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Tên tướng mới..."
          className="w-48 bg-arena-panel2 border border-arena-line rounded px-3 py-2 text-sm"
        />
        <button
          onClick={addChampion}
          className="text-sm px-3 py-2 rounded border border-arena-gold text-arena-gold hover:bg-arena-gold/10"
        >
          + Thêm tướng
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
        {filtered.map((c) => (
          <div key={c.id} className="border border-arena-line rounded p-2 bg-arena-panel space-y-1.5">
            <ChampionAvatar name={c.name} imageUrl={c.image_url} size={80} className="w-full" />
            <div className="text-xs font-medium truncate">{c.name}</div>
            {editing?.id === c.id ? (
              <div className="space-y-1">
                <input
                  autoFocus
                  value={editing.image_url}
                  onChange={(e) => setEditing({ ...editing, image_url: e.target.value })}
                  placeholder="Link ảnh tướng..."
                  className="w-full bg-arena-panel2 border border-arena-line rounded px-2 py-1 text-xs"
                />
                <div className="flex gap-1">
                  <button
                    onClick={() => saveChampion(editing)}
                    className="flex-1 text-xs px-2 py-1 rounded border border-green-500 text-green-400"
                  >
                    Lưu
                  </button>
                  <button
                    onClick={() => setEditing(null)}
                    className="flex-1 text-xs px-2 py-1 rounded border border-arena-line"
                  >
                    Huỷ
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-1">
                <button
                  onClick={() => setEditing(c)}
                  className="flex-1 text-xs px-2 py-1 rounded border border-arena-line hover:border-arena-gold"
                >
                  Sửa ảnh
                </button>
                <button
                  onClick={() => deleteChampion(c.id)}
                  className="text-xs px-2 py-1 rounded border border-arena-line hover:border-red-500 hover:text-red-400"
                >
                  ✕
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// =====================================================================================
// PHẦN 5: QUẢN LÝ ÂM THANH
// =====================================================================================
function AudioTab({ state, save }) {
  const setAudio = (field, value) => {
    save({ ...state, audio: { ...state.audio, [field]: value } });
  };

  const fields = [
    {
      key: "bgMusicUrl",
      label: "Nhạc nền Ban/Pick",
      desc: "Phát (lặp lại) ngay khi bấm Start lần đầu, chạy xuyên suốt qua các phase kể cả lúc Stop/Continue, chỉ dừng khi bấm Reset."
    },
    {
      key: "banSoundUrl",
      label: "Hiệu ứng kết thúc phase CẤM",
      desc: "Phát đè lên nhạc nền (không dừng nhạc nền) mỗi khi 1 phase Cấm tướng vừa kết thúc (bấm Next hoặc tự động sang phase)."
    },
    {
      key: "pickSoundUrl",
      label: "Hiệu ứng kết thúc phase CHỌN",
      desc: "Tương tự hiệu ứng Cấm nhưng dùng cho phase Chọn tướng. Riêng phase Swap sẽ không phát hiệu ứng nào."
    }
  ];

  return (
    <div className="max-w-2xl space-y-4">
      <p className="text-sm text-gray-400">
        Dán link file âm thanh (mp3/wav, phải là link truy cập trực tiếp — ví dụ link tải trực tiếp từ
        Google Drive/Dropbox dạng public, hoặc file host ở đâu đó có CORS mở). Việc phát nhạc thực sự diễn ra
        ở trang <code className="text-arena-gold">/overlay</code> (trang OBS capture) chứ không phải ở đây,
        vì đó mới là nơi khán giả nghe được.
      </p>
      {fields.map((f) => (
        <div key={f.key} className="border border-arena-line rounded-lg p-4 bg-arena-panel space-y-2">
          <label className="text-sm font-medium text-white">{f.label}</label>
          <input
            value={state.audio[f.key]}
            onChange={(e) => setAudio(f.key, e.target.value)}
            placeholder="https://..."
            className="w-full bg-arena-panel2 border border-arena-line rounded px-3 py-2 text-sm"
          />
          <p className="text-xs text-gray-500">{f.desc}</p>
          {state.audio[f.key] && (
            // eslint-disable-next-line jsx-a11y/media-has-caption
            <audio controls src={state.audio[f.key]} className="w-full h-9" />
          )}
        </div>
      ))}
    </div>
  );
}
