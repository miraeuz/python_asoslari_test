import { examConfig, getExam } from "@/config/exam.config";
import type { Attempt } from "@/store/examStore";
import type { ExamResults } from "./results";

export function buildPayload(attempt: Attempt, results: ExamResults) {
  const exam = getExam(attempt.examId);
  return {
    exam: `${examConfig.brand.academy} – ${exam.badge}: ${exam.title}`,
    examId: exam.id,
    student: attempt.student,
    attemptId: attempt.id,
    startedAt: new Date(attempt.createdAt).toISOString(),
    finishedAt: attempt.finishedAt ? new Date(attempt.finishedAt).toISOString() : null,
    score: { points: results.points, maxPoints: results.maxPoints, percent: results.percent, passed: results.passed },
    parts: results.parts.map((p, pi) => ({
      title: p.title,
      correct: p.correct,
      wrong: p.wrong,
      unanswered: p.unanswered,
      points: p.points,
      maxPoints: p.maxPoints,
      timeSpentMinutes: Math.round(p.timeSpentMs / 60000),
      carriedOverMinutes: Math.round((attempt.parts[pi].carriedMs ?? 0) / 60000),
      items: p.items.map((i) => ({
        n: i.index + 1,
        id: i.question?.id ?? i.problem?.id,
        verdict: i.verdict,
        answer: i.question ? attempt.answers[i.key] ?? null : undefined,
        code: i.problem ? attempt.code[i.key] ?? null : undefined,
        tests: i.tests ? `${i.tests.passed}/${i.tests.total}` : undefined,
      })),
    })),
    topics: results.topics,
  };
}

export function buildSummaryText(attempt: Attempt, results: ExamResults) {
  const s = attempt.student;
  const who = s ? `${s.lastName} ${s.firstName}${s.nickname ? ` (${s.nickname})` : ""}` : "Nomaʼlum";
  const lines = [
    `📝 ${examConfig.brand.application}: ${getExam(attempt.examId).title}`,
    `👤 ${who}`,
    `🎯 ${results.points}/${results.maxPoints} ball — ${results.percent}% ${results.passed ? "✅ oʻtdi" : "❌ oʻtmadi"}`,
    ...results.parts.map((p, i) => `• ${p.title}: ${p.correct}/${p.total} (${p.points}/${p.maxPoints}), ${Math.round(p.timeSpentMs / 60000)} daq` + ((attempt.parts[i].carriedMs ?? 0) > 0 ? `, +${Math.round(attempt.parts[i].carriedMs / 60000)} daq oldingi qismdan` : "")),
    `🆔 ${attempt.id}`,
  ];
  return lines.join("\n");
}
