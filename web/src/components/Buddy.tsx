import type { Mood } from "../lib/rewardText";

type Kind = "animal" | "teacher" | "orb";

/** Begleitfigur je Stufe. Reines SVG, Bewegung per CSS (wird bei "Bewegung reduzieren" abgeschaltet). */
export function Buddy({ kind, mood = "idle", size = 96, label }: { kind: Kind; mood?: Mood; size?: number; label?: string }) {
  const mouth = mood === "cheer" ? "M40 62 Q50 74 60 62" : mood === "comfort" ? "M42 68 Q50 62 58 68" : "M43 65 Q50 70 57 65";
  return (
    <svg className={`buddy buddy-${kind} mood-${mood}`} width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={label ?? kind}>
      {kind === "animal" && (
        <g>
          <ellipse cx="34" cy="20" rx="8" ry="20" fill="#ffd9e2" stroke="#f4a6bb" strokeWidth="2" className="ear" />
          <ellipse cx="66" cy="20" rx="8" ry="20" fill="#ffd9e2" stroke="#f4a6bb" strokeWidth="2" className="ear" />
          <circle cx="50" cy="56" r="30" fill="#fff6ee" stroke="#f4c9a0" strokeWidth="2.5" />
          <circle cx="36" cy="64" r="5" fill="#ffb3c6" opacity=".7" />
          <circle cx="64" cy="64" r="5" fill="#ffb3c6" opacity=".7" />
        </g>
      )}
      {kind === "teacher" && (
        <g>
          <path d="M22 52 Q22 18 50 18 Q78 18 78 52 L78 66 Q78 82 50 82 Q22 82 22 66Z" fill="#7a4b2a" />
          <circle cx="50" cy="56" r="25" fill="#ffe0c7" stroke="#e8b48f" strokeWidth="2" />
          <path d="M30 44 Q50 22 70 44 Q60 34 50 34 Q40 34 30 44Z" fill="#7a4b2a" />
          <g fill="none" stroke="#3b3b3b" strokeWidth="2"><circle cx="40" cy="52" r="7" /><circle cx="60" cy="52" r="7" /><path d="M47 52h6" /></g>
        </g>
      )}
      {kind === "orb" && (
        <g>
          <circle cx="50" cy="52" r="34" fill="url(#orbg)" />
          <defs><radialGradient id="orbg" cx="35%" cy="30%"><stop offset="0" stopColor="#bffcf0" /><stop offset="0.6" stopColor="#34f5c5" /><stop offset="1" stopColor="#4a35c8" /></radialGradient></defs>
          <ellipse cx="50" cy="52" rx="40" ry="10" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="1.5" className="ring" />
        </g>
      )}
      {kind !== "teacher" && <>
        <circle cx="41" cy="52" r="3.4" fill="#2b2b2b" className="eye" />
        <circle cx="59" cy="52" r="3.4" fill="#2b2b2b" className="eye" />
      </>}
      {kind === "teacher" && <>
        <circle cx="40" cy="52" r="2.6" fill="#2b2b2b" className="eye" />
        <circle cx="60" cy="52" r="2.6" fill="#2b2b2b" className="eye" />
      </>}
      <path d={mouth} fill="none" stroke="#2b2b2b" strokeWidth="2.4" strokeLinecap="round" />
      {mood === "cheer" && <g fill="#ffd34d" className="sparkle"><path d="M12 22l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" /><path d="M86 14l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" /></g>}
    </svg>
  );
}
