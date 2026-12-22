"use client";
import { useRef, useEffect, useState } from "react";
import { useDecorations } from "@/contexts/decoration-provider";
import styles from "./festival.module.css";

const themes = ["christmas", "diwali", "new-year", "onam"];
const greetings = [
  "Merry Christmas",
  "Happy Diwali",
  "Happy New Year",
  "Happy Onam",
];

function Scene({ header = false }: { header?: boolean }) {
  const { activeTheme } = useDecorations();
  const mode = themes.indexOf(activeTheme || "none");
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    setPaused(document.documentElement.dataset.festivalPaused === "true");
  }, []);
  const overlay = useRef<HTMLCanvasElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (mode < 0) return;
    let stopped = false;
    let cleanup: (() => void) | undefined;
    import("./festival").then(({ mountFestival }) => {
      if (!stopped && canvas.current)
        cleanup = mountFestival(canvas.current, mode, header, overlay.current);
    });
    return () => {
      stopped = true;
      cleanup?.();
    };
  }, [mode, header]);
  if (mode < 0) return null;
  return (
    <div
      className={header ? styles.greeting : styles.scene}
      data-season={activeTheme}
      aria-hidden={header || undefined}
    >
      {header && <span>{greetings[mode]}</span>}
      {!header && (
        <canvas className={styles.overlay} ref={overlay} aria-hidden="true" />
      )}
      <canvas ref={canvas} aria-hidden="true" />
      {!header && (
        <button
          type="button"
          className={styles.pause}
          aria-label={paused ? "Play decorations" : "Pause decorations"}
          title={paused ? "Play decorations" : "Pause decorations"}
          onClick={() => {
            document.documentElement.dataset.festivalPaused = String(!paused);
            setPaused(!paused);
            window.dispatchEvent(new Event("festival-motion"));
          }}
        >
          {paused ? "▶" : "Ⅱ"}
        </button>
      )}
    </div>
  );
}
export function SeasonalGreeting() {
  return <Scene header />;
}
export function DecorationProvider() {
  return <Scene />;
}
