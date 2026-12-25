import { useRef } from "react";
import { create } from "zustand";
import { examConfig, exams, getExam, setActiveExam } from "@/config/exam.config";
import { bankFor, questionById } from "@/data/bank";
import type { Answer } from "@/lib/grading";
import type { RunResult } from "@/lib/python";
import { newSeed } from "@/lib/random";
import { drawPart, optionOrder } from "@/lib/selection";

export interface TestSummary {
  passed: number;
  total: number;
  /** Per-test outcome, in test order. */
  results: boolean[];
  unavailable?: boolean;
}

export type Phase = "welcome" | "exam" | "transition" | "review" | "results";
export type PartStatus = "pending" | "active" | "paused" | "submitted" | "expired";

export interface PartRuntime {
  id: string;
  itemIds: number[];
  /** Display order of option keys per question id. */
  optionOrders: Record<number, string[]>;
  remainingMs: number;
  /** Total time given to this part (base + time carried over from earlier parts). */
  allottedMs: number;
  /** Part of allottedMs that was carried over from earlier parts. */
  carriedMs: number;
  /** No time limit (sample mode). */
  untimed?: boolean;
  /** Wall-clock time the clock last started; null while paused. */
  activeSince: number | null;
  status: PartStatus;
  cursor: number;
  startedAt?: number;
  submittedAt?: number;
}

export interface Student {
  firstName: string;
  lastName: string;
  nickname?: string;
}

export interface Attempt {
  id: string;
  /** Which exam from `exams` this attempt belongs to. */
  examId: string;
  seed: number;
  createdAt: number;
  student: Student | null;
  phase: Phase;
  parts: PartRuntime[];
  activePart: number;
  /** Set when the transition screen is showing: the part just finished. */
  transitionFrom?: number;
  answers: Record<string, Answer>;
  visited: Record<string, 1>;
  marked: Record<string, 1>;
  code: Record<string, string>;
  /** Runs the student triggered while solving. */
  runs: Record<string, RunResult>;
  /** Runs made at final submit to check solutions against the example (first test). */
  finalRuns: Record<string, RunResult>;
  /** Result of running ALL tests of a problem at final submit. */
  finalTests: Record<string, TestSummary>;
  /** Sample mode: items the student has pressed "Tekshirish" on. */
  checked: Record<string, 1>;
  finishedAt?: number;
}

interface Snapshot {
  v: 1;
  attempt: Attempt;
}

interface ExamState {
  attempt: Attempt | null;
  /** Saved attempts (unfinished or finished) per exam id, not currently open. */
  saved: Record<string, Attempt>;
  rev: number;
  savedRev: number;
  lastSavedAt: number | null;
  /** +1 = forward, -1 = backward. Drives slide direction. */
  direction: 1 | -1;
  /** Set when an unfinished attempt was reopened automatically after a reload. */
  restoredAt: number | null;

  start(examId: string, student: Student | null): void;
  resume(examId: string): void;
  discardSaved(examId: string): void;
  /** Delete the open attempt and return to the exam menu. */
  reset(): void;
  /** Save the open attempt and return to the exam menu (results are kept). */
  backToMenu(): void;

  goTo(index: number): void;
  next(): void;
  prev(): void;
  setAnswer(key: string, answer: Answer | null): void;
  toggleMark(key: string): void;
  setCode(key: string, code: string): void;
  setRun(key: string, run: RunResult, final?: boolean): void;
  setTests(key: string, summary: TestSummary): void;
  markChecked(key: string): void;

  submitPart(): void;
  expireActivePart(): void;
  beginPart(index: number): void;
  openPart(index: number, cursor?: number): void;
  goReview(): void;
  finishExam(): void;

  persistNow(): void;
}

export const itemKey = (partId: string, itemId: number) => `${partId}:${itemId}`;

export function remainingOf(part: PartRuntime, now = Date.now()) {
  if (part.untimed) return Infinity;
  if (part.activeSince == null) return part.remainingMs;
  return Math.max(0, part.remainingMs - (now - part.activeSince));
}

export const partConfig = (index: number) => examConfig.parts[index];

function pause(part: PartRuntime, now: number): PartRuntime {
  return { ...part, remainingMs: remainingOf(part, now), activeSince: null };
}

const keyFor = (examId: string) => `${examConfig.storage.attemptKey}:${examId}`;

function loadSaved(examId: string): Attempt | null {
  try {
    const raw = localStorage.getItem(keyFor(examId));
    if (!raw) return null;
    const snap = JSON.parse(raw) as Snapshot;
    if (snap?.v !== 1 || !snap.attempt?.parts || snap.attempt.examId !== examId) return null;
    // Config changed shape since this attempt → discard rather than crash.
    const parts = getExam(examId).parts;
    if (snap.attempt.parts.length !== parts.length || snap.attempt.parts.some((p, i) => p.id !== parts[i].id)) return null;
    const at = snap.attempt;
    at.finalTests ??= {};
    at.checked ??= {};
    return at;
  } catch {
    return null;
  }
}

function loadAllSaved(): Record<string, Attempt> {
  const out: Record<string, Attempt> = {};
  for (const e of exams) {
    const a = loadSaved(e.id);
    if (a) out[e.id] = a;
  }
  return out;
}

function writeSnapshot(attempt: Attempt) {
  try {
    localStorage.setItem(keyFor(attempt.examId), JSON.stringify({ v: 1, attempt } satisfies Snapshot));
    return true;
  } catch {
    return false;
  }
}

function removeSnapshot(examId: string) {
  try {
    localStorage.removeItem(keyFor(examId));
  } catch {
    /* storage unavailable */
  }
}

/** On reload, reopen the most recent unfinished attempt straight away (no detour via the menu). */
function initialState() {
  const saved = loadAllSaved();
  const live = Object.values(saved)
    .filter((a) => a.phase !== "results")
    .sort((x, y) => y.createdAt - x.createdAt)[0];
  if (!live) return { attempt: null as Attempt | null, saved, restoredAt: null as number | null };
  setActiveExam(live.examId);
  delete saved[live.examId];
  return { attempt: live, saved, restoredAt: Date.now() };
}

export const useExam = create<ExamState>()((set, get) => {
  const init = initialState();
  /** Apply an attempt mutation and bump the revision (autosave watches it). */
  const mutate = (fn: (a: Attempt) => Attempt | void) => {
    const a = get().attempt;
    if (!a) return;
    const copy: Attempt = { ...a };
    const out = fn(copy) ?? copy;
    set((s) => ({ attempt: out, rev: s.rev + 1 }));
  };

  const markVisited = (a: Attempt) => {
    const part = a.parts[a.activePart];
    const id = part.itemIds[part.cursor];
    if (id != null) a.visited = { ...a.visited, [itemKey(part.id, id)]: 1 };
  };

  /** Pause the active part, store a status, and route to the next screen. */
  const closeActivePart = (status: "submitted" | "expired") => {
    // Only an active part of a running exam can be closed (blocks double submits).
    const cur = get().attempt;
    if (!cur || cur.phase !== "exam" || cur.parts[cur.activePart]?.status !== "active") return;
    mutate((a) => {
      const now = Date.now();
      const idx = a.activePart;
      a.parts = a.parts.map((p, i) =>
        i === idx ? { ...pause(p, now), status, submittedAt: now, remainingMs: status === "expired" ? 0 : remainingOf(p, now) } : p,
      );
      const nextPending = a.parts.findIndex((p) => p.status === "pending");
      // Carry-over: the unused time of the part just closed is added to the next part.
      if (nextPending !== -1 && getExam(a.examId).carryOver && status === "submitted" && !a.parts[idx].untimed) {
        const left = a.parts[idx].remainingMs;
        a.parts = a.parts.map((p, i) =>
          i === nextPending ? { ...p, remainingMs: p.remainingMs + left, allottedMs: p.allottedMs + left, carriedMs: p.carriedMs + left } : p,
        );
      }
      if (nextPending !== -1) {
        a.phase = "transition";
        a.transitionFrom = idx;
      } else {
        a.phase = "review";
        a.transitionFrom = undefined;
      }
    });
    get().persistNow();
  };

  return {
    attempt: init.attempt,
    saved: init.saved,
    rev: 0,
    savedRev: 0,
    lastSavedAt: init.attempt ? Date.now() : null,
    direction: 1,
    restoredAt: init.restoredAt,

    start(examId, student) {
      setActiveExam(examId);
      const seed = newSeed();
      const now = Date.now();
      const bank = bankFor(getExam(examId).bank);
      const parts: PartRuntime[] = getExam(examId).parts.map((cfg, i) => {
        const itemIds = drawPart(cfg, bank, seed + i * 7919);
        const optionOrders: Record<number, string[]> = {};
        if (cfg.kind === "questions") {
          for (const id of itemIds) {
            const q = questionById.get(id)!;
            if (q.options.length) optionOrders[id] = optionOrder(q.options.map((o) => o.key), seed ^ (id * 2654435761));
          }
        }
        return {
          id: cfg.id,
          itemIds,
          optionOrders,
          remainingMs: cfg.durationMinutes * 60_000,
          allottedMs: cfg.durationMinutes * 60_000,
          carriedMs: 0,
          untimed: cfg.durationMinutes === 0 ? true : undefined,
          activeSince: i === 0 ? now : null,
          status: i === 0 ? "active" : "pending",
          cursor: 0,
          startedAt: i === 0 ? now : undefined,
        };
      });
      const attempt: Attempt = {
        id: `${now.toString(36)}-${seed.toString(36)}`,
        examId,
        seed,
        createdAt: now,
        student,
        phase: "exam",
        parts,
        activePart: 0,
        answers: {},
        visited: { [itemKey(parts[0].id, parts[0].itemIds[0])]: 1 },
        marked: {},
        code: {},
        runs: {},
        finalRuns: {},
        finalTests: {},
        checked: {},
      };
      writeSnapshot(attempt);
      const saved = { ...get().saved };
      delete saved[examId];
      set({ attempt, saved, rev: 1, savedRev: 1, lastSavedAt: now, direction: 1 });
    },

    resume(examId) {
      const target = get().saved[examId];
      if (!target) return;
      setActiveExam(examId);
      const saved = { ...get().saved };
      delete saved[examId];
      set({ attempt: target, saved, rev: 1, savedRev: 1, lastSavedAt: Date.now() });
    },

    discardSaved(examId) {
      removeSnapshot(examId);
      const saved = { ...get().saved };
      delete saved[examId];
      set({ saved });
    },

    reset() {
      const a = get().attempt;
      if (a) removeSnapshot(a.examId);
      set({ attempt: null, saved: loadAllSaved(), rev: 0, savedRev: 0, lastSavedAt: null });
    },

    backToMenu() {
      const a = get().attempt;
      if (a) writeSnapshot(a);
      set({ attempt: null, saved: loadAllSaved(), rev: 0, savedRev: 0, lastSavedAt: null });
    },

    goTo(index) {
      const a = get().attempt;
      if (!a || a.phase !== "exam") return;
      const part = a.parts[a.activePart];
      const clamped = Math.max(0, Math.min(part.itemIds.length - 1, index));
      if (clamped === part.cursor) return;
      set({ direction: clamped > part.cursor ? 1 : -1 });
      mutate((m) => {
        m.parts = m.parts.map((p, i) => (i === m.activePart ? { ...p, cursor: clamped } : p));
        markVisited(m);
      });
    },
    next() {
      const a = get().attempt;
      if (a) get().goTo(a.parts[a.activePart].cursor + 1);
    },
    prev() {
      const a = get().attempt;
      if (a) get().goTo(a.parts[a.activePart].cursor - 1);
    },

    setAnswer(key, answer) {
      if (get().attempt?.phase !== "exam") return;
      mutate((a) => {
        const answers = { ...a.answers };
        if (answer) answers[key] = answer;
        else delete answers[key];
        a.answers = answers;
        if (a.checked[key]) {
          const checked = { ...a.checked };
          delete checked[key];
          a.checked = checked;
        }
      });
    },
    toggleMark(key) {
      if (get().attempt?.phase !== "exam") return;
      mutate((a) => {
        const marked = { ...a.marked };
        if (marked[key]) delete marked[key];
        else marked[key] = 1;
        a.marked = marked;
      });
    },
    setCode(key, code) {
      if (get().attempt?.phase !== "exam") return;
      mutate((a) => {
        a.code = { ...a.code, [key]: code };
      });
    },
    setTests(key, summary) {
      mutate((a) => {
        a.finalTests = { ...a.finalTests, [key]: summary };
      });
    },
    markChecked(key) {
      mutate((a) => {
        a.checked = { ...a.checked, [key]: 1 };
      });
    },
    setRun(key, run, final) {
      mutate((a) => {
        if (final) a.finalRuns = { ...a.finalRuns, [key]: run };
        else a.runs = { ...a.runs, [key]: run };
      });
    },

    submitPart: () => closeActivePart("submitted"),
    expireActivePart: () => closeActivePart("expired"),

    beginPart(index) {
      // Only from the transition screen, and only the next waiting part.
      // (Prevents a double click from skipping a part.)
      const cur = get().attempt;
      if (!cur || cur.phase !== "transition") return;
      if (index !== cur.parts.findIndex((p) => p.status === "pending")) return;
      mutate((a) => {
        const now = Date.now();
        a.parts = a.parts.map((p, i) => (i === index ? { ...p, status: "active", activeSince: now, startedAt: p.startedAt ?? now } : p));
        a.activePart = index;
        a.phase = "exam";
        a.transitionFrom = undefined;
        markVisited(a);
      });
      set({ direction: 1 });
      get().persistNow();
    },

    openPart(index, cursor) {
      const a = get().attempt;
      if (!a || a.phase !== "review") return;
      const target = a.parts[index];
      const reopenable =
        target.status === "paused" ||
        (target.status === "submitted" && examConfig.allowReturnToSubmittedParts && remainingOf(target) > 0);
      if (!reopenable && target.status !== "active") return;
      mutate((m) => {
        const now = Date.now();
        m.parts = m.parts.map((p, i) => {
          if (i === index) return { ...p, status: "active", activeSince: now, cursor: cursor ?? p.cursor };
          if (p.status === "active") return { ...pause(p, now), status: "paused" };
          return p;
        });
        m.activePart = index;
        m.phase = "exam";
        markVisited(m);
      });
    },

    goReview() {
      if (get().attempt?.phase !== "exam") return;
      mutate((a) => {
        const now = Date.now();
        a.parts = a.parts.map((p) => (p.status === "active" ? { ...pause(p, now), status: "paused" } : p));
        a.phase = "review";
      });
    },

    finishExam() {
      if (get().attempt?.phase !== "review") return;
      mutate((a) => {
        const now = Date.now();
        a.parts = a.parts.map((p) =>
          p.status === "active" || p.status === "paused" || p.status === "pending"
            ? { ...pause(p, now), status: "submitted", submittedAt: p.submittedAt ?? now }
            : p,
        );
        a.finishedAt = now;
        a.phase = "results";
      });
      get().persistNow();
    },

    persistNow() {
      const { attempt, rev } = get();
      if (attempt && writeSnapshot(attempt)) set({ savedRev: rev, lastSavedAt: Date.now() });
    },
  };
});

/** Convenience selectors */
export const useAttempt = () => useExam((s) => s.attempt);

/**
 * The open attempt for screens that require one. While a screen animates
 * out after the attempt was closed (back to menu / reset), it keeps the last
 * attempt it rendered instead of crashing on `null`.
 */
export function useOpenAttempt(): Attempt {
  const a = useExam((s) => s.attempt);
  const last = useRef(a);
  if (a) last.current = a;
  return last.current!;
}
