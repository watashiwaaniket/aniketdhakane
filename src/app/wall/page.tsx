import type { Metadata } from "next";
import { socialMeta } from "@/lib/seo";
import { RhythmGame } from "./rhythm-game";
import styles from "./wall.module.css";

export const metadata: Metadata = socialMeta({
  title: "Wall — Aniket Dhakane",
  description: "Play a two-lane Bad Apple rhythm game on the Wall.",
  path: "/wall",
  image: "wall",
  alt: "Aniket Dhakane’s Wall",
});

export default function Wall() {
  return (
    <main className={styles.wall}>
      <RhythmGame />
    </main>
  );
}
