import DOMPurify from "dompurify";
import { useMemo } from "react";
import { t } from "../i18n";

/** Abbildungen sind SVG-Strings aus den Inhaltspaketen. Skripte, Ereignisse und externe Links werden entfernt. */
export function Figure({ svg, label }: { svg: string; label?: string }) {
  const clean = useMemo(
    () =>
      DOMPurify.sanitize(svg, {
        USE_PROFILES: { svg: true, svgFilters: true },
        FORBID_TAGS: ["foreignObject", "image", "use", "a", "script", "style"],
        FORBID_ATTR: ["href", "xlink:href"],
      }),
    [svg],
  );
  if (!clean) return null;
  return <div className="figure" role="img" aria-label={label || t("q.figure")} dangerouslySetInnerHTML={{ __html: clean }} />;
}
