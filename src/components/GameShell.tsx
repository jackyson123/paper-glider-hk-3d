"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  LANDMARKS,
  modeById,
  type LandmarkId,
  type Mode,
  type PlaneId,
} from "@/lib/game/constants";
import type { RunEvent, RunSnapshot } from "@/lib/game/engine";
import { dailySeed, hkDateKey } from "@/lib/game/rng";
import { emptySave, loadSave, recordRun, setMuted as persistMuted, type SaveData } from "@/lib/game/storage";
import { GameScene, type ScenePhase } from "@/lib/scene/GameScene";
import CodexModal from "./CodexModal";
import HowToPlay from "./HowToPlay";
import Hud from "./Hud";
import PauseOverlay from "./PauseOverlay";
import ResultScreen from "./ResultScreen";
import TitleScreen from "./TitleScreen";
import type { RunResult, Toast } from "./types";

type Screen = "title" | "playing" | "result";


export default function GameShell() {
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<GameScene | null>(null);
  const saveRef = useRef<SaveData>(emptySave());
  const modeRef = useRef<Mode>("endless");
  const planeRef = useRef<PlaneId>("classic");
  const dateKeyRef = useRef<string>(hkDateKey(new Date()));
  const toastSeq = useRef(0);
  const resultTimer = useRef<number | null>(null);

  const [save, setSaveState] = useState<SaveData>(() => emptySave());
  const [screen, setScreen] = useState<Screen>("title");
  const [mode, setModeState] = useState<Mode>("endless");
  const [planeId, setPlaneState] = useState<PlaneId>("classic");
  const [phase, setPhase] = useState<ScenePhase>("idle");
  const [snapshot, setSnapshot] = useState<RunSnapshot | null>(null);
  const [charge, setCharge] = useState(0);
  const [paused, setPaused] = useState(false);
  const [codexOpen, setCodexOpen] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const commitSave = useCallback((next: SaveData) => {
    saveRef.current = next;
    setSaveState(next);
  }, []);

  const pushToast = useCallback((text: string, tone: Toast["tone"]) => {
    toastSeq.current += 1;
    const id = toastSeq.current;
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => toast.id !== id));
    }, 1900);
  }, []);

  const handleEvent = useCallback(
    (event: RunEvent) => {
      if (event.type === "gate") {
        pushToast(
          event.perfect ? `環心！+${event.points} ×${event.multiplier}` : `+${event.points} ×${event.multiplier}`,
          event.perfect ? "gold" : "plain",
        );
      } else if (event.type === "unlock") {
        const spec = LANDMARKS.find((item) => item.id === event.landmarkId);
        pushToast(`彈起 · ${spec?.name ?? event.landmarkId}`, "jade");
      } else if (event.type === "over") {
        const outcome = recordRun(saveRef.current, {
          mode: modeRef.current,
          score: event.score,
          combo: event.bestCombo,
          unlocked: event.unlocked,
          dateKey: dateKeyRef.current,
        });
        commitSave(outcome.save);
        const next: RunResult = {
          mode: modeRef.current,
          planeId: planeRef.current,
          reason: event.reason,
          score: event.score,
          gates: event.gatesHit,
          bestCombo: event.bestCombo,
          distance: event.distance,
          unlocked: event.unlocked as LandmarkId[],
          newBest: outcome.newBest,
          newUnlocks: outcome.newUnlocks,
          dateKey: dateKeyRef.current,
        };
        if (resultTimer.current) window.clearTimeout(resultTimer.current);
        resultTimer.current = window.setTimeout(() => {
          setResult(next);
          setPaused(false);
          setScreen("result");
        }, 900);
      }
    },
    [commitSave, pushToast],
  );

  // The WebGL scene is created once and lives for the whole session.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const scene = new GameScene(
      host,
      {
        onSnapshot: (next) => setSnapshot(next),
        onEvent: handleEvent,
        onPhase: (next) => setPhase(next),
        onCharge: (value) => setCharge(value),
      },
      saveRef.current.muted,
    );
    sceneRef.current = scene;
    const onResize = () => scene.resize();
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    window.__paperGlider = {
      snapshot: () => scene.snapshot(),
      debug: () => scene.debugState(),
      launch: (power: number) => scene.launchAt(power),
      setKey: (code: string, down: boolean) => scene.setKey(code, down),
      advance: (seconds: number) => scene.advance(seconds),
      sample: () => scene.sampleFrame(),
    };
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
      scene.dispose();
      sceneRef.current = null;
      delete window.__paperGlider;
    };
  }, [handleEvent]);

  useEffect(() => {
    const loaded = loadSave();
    saveRef.current = loaded;
    setSaveState(loaded);
    dateKeyRef.current = hkDateKey(new Date());
    sceneRef.current?.setMuted(loaded.muted);
  }, []);

  const startRun = useCallback((nextMode: Mode = modeRef.current, nextPlane: PlaneId = planeRef.current) => {
    const scene = sceneRef.current;
    if (!scene) return;
    modeRef.current = nextMode;
    planeRef.current = nextPlane;
    setModeState(nextMode);
    setPlaneState(nextPlane);
    dateKeyRef.current = hkDateKey(new Date());
    const seed =
      nextMode === "daily"
        ? dailySeed(dateKeyRef.current)
        : Math.floor(Math.random() * 0x7fffffff);
    if (resultTimer.current) window.clearTimeout(resultTimer.current);
    setResult(null);
    setPaused(false);
    setCharge(0);
    setToasts([]);
    setCodexOpen(false);
    setHowOpen(false);
    scene.start({ mode: nextMode, planeId: nextPlane, seed });
    setScreen("playing");
  }, []);

  const toMenu = useCallback(() => {
    sceneRef.current?.setPaused(false);
    sceneRef.current?.menu();
    setPaused(false);
    setResult(null);
    setScreen("title");
  }, []);

  const pause = useCallback(() => {
    if (screen !== "playing") return;
    sceneRef.current?.setPaused(true);
    setPaused(true);
  }, [screen]);

  const resume = useCallback(() => {
    sceneRef.current?.setPaused(false);
    setPaused(false);
  }, []);

  const toggleMute = useCallback(() => {
    const next = persistMuted(saveRef.current, !saveRef.current.muted);
    commitSave(next);
    sceneRef.current?.setMuted(next.muted);
  }, [commitSave]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.code === "KeyP") {
        if (codexOpen) setCodexOpen(false);
        else if (howOpen) setHowOpen(false);
        else if (screen === "playing") {
          if (paused) resume();
          else pause();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [screen, paused, codexOpen, howOpen, pause, resume]);

  useEffect(() => {
    const onHide = () => {
      if (document.hidden && screen === "playing" && !paused) pause();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [screen, paused, pause]);

  const activeMode = result ? modeById(result.mode) : modeById(mode);
  const currentBest =
    activeMode.id === "daily" ? (save.daily[dateKeyRef.current] ?? 0) : save.best[activeMode.id];

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#dfeef4]">
      <div ref={hostRef} className="absolute inset-0 z-0" data-testid="stage" />
      <div className="vignette pointer-events-none absolute inset-0 z-10" />
      <div className="grain pointer-events-none absolute inset-0 z-10" />

      {screen === "playing" && snapshot ? (
        <Hud
          snapshot={snapshot}
          best={currentBest}
          mode={activeMode}
          muted={save.muted}
          paused={paused}
          phase={phase}
          charge={charge}
          toasts={toasts}
          discovered={new Set([...save.unlocked, ...snapshot.unlocked]).size}
          totalLandmarks={LANDMARKS.length}
          onPause={pause}
          onResume={resume}
          onToggleMute={toggleMute}
          onCodex={() => setCodexOpen(true)}
        />
      ) : null}

      {screen === "title" ? (
        <TitleScreen
          save={save}
          dateKey={dateKeyRef.current}
          mode={mode}
          planeId={planeId}
          muted={save.muted}
          onMode={(next) => {
            setModeState(next);
            modeRef.current = next;
          }}
          onPlane={(next) => {
            setPlaneState(next);
            planeRef.current = next;
          }}
          onStart={() => startRun()}
          onCodex={() => setCodexOpen(true)}
          onHow={() => setHowOpen(true)}
          onToggleMute={toggleMute}
        />
      ) : null}

      {paused && screen === "playing" ? (
        <PauseOverlay onResume={resume} onRestart={() => startRun()} onMenu={toMenu} />
      ) : null}

      {screen === "result" && result ? (
        <ResultScreen
          result={result}
          best={currentBest}
          onAgain={() => startRun(result.mode, result.planeId)}
          onMenu={toMenu}
          onCodex={() => setCodexOpen(true)}
          onSwitchMode={(next) => startRun(next, result.planeId)}
        />
      ) : null}

      {codexOpen ? (
        <CodexModal
          unlocked={save.unlocked}
          onClose={() => setCodexOpen(false)}
        />
      ) : null}

      {howOpen ? <HowToPlay onClose={() => setHowOpen(false)} /> : null}

    </div>
  );
}
