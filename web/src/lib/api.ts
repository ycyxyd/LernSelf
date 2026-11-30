import { currentLang, t } from "../i18n";
import { load, save } from "./storage";
import type { ThemeInfo } from "./theme";
import type {
  AttemptResult,
  Child,
  DiagListItem,
  DiagPayload,
  Family,
  Home,
  Meta,
  Membership,
  PathBrief,
  PathDetail,
  PlanCatalog,
  Question,
  Report,
  ReportKind,
  ReportReason,
  Reveal,
  Rewards,
  Subject,
  SubjectMap,
  TopicDetail,
  TutorEvent,
  Unit,
  VocabListItem,
  VocabOverview,
  VocabResult,
  VocabSession,
  VocabTask,
} from "./types";

const K_SERVER = "ls.server";
const K_FAMILY = "ls.family";
const K_PARENT = "ls.parent";
const K_CHILD = "ls.child";

/** Serveradresse. Im Web leer (gleiche Herkunft); in der App VITE_API_BASE oder die Adresse aus den Einstellungen. */
export function apiBase(): string {
  const custom = load(K_SERVER);
  if (custom) return custom.replace(/\/+$/, "");
  const built = (import.meta.env.VITE_API_BASE as string | undefined) || "";
  return built.replace(/\/+$/, "");
}

export function setApiBase(url: string | null): void {
  save(K_SERVER, url ? url.trim().replace(/\/+$/, "") : null);
}

export function customApiBase(): string {
  return load(K_SERVER) || "";
}

// ---------------------------------------------------------------- 会话

type Listener = () => void;
const listeners = new Set<Listener>();
export function onSessionChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emit() {
  listeners.forEach((fn) => fn());
}

export const session = {
  get family(): string | null {
    return load(K_FAMILY);
  },
  set family(v: string | null) {
    save(K_FAMILY, v);
    if (!v) {
      save(K_PARENT, null);
      save(K_CHILD, null);
    }
    emit();
  },
  get parent(): string | null {
    const raw = load(K_PARENT);
    if (!raw) return null;
    const [token, exp] = raw.split("|");
    if (!token || Number(exp) < Date.now()) return null;
    return token;
  },
  setParent(token: string | null, ttlSeconds = 900) {
    // 比服务器早 20 秒过期，避免用到刚好过期的令牌
    save(K_PARENT, token ? `${token}|${Date.now() + (ttlSeconds - 20) * 1000}` : null);
    emit();
  },
  get childId(): string | null {
    return load(K_CHILD);
  },
  set childId(v: string | null) {
    save(K_CHILD, v);
    emit();
  },
  logout() {
    save(K_PARENT, null);
    save(K_CHILD, null);
    save(K_FAMILY, null);
    emit();
  },
};

// ---------------------------------------------------------------- 请求

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, message: string, code = "") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Fehlermeldung des Servers: {detail: {code, message}}, ein String oder Pydantic-Validierungsfehler. */
function parseError(status: number, body: unknown): { message: string; code: string } {
  if (body && typeof body === "object" && "detail" in body) {
    const d = (body as { detail: unknown }).detail;
    if (typeof d === "string") return { message: d, code: "" };
    if (d && typeof d === "object" && !Array.isArray(d) && "message" in d) {
      const o = d as { message: string; code?: string };
      return { message: o.message, code: o.code ?? "" };
    }
    if (Array.isArray(d) && d.length) {
      const first = d[0] as { loc?: unknown[]; msg?: string };
      const field = first.loc?.[first.loc.length - 1];
      if (field === "password") return { message: t("err.password"), code: "validation" };
      if (field === "pin") return { message: t("err.pin"), code: "validation" };
      if (field === "nickname") return { message: t("err.nickname"), code: "validation" };
      if (field === "goal") return { message: t("err.goal"), code: "validation" };
      return { message: t("err.invalid"), code: "validation" };
    }
  }
  if (status === 0) return { message: t("err.network"), code: "network" };
  if (status >= 500) return { message: t("err.server"), code: "server" };
  return { message: t("err.request", { status }), code: "" };
}

type Auth = "none" | "family" | "parent";

async function request<T>(method: string, path: string, opts: { body?: unknown; auth?: Auth } = {}): Promise<T> {
  const auth = opts.auth ?? "family";
  const headers: Record<string, string> = { "X-Lang": currentLang() };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  const token = auth === "parent" ? session.parent : auth === "family" ? session.family : null;
  if (auth !== "none") {
    if (!token)
      throw auth === "parent"
        ? new ApiError(403, t("err.pinRequired"), "auth.pin_required")
        : new ApiError(401, t("err.loginRequired"), "auth.login_required");
    headers.Authorization = `Bearer ${token}`;
  }
  let res: Response;
  try {
    res = await fetch(apiBase() + path, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
  } catch {
    throw new ApiError(0, t("err.network"), "network");
  }
  let data: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!res.ok) {
    const { message, code } = parseError(res.status, data);
    // nur ein ungültiges Token beendet die Sitzung; eine falsche PIN ist auch 401, darf Eltern aber nicht abmelden
    const tokenGone = res.status === 401 && (code === "auth.login_required" || code === "auth.expired");
    if (tokenGone && auth === "family") session.logout();
    if ((tokenGone || code === "auth.pin_required") && auth === "parent") session.setParent(null);
    throw new ApiError(res.status, message, code);
  }
  return data as T;
}

const get = <T>(path: string, auth?: Auth) => request<T>("GET", path, { auth });
const post = <T>(path: string, body?: unknown, auth?: Auth) => request<T>("POST", path, { body: body ?? {}, auth });
const put = <T>(path: string, body: unknown, auth?: Auth) => request<T>("PUT", path, { body, auth });
const patch = <T>(path: string, body: unknown, auth?: Auth) => request<T>("PATCH", path, { body, auth });
const del = <T>(path: string, body?: unknown, auth?: Auth) => request<T>("DELETE", path, { body, auth });

const enc = encodeURIComponent;

export const api = {
  meta: () => get<Meta>("/api/meta", "none"),
  subjects: () => get<Subject[]>("/api/subjects", "none"),
  units: (subject: string, grade: number) =>
    get<{ subject: string; grade: number; gradeLabel: string; units: Unit[] }>(
      `/api/subjects/${enc(subject)}/grades/${grade}`,
      "none",
    ),
  search: (q: string, subject?: string) =>
    get<TopicDetail[]>(`/api/topics/search?q=${enc(q)}${subject ? `&subject=${enc(subject)}` : ""}`, "none"),

  register: (email: string, password: string, consent: boolean) =>
    post<{ token: string; hasPin: boolean }>("/api/auth/register", { email, password, consent }, "none"),
  login: (email: string, password: string) =>
    post<{ token: string; hasPin: boolean }>("/api/auth/login", { email, password }, "none"),

  forgotPassword: (email: string) => post<{ sent: boolean }>("/api/auth/password/forgot", { email }, "none"),
  resetPassword: (token: string, password: string) => post<{ ok: boolean }>("/api/auth/password/reset", { token, password }, "none"),
  verifyEmail: (token: string) => post<{ verified: boolean }>("/api/auth/verify", { token }, "none"),
  verifySend: () => post<{ sent: boolean; verified: boolean }>("/api/auth/verify/send", {}),
  googleConfig: () => get<{ enabled: boolean }>("/api/auth/google/config", "none"),
  googleStart: (consent: boolean) => get<{ url: string }>(`/api/auth/google/start?consent=${consent}`, "none"),

  family: () => get<Family>("/api/family"),
  membership: () => get<Membership>("/api/family/membership"),
  plans: () => get<PlanCatalog>("/api/billing/plans", "none"),
  redeemMembership: (code: string) => post<Membership>("/api/family/membership/redeem", { code }),
  portalMembership: () => post<{ url: string }>("/api/family/membership/portal", undefined, "parent"),
  checkoutMembership: () => post<{ url: string }>("/api/family/membership/checkout", undefined, "parent"),
  setPin: (pin: string) => {
    // 已有 PIN 时修改 PIN 要带家长令牌
    const auth: Auth = session.parent ? "parent" : "family";
    return post<{ token: string }>("/api/family/pin", { pin }, auth);
  },
  parentSession: (pin: string) => post<{ token: string; ttl: number }>("/api/family/parent-session", { pin }),
  familySettings: (s: { aiTutor?: boolean; childPaths?: boolean; lang?: string }) =>
    patch<Family["settings"]>("/api/family/settings", s, "parent"),
  flag: (cid: string, r: { kind: ReportKind; ref?: string; reason: ReportReason; excerpt?: string }) =>
    post<{ ok: boolean }>(`/api/children/${cid}/reports`, r),
  deleteFamily: (password: string) => del<{ deleted: boolean }>("/api/family", { password }, "parent"),
  addChild: (c: { nickname: string; avatar: number; grade: number; subjects?: string[]; lang?: string; state?: string; school?: string }) =>
    post<Child>("/api/family/children", c, "parent"),
  patchChild: (cid: string, c: Record<string, unknown>) => patch<Child>(`/api/family/children/${cid}`, c, "parent"),
  deleteChild: (cid: string) => del<{ deleted: boolean }>(`/api/family/children/${cid}`, undefined, "parent"),
  report: (cid: string) => get<Report>(`/api/family/children/${cid}/report`, "parent"),
  exportFamily: () => get<unknown>("/api/family/export", "parent"),

  home: (cid: string) => get<Home>(`/api/children/${cid}/home`),
  rewards: (cid: string) => get<Rewards>(`/api/children/${cid}/rewards`),
  setStyle: (cid: string, style: string) => put<ThemeInfo>(`/api/children/${cid}/style`, { style }),
  map: (cid: string, subject: string, grade: number) =>
    get<SubjectMap>(`/api/children/${cid}/map/${enc(subject)}/${grade}`),
  topic: (cid: string, tid: string) => get<TopicDetail>(`/api/children/${cid}/topics/${enc(tid)}`),
  nextQuestion: (cid: string, tid: string) =>
    post<{ question: Question }>(`/api/children/${cid}/practice/${enc(tid)}/next`),
  reveal: (cid: string, qid: string) => get<Reveal>(`/api/children/${cid}/questions/${enc(qid)}/reveal`),
  attempt: (
    cid: string,
    b: { questionId: string; answer?: string; skip?: boolean; selfCorrect?: boolean; context?: "practice" | "review" },
  ) => post<AttemptResult>(`/api/children/${cid}/attempts`, b),

  startDiagnosis: (cid: string, b: { subject?: string; grade?: number; unit?: string; topics?: string[]; path?: string }) =>
    post<DiagPayload>(`/api/children/${cid}/diagnoses`, b),
  paths: (cid: string) => get<PathBrief[]>(`/api/children/${cid}/paths`),
  path: (cid: string, pid: string) => get<PathDetail>(`/api/children/${cid}/paths/${enc(pid)}`),
  createPath: (cid: string, b: { subject: string; goal: string; grade?: number; basics?: boolean }, asParent = false) =>
    post<PathBrief>(`/api/children/${cid}/paths`, b, asParent ? "parent" : "family"),
  retryPath: (cid: string, pid: string) => post<PathBrief>(`/api/children/${cid}/paths/${enc(pid)}/retry`),
  deletePath: (cid: string, pid: string) => del<{ deleted: boolean }>(`/api/children/${cid}/paths/${enc(pid)}`),
  diagnoses: (cid: string) => get<DiagListItem[]>(`/api/children/${cid}/diagnoses`),
  diagnosis: (cid: string, did: string) => get<DiagPayload>(`/api/children/${cid}/diagnoses/${did}`),
  vocab: (cid: string) => get<VocabOverview>(`/api/children/${cid}/vocab`),
  vocabSession: (cid: string) => post<VocabSession>(`/api/children/${cid}/vocab/session`),
  vocabReview: (cid: string, b: { wordId: string; result: VocabResult; mode: VocabTask; kind: "new" | "review" }) =>
    post<{ state: VocabListItem["state"] }>(`/api/children/${cid}/vocab/review`, b),
  vocabWords: (cid: string, list: "wrong" | "learned" | "mastered") =>
    get<VocabListItem[]>(`/api/children/${cid}/vocab/words?list=${list}`),

  answerDiagnosis: (
    cid: string,
    did: string,
    b: { questionId: string; answer?: string; skip?: boolean; selfCorrect?: boolean },
  ) => post<DiagPayload>(`/api/children/${cid}/diagnoses/${did}/answer`, b),
};

// ---------------------------------------------------------------- AI 辅导（流式）

export interface TutorAsk {
  mode: "explain" | "hint" | "chat";
  topicId: string;
  questionId?: string;
  answer?: string;
  tries?: number;
  message?: string;
  history?: { role: string; content: string }[];
}

export async function streamTutor(
  cid: string,
  body: TutorAsk,
  onEvent: (ev: TutorEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const token = session.family;
  if (!token) throw new ApiError(401, t("err.loginRequired"), "auth.login_required");
  let res: Response;
  try {
    res = await fetch(`${apiBase()}/api/children/${cid}/tutor`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, "X-Lang": currentLang() },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") return;
    throw new ApiError(0, t("err.network"), "network");
  }
  if (!res.ok || !res.body) {
    let data: unknown = null;
    try {
      data = await res.json();
    } catch {
      /* 忽略 */
    }
    const { message, code } = parseError(res.status, data);
    throw new ApiError(res.status, message, code);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buf.indexOf("\n\n")) >= 0) {
      const chunk = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      for (const line of chunk.split("\n")) {
        if (!line.startsWith("data:")) continue;
        try {
          onEvent(JSON.parse(line.slice(5).trim()) as TutorEvent);
        } catch {
          /* 忽略坏行 */
        }
      }
    }
  }
}
