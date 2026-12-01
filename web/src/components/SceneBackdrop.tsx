import { lazy, Suspense, useEffect, useState } from "react";
import { decide3D, readEnv } from "../lib/capability";
import type { SceneConfig } from "../scenes/config";

const Backdrop3D = lazy(() => import("../scenes/Backdrop3D"));

/** Lädt die 3D-Szene nur bei Bedarf. Sonst bleibt der CSS-Hintergrund (themes.css). Bei reduzierter Bewegung steht die Szene still. */
export function SceneBackdrop({ scene }: { scene: SceneConfig | null }) {
  const [mode, setMode] = useState<"off" | "still" | "live">("off");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!scene) { setMode("off"); return; }
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const eval3D = () => {
      const d = decide3D(readEnv());
      setMode(!d.use3D ? "off" : d.animate ? "live" : "still");
    };
    eval3D();
    mq?.addEventListener?.("change", eval3D);
    return () => mq?.removeEventListener?.("change", eval3D);
  }, [scene]);

  if (!scene || mode === "off" || failed) return null;
  return (
    <ErrorCatcher onError={() => setFailed(true)}>
      <Suspense fallback={null}>
        <Backdrop3D config={scene} animate={mode === "live"} />
      </Suspense>
    </ErrorCatcher>
  );
}

import { Component, type ReactNode } from "react";
class ErrorCatcher extends Component<{ children: ReactNode; onError: () => void }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.bad ? null : this.props.children; }
}
