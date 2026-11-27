"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import {
  DEFAULT_SETTINGS,
  DIFFICULTIES,
  GameSettings,
  keyLabel,
  readSettings,
  SETTINGS_STORAGE_KEY,
  type Settings,
} from "./game-settings";
import styles from "./wall.module.css";

type Lane = 0 | 1;
type Phase = "ready" | "loading" | "playing" | "paused" | "failed" | "cleared" | "error";
type LaneFeedback = { id: number; kind: "hit" | "miss" | "tap"; position: number };
type Note = { time: number; lane: Lane; duration: number };
type Round = { next: number; hits: number; misses: number; points: number };

const EMPTY_ROUND: Round = { next: 0, hits: 0, misses: 0, points: 0 };
const BEST_SCORE_KEY = "wall-bad-apple-best";
const TAP_POINTS = 100;
const HOLD_POINTS = 200;
const PATTERN: Lane[] = [0, 1, 0, 0, 1, 0, 1, 1];
// Match the layout that shows the touch controller.
const TOUCH_LAYOUT_QUERY = "(max-width: 1024px), (pointer: coarse)";

const BEAT = 60 / 138;
const CHART: Note[] = [];
for (let beat = 8; beat <= 499;) {
  const duration = beat % 12 === 0 ? 2 * BEAT : 0;
  CHART.push({ time: 0.08 + beat * BEAT, lane: PATTERN[CHART.length % PATTERN.length], duration });
  beat += duration ? 3 : beat < 24 ? 2 : 1;
}

export function RhythmGame() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const gameRef = useRef<HTMLElement>(null);
  const round = useRef({ ...EMPTY_ROUND });
  const holdSource = useRef<string | null>(null);
  const bestRef = useRef(0);
  const [holding, setHolding] = useState(false);
  const [best, setBest] = useState(0);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const { hitWindow, approach, missLimit } = DIFFICULTIES[settings.difficulty];
  const [touchLayout, setTouchLayout] = useState(false);
  const lateWindow = touchLayout ? 0 : hitWindow;
  const { keys } = settings;
  const [phase, setPhase] = useState<Phase>("ready");
  const [time, setTime] = useState(0);
  const [score, setScore] = useState(EMPTY_ROUND);
  const [feedback, setFeedback] = useState<Partial<Record<Lane, LaneFeedback>>>({});

  useEffect(() => {
    setSettings(readSettings());
    try {
      const saved = Number(localStorage.getItem(BEST_SCORE_KEY));
      if (Number.isSafeInteger(saved) && saved > 0) {
        bestRef.current = saved;
        setBest(saved);
      }
    } catch {
      // Play is available when storage is blocked.
    }
    const query = window.matchMedia(TOUCH_LAYOUT_QUERY);
    const updateLayout = () => setTouchLayout(query.matches);
    updateLayout();
    query.addEventListener("change", updateLayout);
    return () => query.removeEventListener("change", updateLayout);
  }, []);

  function saveSettings(next: Settings) {
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Settings still apply for this visit if storage is unavailable.
    }
  }

  const showFeedback = useCallback((lane: Lane, kind: LaneFeedback["kind"], offset = 0) => {
    setFeedback((previous) => ({
      ...previous,
      [lane]: {
        id: (previous[lane]?.id ?? 0) + 1,
        kind,
        position: 14 + offset / approach * 86,
      },
    }));
  }, [approach]);

  const finishNote = useCallback((note: Note, kind: "hit" | "miss", offset = 0) => {
    const current = round.current;
    current.next += 1;
    showFeedback(note.lane, kind, offset);
    if (kind === "miss") {
      current.misses += 1;
      if (current.misses === missLimit) {
        videoRef.current?.pause();
        setPhase("failed");
      }
      return;
    }
    current.hits += 1;
    current.points += note.duration ? HOLD_POINTS : TAP_POINTS;
    if (current.points > bestRef.current) {
      bestRef.current = current.points;
      setBest(current.points);
      try {
        localStorage.setItem(BEST_SCORE_KEY, String(current.points));
      } catch {
        // Keep the best score for this visit if storage is blocked.
      }
    }
  }, [missLimit, showFeedback]);

  const advance = useCallback((now: number) => {
    const current = round.current;
    const previous = current.next;
    const held = CHART[current.next];
    if (holdSource.current !== null && now >= held.time + held.duration) {
      holdSource.current = null;
      setHolding(false);
      finishNote(held, "hit");
    }
    while (
      current.misses < missLimit &&
      holdSource.current === null &&
      current.next < CHART.length &&
      now >= CHART[current.next].time + lateWindow
    ) {
      finishNote(CHART[current.next], "miss", -lateWindow);
    }
    if (current.next !== previous) setScore({ ...current });
    return current.misses < missLimit;
  }, [finishNote, lateWindow, missLimit]);

  useEffect(() => {
    if (phase !== "playing") return;
    const video = videoRef.current;
    if (!video) return;

    let frame: number;
    const update = () => {
      const now = video.currentTime;
      setTime(now);
      if (advance(now)) frame = requestAnimationFrame(update);
    };

    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [advance, phase]);

  async function start() {
    const video = videoRef.current;
    if (!video) return;

    round.current = { ...EMPTY_ROUND };
    holdSource.current = null;
    setHolding(false);
    setScore({ ...round.current });
    setFeedback({});
    setTime(0);
    setPhase("loading");
    gameRef.current?.focus();

    if (!video.getAttribute("src") || phase === "error") {
      video.src = "/wall-bad-apple.mp4";
    } else {
      video.currentTime = 0;
    }

    try {
      await video.play();
      setPhase("playing");
    } catch {
      setPhase("error");
    }
  }

  async function resume() {
    const video = videoRef.current;
    if (!video || phase !== "paused") return;
    gameRef.current?.focus();
    try {
      await video.play();
      setPhase("playing");
    } catch {
      setPhase("error");
    }
  }

  function press(lane: Lane, source: string) {
    const video = videoRef.current;
    if (phase !== "playing" || !video || video.paused || video.seeking) return;
    const now = video.currentTime;
    const previous = round.current.next;
    if (!advance(now) || holdSource.current !== null) return;

    const current = round.current;
    const note = CHART[current.next];
    if (note?.lane === lane && now >= note.time - hitWindow) {
      if (note.duration) {
        holdSource.current = source;
        setHolding(true);
      } else {
        finishNote(note, "hit", note.time - now);
        setScore({ ...current });
      }
    } else if (current.next === previous) {
      showFeedback(lane, "tap");
    }
  }

  const release = useCallback((source: string | null) => {
    if (source === null || holdSource.current !== source) return;
    if (!advance(videoRef.current?.currentTime ?? 0) || holdSource.current !== source) return;
    holdSource.current = null;
    setHolding(false);
    finishNote(CHART[round.current.next], "miss");
    setScore({ ...round.current });
  }, [advance, finishNote]);

  useEffect(() => {
    const cancelHold = () => release(holdSource.current);
    window.addEventListener("blur", cancelHold);
    return () => window.removeEventListener("blur", cancelHold);
  }, [release]);

  function buttonInput(lane: Lane) {
    return {
      onPointerDown(event: PointerEvent<HTMLButtonElement>) {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        press(lane, `pointer-${event.pointerId}`);
      },
      onLostPointerCapture(event: PointerEvent<HTMLButtonElement>) {
        release(`pointer-${event.pointerId}`);
      },
      onClick(event: MouseEvent<HTMLButtonElement>) {
        if (event.detail !== 0) return;
        press(lane, "button");
        release("button");
      },
    };
  }

  const upcoming: Note[] = [];
  for (let index = score.next; index < CHART.length && CHART[index].time <= time + approach; index += 1) {
    upcoming.push(CHART[index]);
  }
  const currentNote = CHART[score.next];
  const inWindow = currentNote && time >= currentNote.time - hitWindow && time < currentNote.time + lateWindow;
  const holdProgress = holding && currentNote
    ? Math.max(0, Math.min(1, (time - currentNote.time) / currentNote.duration))
    : 0;
  const roundActive = phase === "playing" || phase === "paused";
  const results = {
    paused: "Paused.",
    failed: "Ah snap! you need to up yo game fam. Try again?",
    cleared: "Song complete.",
    error: "The track couldn’t play.",
  };
  const result = phase in results ? results[phase as keyof typeof results] : "";

  return (
    <>
      <nav className={styles.wallNav} aria-label="Wall">
        <Link href="/" className={styles.back}>← Home</Link>
        <GameSettings settings={settings} disabled={phase === "loading" || roundActive} onSave={saveSettings} />
      </nav>
      <section
        ref={gameRef}
        tabIndex={-1}
        className={styles.game}
        aria-labelledby="wall-game-title"
        onKeyDown={(event) => {
          if (event.altKey || event.ctrlKey || event.metaKey) return;
          if (roundActive && event.key === "Escape") {
            event.preventDefault();
            if (event.repeat) return;
            if (phase === "paused") {
              void resume();
            } else if (videoRef.current) {
              const video = videoRef.current;
              video.pause();
              setTime(video.currentTime);
              if (advance(video.currentTime)) setPhase("paused");
            }
            return;
          }
          if (phase !== "playing") return;
          const lane = keys.findIndex((key) => key.toLowerCase() === event.key.toLowerCase());
          if (lane === -1) return;
          event.preventDefault();
          event.stopPropagation();
          if (!event.repeat) press(lane as Lane, keys[lane]);
        }}
        onKeyUp={(event) => {
          const key = keys.find((binding) => binding.toLowerCase() === event.key.toLowerCase());
          if (key) release(key);
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) release(holdSource.current);
        }}
      >
        <header className={styles.header}>
          <h1 id="wall-game-title">Bad Apple!!</h1>
          <span>3:39</span>
        </header>
        <div className={styles.tv}>
          <div className={styles.screen}>
            <video
              ref={videoRef}
              poster="/wall-bad-apple.webp"
              preload="none"
              playsInline
              aria-label="Bad Apple music video"
              onError={() => setPhase("error")}
              onEnded={(event) => {
                if (advance(event.currentTarget.currentTime)) setPhase("cleared");
              }}
            />
            {phase !== "playing" && (
              <div className={styles.overlay}>
                {result && <p role="status">{result}</p>}
                {phase === "loading" ? (
                  <p role="status">Loading track…</p>
                ) : phase === "paused" ? (
                  <button type="button" className={styles.action} onClick={resume}>
                    Resume
                  </button>
                ) : (
                  <button type="button" className={styles.action} onClick={start}>
                    {phase === "ready" ? "Start game" : "Restart"}
                  </button>
                )}
              </div>
            )}
            {phase === "playing" && time < 3 && (
              <span className={styles.countdown} aria-hidden="true">{Math.ceil(3 - time)}</span>
            )}
          </div>
        </div>

        <div className={styles.score}>
          <span>Score <strong>{score.points}</strong></span>
          <span>Best <strong>{best}</strong></span>
          <span>Hits <strong>{score.hits}</strong></span>
          <span>Misses <strong>{score.misses}/{missLimit}</strong></span>
        </div>
        <p className={styles.instructions}>
          <span className={styles.keyboardInstructions}>Tap a lane or press {keyLabel(keys[0])} or {keyLabel(keys[1])}</span>
          <span className={styles.touchInstructions}>Tap Left for the top lane or Right for the bottom lane</span>
          {" near the line. Keep pressing for long bars."}
          <span className={styles.keyboardInstructions}> Esc pauses the game.</span>
        </p>

        <div className={styles.lanes}>
          {keys.map((key, index) => {
            const lane = index as Lane;
            const effect = feedback[lane];
            const laneHolding = holding && currentNote?.lane === lane;
            return (
              <button
                key={lane}
                type="button"
                className={styles.lane}
                data-cue={phase === "playing" && (laneHolding || (inWindow && currentNote.lane === lane))}
                aria-label={`${lane === 0 ? "Left" : "Right"} lane, ${keyLabel(key)}`}
                {...buttonInput(lane)}
              >
                <span className={styles.track} aria-hidden="true">
                  {roundActive && upcoming
                    .filter((note) => note.lane === lane)
                    .map((note) => {
                      const active = laneHolding && note === currentNote;
                      const offset = active ? 0 : (note.time - time) / approach * 86;
                      return (
                        <span
                          className={styles.note}
                          data-hold={note.duration > 0}
                          key={note.time}
                          style={{
                            transform: `translateX(${offset}cqw)`,
                            width: note.duration ? `calc(10px + ${note.duration / approach * 86}cqw)` : undefined,
                          }}
                        >
                          {active && <span className={styles.holdFill} style={{ width: `${holdProgress * 100}%` }} />}
                        </span>
                      );
                    })}
                  {phase === "playing" && currentNote?.duration > 0 && currentNote.lane === lane && (
                    <span className={styles.holdCue} data-holding={laneHolding}>Hold</span>
                  )}
                  {effect && (
                    <span className={styles.feedback} key={effect.id} data-kind={effect.kind}>
                      <span className={styles.burst} style={{ left: `${effect.position}%` }}>
                        <i /><i /><i /><i />
                      </span>
                      <span className={styles.feedbackText}>
                        {effect.kind === "hit" ? "Hit" : effect.kind === "miss" ? "Miss" : ""}
                      </span>
                    </span>
                  )}
                </span>
                <kbd>{keyLabel(key)}</kbd>
              </button>
            );
          })}
        </div>
        <div className={styles.touchControls} role="group" aria-label="Touch controls">
          <button type="button" {...buttonInput(0)}>
            <span aria-hidden="true">←</span> Left
          </button>
          <button type="button" {...buttonInput(1)}>
            Right <span aria-hidden="true">→</span>
          </button>
        </div>
      </section>
    </>
  );
}
