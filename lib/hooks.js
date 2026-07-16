import { useCallback, useEffect, useRef, useState } from "react";

// Hook dùng chung để đọc + ghi match_state qua API, có polling định kỳ.
// - pollMs: chu kỳ tự động GET lại state từ server (đồng bộ giữa control <-> overlay,
//   hoặc nếu bạn mở nhiều tab control cùng lúc).
// - Khi gọi save(newState), state local được cập nhật ngay (optimistic) và POST lên
//   server; trong 1.2s sau khi save, vòng lặp poll sẽ bỏ qua để tránh bị đè bởi
//   dữ liệu cũ do độ trễ mạng.
export function useMatchState(pollMs = 1000) {
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const skipUntilRef = useRef(0);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch("/api/state");
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || `Lỗi ${res.status} khi gọi /api/state`);
      }
      if (Date.now() > skipUntilRef.current) {
        setState(json.data);
      }
      setError(null);
    } catch (err) {
      setError(String(err.message || err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchState();
    const id = setInterval(fetchState, pollMs);
    return () => clearInterval(id);
  }, [fetchState, pollMs]);

  const save = useCallback(async (nextState) => {
    setState(nextState);
    skipUntilRef.current = Date.now() + 1200;
    try {
      await fetch("/api/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: nextState })
      });
    } catch (err) {
      setError(String(err.message || err));
    }
  }, []);

  const patch = useCallback(async (partial) => {
    skipUntilRef.current = Date.now() + 1200;
    setState((prev) => deepMerge(prev, partial));
    try {
      const res = await fetch("/api/state", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patch: partial })
      });
      const json = await res.json();
      setState(json.data);
    } catch (err) {
      setError(String(err.message || err));
    }
  }, []);

  return { state, setStateLocal: setState, save, patch, loading, error, refresh: fetchState };
}

function deepMerge(target, source) {
  if (Array.isArray(source)) return source;
  if (typeof source !== "object" || source === null) return source;
  const out = { ...target };
  for (const key of Object.keys(source)) {
    if (
      typeof source[key] === "object" &&
      source[key] !== null &&
      !Array.isArray(source[key]) &&
      typeof target?.[key] === "object" &&
      target[key] !== null
    ) {
      out[key] = deepMerge(target[key], source[key]);
    } else {
      out[key] = source[key];
    }
  }
  return out;
}

export function useChampions(pollMs = 15000) {
  const [champions, setChampions] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchChampions = useCallback(async () => {
    try {
      const res = await fetch("/api/champions");
      const json = await res.json();
      setChampions(json.champions || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchChampions();
    const id = setInterval(fetchChampions, pollMs);
    return () => clearInterval(id);
  }, [fetchChampions, pollMs]);

  return { champions, loading, refresh: fetchChampions };
}

// Tính số giây còn lại của phase hiện tại dựa trên timer trong state.
export function computeRemainingSeconds(timer) {
  if (!timer) return 0;
  if (!timer.running || !timer.lastStartedAt) return Math.max(0, timer.remainingSeconds);
  const elapsed = (Date.now() - timer.lastStartedAt) / 1000;
  return Math.max(0, timer.remainingSeconds - elapsed);
}

// Quản lý phát âm thanh trên trang /overlay: nhạc nền (loop, theo cờ bgMusicPlaying) +
// hiệu ứng 1 lần khi 1 phase ban/pick vừa kết thúc (theo control.soundEvent.id).
// enabled=false (ví dụ ở các overlay Last Pick riêng) thì hook không làm gì cả, tránh phát
// trùng âm thanh nếu bạn mở nhiều Browser Source cùng lúc trong OBS.
export function useDraftAudio(state, enabled) {
  const bgRef = useRef(null);
  const lastSoundIdRef = useRef(0);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!enabled || !state?.audio?.bgMusicUrl) return;
    const url = state.audio.bgMusicUrl;
    if (!bgRef.current) {
      bgRef.current = new Audio(url);
      bgRef.current.loop = true;
    }
    if (bgRef.current.src !== url) {
      bgRef.current.src = url;
    }
    if (state.control.bgMusicPlaying) {
      bgRef.current.play().catch(() => {});
    } else {
      bgRef.current.pause();
      bgRef.current.currentTime = 0;
    }
  }, [enabled, state?.audio?.bgMusicUrl, state?.control?.bgMusicPlaying]);

  useEffect(() => {
    if (!enabled) return;
    const evt = state?.control?.soundEvent;
    if (!evt) return;
    // Lần đầu tiên nhận state: chỉ ghi nhận id hiện tại làm mốc, KHÔNG phát (tránh phát lại
    // hiệu ứng của phase đã xảy ra từ trước khi mới load/refresh trang overlay).
    if (!initializedRef.current) {
      lastSoundIdRef.current = evt.id;
      initializedRef.current = true;
      return;
    }
    if (!evt.id || evt.id === lastSoundIdRef.current) return;
    lastSoundIdRef.current = evt.id;
    const url = evt.type === "ban" ? state.audio?.banSoundUrl : evt.type === "pick" ? state.audio?.pickSoundUrl : null;
    if (!url) return;
    const sfx = new Audio(url);
    sfx.play().catch(() => {});
  }, [enabled, state?.control?.soundEvent?.id]);
}
