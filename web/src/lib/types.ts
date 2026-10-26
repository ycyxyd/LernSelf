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
  grades: Grade[];
  helpline: string;
  consentVersion: string;
  operator: { name: string; address: string; email: string };
  tutorLogDays: number;
}

export interface Subject {
  id: string;
  name: string;
  topicCount: number;
  grades: Grade[];
}

export interface ChildBrief {
  id: string;
  nickname: string;
  avatar: number;
  grade: number;
}

export interface ChildSettings {
  subjects?: string[];
  dailyGoal?: number;
  dailyMinutes?: number;
}

export interface Child extends ChildBrief {
  familyId: string;
  settings: ChildSettings;
}

export interface Family {
  children: ChildBrief[];
  hasPin: boolean;
  email: string;
  settings: { aiTutor: boolean };
}

export interface PlanItem {
  topic: string;
  name: string;
  subject: string;
  kind: "review" | "fix" | "new";
  why: string;
  stars: number;
  gradeLabel: string;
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
}

export interface MapTopic {
  id: string;
  name: string;
  stars: number;
  p: number | null;
  testable: boolean;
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
}

export interface Question {
  id: string;
  topic: string;
  level: number;
  type: "choice" | "numeric" | "short" | "self";
  prompt: string;
  choices?: Choice[];
  figure?: string;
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
  subjects: Record<string, { name: string; practiced: number; mastered: number; learning: number; weak: number }>;
  weak: { id: string; name: string; p: number; attempts: number; gradeLabel: string }[];
  week: { day: string; total: number; correct: number }[];
  weekTotal: number;
  weekCorrect: number;
  streak: number;
  minutesToday: number;
  diagnoses: DiagListItem[];
  tutor: { flagged: TutorLogItem[]; recent: TutorLogItem[]; today: number; limit: number };
}

export interface TutorEvent {
  type: "delta" | "blocked" | "notice" | "done";
  text?: string;
  flag?: string;
  backend?: string;
}
