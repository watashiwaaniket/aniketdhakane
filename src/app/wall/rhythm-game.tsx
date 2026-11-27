"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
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
type Phase = "ready" | "loading" | "playing" | "failed" | "cleared" | "error";
type LaneFeedback = { id: number; kind: "hit" | "miss" | "tap"; position: number };

const MISS_LIMIT = 3;
const PATTERN: Lane[] = [0, 1, 0, 0, 1, 0, 1, 1];

// The opening section of the supplied recording runs at approximately 138 BPM.
const CHART = [
  ...Array.from({ length: 8 }, (_, index) => 8 + index * 2),
  ...Array.from({ length: 46 }, (_, index) => 24 + index),
].map((beat, index) => ({
  time: 0.08 + beat * (60 / 138),
  lane: PATTERN[index % PATTERN.length],
}));

export function RhythmGame() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const gameRef = useRef<HTMLElement>(null);
  const round = useRef({ next: 0, hits: 0, misses: 0 });
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const { hitWindow, approach } = DIFFICULTIES[settings.difficulty];
  const { keys } = settings;
  const [phase, setPhase] = useState<Phase>("ready");
  const [time, setTime] = useState(0);
  const [score, setScore] = useState({ next: 0, hits: 0, misses: 0 });
  const [feedback, setFeedback] = useState<Partial<Record<Lane, LaneFeedback>>>({});

  useEffect(() => {
    setSettings(readSettings());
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

  const countMisses = useCallback((now: number) => {
    const current = round.current;
    const previous = current.next;
    while (
      current.misses < MISS_LIMIT &&
      current.next < CHART.length &&
      CHART[current.next].time + hitWindow < now
    ) {
      const missed = CHART[current.next];
      showFeedback(missed.lane, "miss", -hitWindow);
      current.next += 1;
      current.misses += 1;
    }
    if (current.next !== previous) setScore({ ...current });

    if (current.misses === MISS_LIMIT) {
      videoRef.current?.pause();
      setTime(now);
      setPhase("failed");
      return false;
    }
    return true;
  }, [hitWindow, showFeedback]);

  useEffect(() => {
    if (phase !== "playing") return;
    const video = videoRef.current;
    if (!video) return;

    let frame: number;
    const update = () => {
      const now = video.currentTime;
      if (!countMisses(now)) return;
      setTime(now);
      frame = requestAnimationFrame(update);
    };

    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [countMisses, phase]);

  async function start() {
    const video = videoRef.current;
    if (!video) return;

    round.current = { next: 0, hits: 0, misses: 0 };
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

  function hit(lane: Lane) {
    const video = videoRef.current;
    if (phase !== "playing" || !video || video.paused || video.seeking) return;
    const now = video.currentTime;
    const previous = round.current.next;
    if (!countMisses(now)) return;

    const current = round.current;
    const note = CHART[current.next];
    if (note?.lane === lane && Math.abs(note.time - now) <= hitWindow) {
      showFeedback(lane, "hit", note.time - now);
      current.next += 1;
      current.hits += 1;
      setScore({ ...current });
    } else if (current.next === previous) {
      showFeedback(lane, "tap");
    }
  }

  const upcoming = CHART.slice(score.next).filter((note) => note.time <= time + approach);
  const currentNote = CHART[score.next];
  const inWindow = currentNote && Math.abs(currentNote.time - time) <= hitWindow;
  const results = {
    failed: "Ah snap! you need to up yo game fam. Try again?",
    cleared: "Track cleared.",
    error: "The track couldn’t play.",
  };
  const result = phase === "failed" || phase === "cleared" || phase === "error"
    ? results[phase]
    : "";

  return (
    <>
      <nav className={styles.wallNav} aria-label="Wall">
        <Link href="/" className={styles.back}>← Home</Link>
        <GameSettings settings={settings} disabled={phase === "loading" || phase === "playing"} onSave={saveSettings} />
      </nav>
      <section
        ref={gameRef}
        tabIndex={-1}
        className={styles.game}
        aria-labelledby="wall-game-title"
        onKeyDown={(event) => {
          if (phase !== "playing" || event.altKey || event.ctrlKey || event.metaKey) return;
          const lane = keys.findIndex((key) => key.toLowerCase() === event.key.toLowerCase());
          if (lane === -1) return;
          event.preventDefault();
          event.stopPropagation();
          if (!event.repeat) hit(lane as Lane);
        }}
      >
        <header className={styles.header}>
          <h1 id="wall-game-title">Bad Apple!!</h1>
          <span>32 sec</span>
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
                if (countMisses(event.currentTarget.currentTime)) setPhase("cleared");
              }}
            />
            {phase !== "playing" && (
              <div className={styles.overlay}>
                {result && <p role="status">{result}</p>}
                {phase === "loading" ? (
                  <p role="status">Loading track…</p>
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
          <span>Hits <strong>{score.hits}</strong></span>
          <span>Misses <strong>{score.misses}/{MISS_LIMIT}</strong></span>
        </div>
        <p className={styles.instructions}>
          <span className={styles.keyboardInstructions}>Tap a lane or press {keyLabel(keys[0])} or {keyLabel(keys[1])}</span>
          <span className={styles.touchInstructions}>Tap Left for the top lane or Right for the bottom lane</span>
          {" as a note reaches the line. Three misses end the run."}
        </p>

        <div className={styles.lanes}>
          {keys.map((key, index) => {
            const lane = index as Lane;
            const effect = feedback[lane];
            return (
              <button
                key={lane}
                type="button"
                className={styles.lane}
                data-cue={phase === "playing" && inWindow && currentNote.lane === lane}
                aria-label={`${lane === 0 ? "Left" : "Right"} lane, ${keyLabel(key)}`}
                onClick={() => hit(lane)}
              >
                <span className={styles.track} aria-hidden="true">
                  {(phase === "playing" || phase === "failed") && upcoming
                    .filter((note) => note.lane === lane)
                    .map((note) => (
                      <span
                        className={styles.note}
                        key={note.time}
                        style={{ transform: `translateX(${(note.time - time) / approach * 86}cqw)` }}
                      />
                    ))}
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
          <button type="button" onClick={() => hit(0)}>
            <span aria-hidden="true">←</span> Left
          </button>
          <button type="button" onClick={() => hit(1)}>
            Right <span aria-hidden="true">→</span>
          </button>
        </div>
      </section>
    </>
  );
}
