export interface Grade {
  grade: number;
  label: string;
}

export interface License {
  spdx: string;
  url: string | null;
  commercial: boolean;
  attribution: string;
  source: string | null;
}

export interface Option {
  id: string;
  name: string;
}

export interface PackInfo {
  id: string;
  name: string;
  version: string;
  license: License;
  subjects: { id: string; name: string }[];
  review_status: string;
}

export interface Meta {
  commercialMode: boolean;
  packs: PackInfo[];
  blockedPacks: { id: string; name: string; license: string; reason: string }[];
  tutorBackend: string;
  aiPaths: boolean;
  pathsBackend: string | null;
  /** Name des KI-Dienstes für Datenschutz und Elternbereich, leer wenn keine KI */
  aiProvider: string;
  langs: { id: string; name: string }[];
  defaultLang: string;
  lang: string;
  school: "de" | "cn" | string;
  grades: Grade[];
  states: Option[];
  schoolTypes: Option[];
  pathSubjects: Option[];
  helpline: string;
  consentVersion: string;
  operator: { name: string; address: string; email: string };
  tutorLogDays: number;
  vocabPacks: { id: string; name: string; version: string; license: License & { commit?: string | null }; review_status: string }[];
  vocabBlocked: { id: string; name: string; license: string }[];
}

export interface Subject {
  id: string;
  name: string;
  topicCount: number;
  grades: Grade[];
}

import type { ThemeInfo } from "./theme";

export interface ChildBrief {
  id: string;
  nickname: string;
  avatar: number;
  grade: number;
  lang?: string;
  state?: string;
  school?: string;
  theme?: ThemeInfo;
}

export interface ChildSettings {
  subjects?: string[];
  dailyGoal?: number;
  dailyMinutes?: number;
  vocabBook?: string;
  vocabDaily?: number;
  lang?: string;
  state?: string;
  school?: string;
}

export interface Child extends ChildBrief {
  familyId: string;
  settings: ChildSettings;
}

export interface Family {
  emailVerified?: boolean;
  children: ChildBrief[];
  hasPin: boolean;
  email: string;
  settings: { aiTutor: boolean; childPaths: boolean; lang: string };
}

export interface Membership {
  plan: "free" | "premium";
  active: boolean;
  activeUntil: number;
  promoUntil: number;
  paidUntil: number;
  promoCode: boolean;
  stripeStatus: string;
  storeStatus?: string;
  canManage?: boolean;
  stripeConfigured: boolean;
  priceLabel: string | null;
}

export interface PlanCatalog {
  plans: { id: "free" | "premium"; priceLabel: string | null; stripeConfigured?: boolean }[];
}

export interface PlanItem {
  topic: string;
  name: string;
  subject: string;
  kind: "review" | "fix" | "new";
  why: string;
  stars: number;
  gradeLabel: string;
  path?: string | null;
}

export type PathStatus = "queued" | "generating" | "ready" | "failed";

export interface PathBrief {
  id: string;
  title: string;
  goal: string;
  subject: string;
  subjectName: string;
  grade: number;
  gradeLabel: string;
  lang: string;
  status: PathStatus;
  stage: string;
  done: number;
  total: number;
  error: string;
  errorCode: string;
  createdAt: number;
  createdBy: "child" | "parent";
  topicCount: number;
  mastered: number;
}

export interface PathDetail extends PathBrief {
  description: string;
  units: { unit: string; term: string; topics: MapTopic[] }[];
  diagnosed: boolean;
}

export interface Home {
  child: ChildBrief;
  gradeLabel: string;
  plan: PlanItem[];
  streak: number;
  mastered: number;
  todayCount: number;
  todayCorrect: number;
  dailyGoal: number;
  minutesToday: number;
  dailyMinutes: number;
  stars: number;
  subjects: (Subject & { gradeTopics: number; gradeMastered: number })[];
  diagnosed: string[];
  vocab: { book: string; newDone: number; newLeft: number; dueLeft: number; reviewedToday: number; learned: number } | null;
  paths: PathBrief[];
  canCreatePaths: boolean;
}

export interface MapTopic {
  id: string;
  name: string;
  stars: number;
  p: number | null;
  testable: boolean;
  grade?: number;
  gradeLabel?: string;
}

export interface SubjectMap {
  subject: string;
  grade: number;
  gradeLabel: string;
  units: { unit: string; term: string; topics: MapTopic[] }[];
}

export interface TopicLink {
  id: string;
  name: string;
  strength: "hard" | "soft";
  gradeLabel?: string;
  stars?: number;
}

export interface TopicState {
  topic: string;
  p: number | null;
  stars: number;
  attempts: number;
  correct?: number;
  due?: boolean;
  nextReview?: number | null;
}

export interface TopicDetail {
  id: string;
  subject: string;
  subjectName?: string;
  path?: string | null;
  pathTitle?: string;
  name: string;
  grade: number;
  gradeLabel: string;
  term: string;
  unit: string;
  domain: string;
  kind: string;
  summary: string;
  goals: string[];
  prerequisites: TopicLink[];
  next: TopicLink[];
  questionCount: number;
  pack: string;
  state?: TopicState;
}

export interface Choice {
  key: string;
  text: string;
  figure?: string;
}

export interface Question {
  id: string;
  topic: string;
  level: number;
  type: "choice" | "numeric" | "short" | "self";
  prompt: string;
  choices?: Choice[];
  figure?: string;
  hideChoiceText?: boolean;
  percent?: boolean;
}

export interface Reveal {
  answer: string;
  explanation: string;
  answerText: string;
}

export interface AttemptResult {
  correct: boolean | null;
  reason: string;
  reveal: Reveal;
  state: TopicState;
  starsBefore: number;
  starsAfter: number;
  message: string;
  suggest?: { id: string; name: string; text: string };
  reward?: RewardSummary;
}

export type DiagStatus = "mastered" | "shaky" | "weak" | "unknown";

export interface DiagTopic {
  id: string;
  name: string;
  grade: number;
  gradeLabel: string;
  unit: string;
  status: DiagStatus;
  isRoot: boolean;
  isTarget: boolean;
}

export interface DiagSummary {
  id: string;
  mode: string;
  done: boolean;
  asked: number;
  budget: number;
  correct: number;
  targets: DiagTopic[];
  roots: DiagTopic[];
  path: DiagTopic[];
  counts: Record<DiagStatus, number>;
  tested?: Record<string, DiagStatus>;
}

export interface DiagPayload {
  id: string;
  done: boolean;
  stale?: boolean;
  correct?: boolean;
  reveal?: Reveal;
  progress?: { asked: number; budget: number };
  item?: {
    question: Question;
    attempt: number;
    topic: { id: string; name: string; gradeLabel: string };
  };
  summary?: DiagSummary;
  path?: string;
}

export interface DiagListItem {
  id: string;
  subject: string;
  title: string;
  done: boolean;
  createdAt: number;
  asked: number;
  roots: DiagTopic[];
  counts: Record<DiagStatus, number>;
}

export interface Unit {
  unit: string;
  term: string;
  order: number;
  topics: { id: string; name: string }[];
}

export interface TutorLogItem {
  topic_id: string | null;
  role: "child" | "tutor";
  content: string;
  flagged: number;
  created_at: number;
}

export interface Report {
  child: ChildBrief;
  gradeLabel: string;
  settings: ChildSettings;
  schoolText: string;
  subjects: Record<string, { name: string; practiced: number; mastered: number; learning: number; weak: number }>;
  weak: { id: string; name: string; p: number; attempts: number; gradeLabel: string; path: string | null }[];
  paths: PathBrief[];
  week: { day: string; total: number; correct: number }[];
  weekTotal: number;
  weekCorrect: number;
  streak: number;
  minutesToday: number;
  diagnoses: DiagListItem[];
  tutor: { flagged: TutorLogItem[]; recent: TutorLogItem[]; today: number; limit: number };
  vocab: {
    book: VocabBook;
    books: VocabBook[];
    dailyNew: number;
    totals: VocabTotals;
    weekReviews: number;
    weekNew: number;
    weekCorrect: number;
    recentWrong: string[];
  } | null;
}

export interface VocabBook {
  id: string;
  name: string;
  level: string;
  description: string;
  count: number;
  pack: string;
  voice?: string;
}

export interface VocabWord {
  id: string;
  word: string;
  phonetic: string;
  senses: { pos: string; text: string }[];
  forms: { label: string; value: string }[];
  gloss: string;
}

export interface VocabTotals {
  learned: number;
  mastered: number;
  wrong: number;
  inBook: number;
}

export type VocabTask = "card" | "choice" | "spell";
export type VocabResult = "again" | "hard" | "good";

export interface VocabItem {
  word: VocabWord;
  kind: "new" | "review";
  step: number;
  tasks: VocabTask[];
  choices?: string[];
}

export interface VocabSession {
  book: VocabBook;
  items: VocabItem[];
  newCount: number;
  reviewCount: number;
}

export interface VocabOverview {
  available: boolean;
  book: VocabBook | null;
  books: VocabBook[];
  dailyNew: number;
  today: { newDone: number; newLeft: number; dueLeft: number; reviewedToday: number };
  totals: VocabTotals;
  recentWrong: (VocabWord & { wrong: number })[];
  minutesToday: number;
  dailyMinutes: number;
}

export interface VocabListItem extends VocabWord {
  state: { step: number; due: number; reps: number; lapses: number; mastered: boolean; lastAt: number };
}

export interface TutorEvent {
  type: "delta" | "blocked" | "notice" | "done";
  text?: string;
  flag?: string;
  backend?: string;
}

export type ReportKind = "tutor" | "question" | "path";
export type ReportReason = "wrong" | "inappropriate" | "unclear" | "other";

export interface RewardSummary {
  xp: number;
  gained: number;
  level: number;
  levelProgress: { level: number; xp: number; floor: number; ceil: number; into: number; span: number };
  levelUp: boolean;
  flowers: number;
  flowerEarned: boolean;
  newMedals: string[];
}

export interface MedalInfo {
  id: string;
  tier: "bronze" | "silver" | "gold" | "sticker";
  earned: boolean;
  earnedAt: number | null;
  progress: { have: number; need: number };
}

export interface Rewards extends Omit<RewardSummary, "gained" | "levelUp" | "flowerEarned" | "newMedals"> {
  medals: MedalInfo[];
  streak: number;
  stage: number;
}
