import type { Metadata } from "next";
import { socialMeta } from "@/lib/seo";
import { RhythmGame } from "./rhythm-game";
import styles from "./wall.module.css";

export const metadata: Metadata = socialMeta({
  title: "SyncLine — Aniket Dhakane",
  description: "Play SyncLine, a two-lane rhythm game in the Arcade.",
  path: "/wall",
  image: "wall",
  alt: "SyncLine — Aniket Dhakane’s Arcade",
});

export default function Wall() {
  return (
    <main className={styles.wall}>
      <RhythmGame />
    </main>
  );
}
