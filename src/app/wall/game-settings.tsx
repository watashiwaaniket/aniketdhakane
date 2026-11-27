"use client";

import { useRef, useState } from "react";
import styles from "./wall.module.css";

export const DIFFICULTIES = {
  easy: { label: "Easy", hitWindow: 0.22, approach: 1.9, missLimit: 10 },
  normal: { label: "Normal", hitWindow: 0.16, approach: 1.5, missLimit: 6 },
  hard: { label: "Hard", hitWindow: 0.10, approach: 1.15, missLimit: 3 },
} as const;

export type Settings = {
  keys: [string, string];
  difficulty: keyof typeof DIFFICULTIES;
};

export const DEFAULT_SETTINGS: Settings = { keys: ["f", "j"], difficulty: "normal" };
export const SETTINGS_STORAGE_KEY = "wall-game-settings";

function isBindableKey(key: unknown): key is string {
  return typeof key === "string" && (/^[ -~]$/.test(key) || /^Arrow(Up|Down|Left|Right)$/.test(key));
}

function normalizeKey(key: string) {
  return key.startsWith("Arrow") ? key : key.toLowerCase();
}

function isDifficulty(value: unknown): value is Settings["difficulty"] {
  return typeof value === "string" && Object.hasOwn(DIFFICULTIES, value);
}

export function readSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) ?? "null");
    if (Array.isArray(saved?.keys) && saved.keys.length === 2 && saved.keys.every(isBindableKey)) {
      const [left, right] = saved.keys.map(normalizeKey);
      if (left !== right && isDifficulty(saved.difficulty)) {
        return { keys: [left, right], difficulty: saved.difficulty };
      }
    }
  } catch {
    // Storage can be unavailable or contain invalid JSON.
  }
  return DEFAULT_SETTINGS;
}

export function keyLabel(key: string) {
  return key === " " ? "Space" : key.startsWith("Arrow") ? key.slice(5) : key.toUpperCase();
}

export function GameSettings({
  settings,
  disabled,
  onSave,
}: {
  settings: Settings;
  disabled: boolean;
  onSave: (settings: Settings) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(settings);
  const [message, setMessage] = useState("");

  return (
    <>
      <button
        type="button"
        className={styles.settingsButton}
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={() => {
          setDraft(settings);
          setMessage("");
          dialogRef.current?.showModal();
        }}
      >
        Settings
      </button>
      <dialog ref={dialogRef} className={styles.settingsDialog} aria-labelledby="wall-settings-title">
        <form onSubmit={(event) => {
          event.preventDefault();
          onSave(draft);
          dialogRef.current?.close();
        }}>
          <h2 id="wall-settings-title">Game settings</h2>
          <p id="wall-keybind-help">Focus a key field, then press a letter, number, symbol, arrow key, or Space.</p>
          <div className={styles.keybinds}>
            {(["Left lane", "Right lane"] as const).map((label, index) => (
              <label key={label}>
                {label}
                <input
                  readOnly
                  aria-describedby="wall-keybind-help"
                  value={keyLabel(draft.keys[index])}
                  onKeyDown={(event) => {
                    if (event.altKey || event.ctrlKey || event.metaKey || !isBindableKey(event.key)) return;
                    event.preventDefault();
                    event.stopPropagation();
                    const key = normalizeKey(event.key);
                    if (draft.keys[1 - index] === key) {
                      setMessage("Choose a different key for each lane.");
                      return;
                    }
                    const keys: Settings["keys"] = [...draft.keys];
                    keys[index] = key;
                    setDraft({ ...draft, keys });
                    setMessage("");
                  }}
                />
              </label>
            ))}
          </div>
          {message && <p role="status">{message}</p>}
          <label>
            Difficulty
            <select value={draft.difficulty} onChange={(event) => {
              const difficulty = event.target.value;
              if (isDifficulty(difficulty)) setDraft({ ...draft, difficulty });
            }}>
              {Object.entries(DIFFICULTIES).map(([value, { label }]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <div className={styles.settingsActions}>
            <button type="button" className={styles.settingsButton} onClick={() => dialogRef.current?.close()}>Cancel</button>
            <button type="submit" className={styles.action}>Save settings</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
