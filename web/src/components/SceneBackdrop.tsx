import { lazy, Suspense, useEffect, useState } from "react";
import { decide3D, readEnv } from "../lib/capability";
import type { ThemeInfo } from "../lib/theme";
import { sceneConfig } from "../scenes/config";

const Backdrop3D = lazy(() => import("../scenes/Backdrop3D"));

/** Lädt die 3D-Szene nur bei Bedarf. Sonst bleibt der CSS-Hintergrund des Stils (themes.css). */
export function SceneBackdrop({ theme }: { theme: Pick<ThemeInfo, "stage" | "style"> | null | undefined }) {
  const [ok, setOk] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!theme) { setOk(false); return; }
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const eval3D = () => setOk(decide3D(readEnv()).use3D);
    eval3D();
    mq?.addEventListener?.("change", eval3D);
    return () => mq?.removeEventListener?.("change", eval3D);
  }, [theme?.stage, theme?.style]);

  if (!theme || !ok || failed) return null;
  return (
    <ErrorCatcher onError={() => setFailed(true)}>
      <Suspense fallback={null}>
        <Backdrop3D config={sceneConfig(theme.stage, theme.style)} />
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
