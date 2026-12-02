import { useEffect, useState } from "react";

/** Bildrate oben rechts, nur mit ?fps=1 (Messung auf echten Geräten für M7.1). */
export function FpsProbe() {
  const on = typeof location !== "undefined" && new URLSearchParams(location.search).get("fps") === "1";
  const [fps, setFps] = useState(0);
  useEffect(() => {
    if (!on) return;
    let n = 0, t0 = performance.now(), raf = 0;
    const tick = (t: number) => {
      n++;
      if (t - t0 >= 1000) { setFps(Math.round((n * 1000) / (t - t0))); n = 0; t0 = t; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [on]);
  if (!on) return null;
  return (
    <div data-testid="fps" style={{ position: "fixed", right: 8, top: 8, zIndex: 9999, font: "600 13px ui-monospace, monospace", padding: "4px 8px", borderRadius: 8, background: "rgba(0,0,0,.6)", color: fps >= 50 ? "#7CFC9A" : fps >= 30 ? "#FFD166" : "#FF6B6B" }}>
      {fps} fps · {document.documentElement.getAttribute("data-glisse-refraction") ?? "?"}
    </div>
  );
}
