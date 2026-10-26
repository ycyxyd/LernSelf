import DOMPurify from "dompurify";
import { useMemo } from "react";

/** 题目配图是内容包里的 SVG 字符串。内容包可能来自第三方，所以先过滤掉脚本、事件和外部链接。 */
export function Figure({ svg }: { svg: string }) {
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
  return <div className="figure" role="img" aria-label="题目配图" dangerouslySetInnerHTML={{ __html: clean }} />;
}
