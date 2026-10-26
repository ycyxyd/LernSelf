// localStorage 在隐私模式、被禁用或预览环境里可能不可用：所有读写都包一层，失败时退回内存
const memory = new Map<string, string>();

export function load(key: string): string | null {
  try {
    const v = window.localStorage.getItem(key);
    if (v !== null) return v;
  } catch {
    /* 忽略 */
  }
  return memory.get(key) ?? null;
}

export function save(key: string, value: string | null): void {
  if (value === null) memory.delete(key);
  else memory.set(key, value);
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* 忽略 */
  }
}

export function loadJSON<T>(key: string, fallback: T): T {
  const raw = load(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveJSON(key: string, value: unknown): void {
  save(key, value === null || value === undefined ? null : JSON.stringify(value));
}
