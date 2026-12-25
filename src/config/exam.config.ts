/**
 * ─────────────────────────────────────────────────────────────
 *  Exam configuration — the single place to change the exams.
 * ─────────────────────────────────────────────────────────────
 *  • `exams` lists every test the platform offers (imtihon + namuna).
 *  • Each exam has its own parts, timers and pass mark.
 *  • `kind: "questions"` draws from the question bank,
 *    `kind: "problems"` draws from practical_problems.
 *  • Question pools use the numbering from `topics_distribution`
 *    ("2.4 Oʻzgaruvchilar" → "2.4"); problem pools use `units`
 *    (the `unit` field of each problem: 1 = 3.1–3.5, 2 = 3.6–3.10).
 */

export type PartKind = "questions" | "problems";

export interface PartConfig {
  id: string;
  title: string;
  subtitle: string;
  kind: PartKind;
  /** How many items to draw. Clamped to the pool size. */
  count: number;
  /** 0 = no time limit (sample mode). */
  durationMinutes: number;
  pool: "all" | { topicNumbers?: string[]; topics?: string[]; units?: number[] };
  /** Points per correct item. */
  points: number;
}

export interface ExamDef {
  id: string;
  /** "topic" — mavzu testi, "final" — yakuniy imtihon. */
  kind: "topic" | "final";
  badge: string;
  title: string;
  subtitle: string;
  /** Short list of covered topics shown on the exam card. */
  topics: string[];
  parts: PartConfig[];
  passPercent: number;
  /** Which question bank to draw from. */
  bank: "exam" | "sample";
  /** "exam" — real test (needs a Telegram code, results are sent). "sample" — open practice. */
  mode: "exam" | "sample";
  /** Time left in a finished part is added to the next part (cumulative). */
  carryOver: boolean;
  /** Show whether an answer is right (and why) straight after checking. */
  instantFeedback: boolean;
  /** May a student come back to a part they already submitted? */
  allowReturn: boolean;
}

const PART1 = ["2.1", "2.2", "2.3", "2.4", "2.5", "2.6", "2.7", "2.8"];
const PART2 = ["2.9", "2.10", "2.11", "2.12", "2.13", "2.14", "2.15", "2.16"];

export const exams: ExamDef[] = [
  {
    id: "exam",
    kind: "final",
    mode: "exam",
    bank: "exam",
    carryOver: true,
    instantFeedback: false,
    allowReturn: false,
    badge: "Imtihon",
    title: "2-boʻlim: Python asoslari",
    subtitle: "3 qism, har biri 60 daqiqa. Oldingi qismdan qolgan vaqt keyingi qismga qoʻshiladi.",
    topics: ["2.1 – 2.8: sintaksis, oʻzgaruvchilar, turlar (50 savol)", "2.9 – 2.16: sonlar, mantiqiy qiymatlar, satrlar (50 savol)", "20 ta hayotiy masala"],
    passPercent: 60,
    parts: [
      { id: "p1", title: "1-qism", subtitle: "Sintaksis, oʻzgaruvchilar va maʼlumot turlari", kind: "questions", count: 50, durationMinutes: 60, pool: { topicNumbers: PART1 }, points: 1 },
      { id: "p2", title: "2-qism", subtitle: "Sonlar, mantiqiy qiymatlar va satrlar", kind: "questions", count: 50, durationMinutes: 60, pool: { topicNumbers: PART2 }, points: 1 },
      { id: "p3", title: "3-qism", subtitle: "Hayotiy amaliy masalalar", kind: "problems", count: 20, durationMinutes: 60, pool: "all", points: 2 },
    ],
  },
  {
    id: "sample",
    kind: "topic",
    mode: "sample",
    bank: "sample",
    carryOver: false,
    instantFeedback: true,
    allowReturn: true,
    badge: "Namuna (mashq)",
    title: "2-boʻlim: Python asoslari — mashq",
    subtitle: "Ochiq, vaqtsiz, cheksiz urinish. Har javobdan soʻng toʻgʻri-notoʻgʻri va izoh darhol koʻrinadi.",
    topics: ["20 + 20 savol", "6 ta masala", "Kod kerak emas"],
    passPercent: 60,
    parts: [
      { id: "s1", title: "1-qism", subtitle: "2.1 – 2.8", kind: "questions", count: 20, durationMinutes: 0, pool: { topicNumbers: PART1 }, points: 1 },
      { id: "s2", title: "2-qism", subtitle: "2.9 – 2.16", kind: "questions", count: 20, durationMinutes: 0, pool: { topicNumbers: PART2 }, points: 1 },
      { id: "s3", title: "3-qism", subtitle: "Amaliy masalalar", kind: "problems", count: 6, durationMinutes: 0, pool: "all", points: 2 },
    ],
  },
];

export const getExam = (id: string | undefined) => exams.find((e) => e.id === id) ?? exams[0];

/** The exam currently being taken. Set by the store when an attempt starts or resumes. */
let active: ExamDef = exams[0];
export const setActiveExam = (id: string) => {
  active = getExam(id);
};

export const examConfig = {
  brand: {
    academy: "Python Academy",
    application: "2-boʻlim",
    title: "Python asoslari",
    tagline: "Bilimingizni real kod, real natija va hayotiy masalalar orqali sinang.",
  },
  get parts(): PartConfig[] {
    return active.parts;
  },
  get passPercent(): number {
    return active.passPercent;
  },
  get activeExam(): ExamDef {
    return active;
  },
  shuffleQuestions: true,
  shuffleOptions: true,
  stratifyByTopic: true,
  get allowReturnToSubmittedParts(): boolean {
    return active.allowReturn;
  },
  autosaveIntervalMs: 3000,
  collectStudentInfo: true,
  revealAnswersInResults: true,
  python: { enabled: true, indexURL: "bundled" as "bundled" | string, timeoutMs: 8000 },
  storage: { attemptKey: "pa-asos:attempt:v2", prefsKey: "pa-exam:prefs" },
};

export type ExamConfig = typeof examConfig;
