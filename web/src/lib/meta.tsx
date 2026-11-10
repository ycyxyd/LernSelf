import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useLang } from "../i18n";
import { api } from "./api";
import type { Meta } from "./types";

const MetaCtx = createContext<{ meta: Meta | null; error: unknown; reload: () => void }>({
  meta: null,
  error: null,
  reload: () => {},
});

export function MetaProvider({ children }: { children: ReactNode }) {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [tick, setTick] = useState(0);
  const lang = useLang();
  useEffect(() => {
    setError(null);
    api
      .meta()
      .then(setMeta)
      .catch(setError);
  }, [tick, lang]);
  return <MetaCtx.Provider value={{ meta, error, reload: () => setTick((t) => t + 1) }}>{children}</MetaCtx.Provider>;
}

export const useMeta = () => useContext(MetaCtx);

export function gradeLabel(meta: Meta | null, g: number): string {
  return meta?.grades.find((x) => x.grade === g)?.label ?? String(g);
}
