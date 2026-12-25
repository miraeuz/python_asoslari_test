import { Check, RotateCcw, X } from "lucide-react";
import { RichText } from "@/components/code/RichText";
import { Button } from "@/components/ui/button";
import type { Question } from "@/data/schema";
import { answerToText, gradeQuestion, isAnswered, type Answer } from "@/lib/grading";
import { cn } from "@/lib/utils";
import { letterAt } from "./ChoiceOptions";

/** Sample mode: "Tekshirish" button and, once pressed, the verdict with the explanation. */
export function InstantFeedback({
  q,
  answer,
  order,
  checked,
  onCheck,
  onRetry,
}: {
  q: Question;
  answer: Answer | undefined;
  order: string[];
  checked: boolean;
  onCheck: () => void;
  onRetry: () => void;
}) {
  if (!checked) {
    return (
      <div className="mt-5">
        <Button onClick={onCheck} disabled={!isAnswered(answer)} size="lg" className="w-full sm:w-auto">
          <Check /> Tekshirish
        </Button>
        {!isAnswered(answer) && <p className="mt-2 text-xs text-muted-foreground">Avval javob bering.</p>}
      </div>
    );
  }
  const verdict = gradeQuestion(q, answer);
  const ok = verdict === "correct";
  const labelOf = (key: string) => letterAt(Math.max(0, order.indexOf(key)));
  const correct: Answer =
    q.type === "multiple_choice"
      ? { kind: "multi", values: q.correct as string[] }
      : q.type === "single_choice" || q.type === "true_false" || q.type === "find_line"
        ? { kind: "choice", value: String(q.correct) }
        : { kind: "text", value: String(q.correct) };
  return (
    <div
      role="status"
      className={cn("mt-5 rounded-2xl border p-4", ok ? "border-success/40 bg-success-soft/60" : "border-destructive/30 bg-destructive-soft/50")}
    >
      <p className={cn("flex items-center gap-2 text-base font-bold", ok ? "text-success" : "text-destructive")}>
        {ok ? <Check className="size-5" /> : <X className="size-5" />}
        {ok ? "Toʻgʻri!" : "Notoʻgʻri"}
      </p>
      {!ok && (
        <p className="mt-2 text-sm">
          Toʻgʻri javob: <span className="whitespace-pre-wrap font-mono font-semibold">{answerToText(q, correct, labelOf)}</span>
        </p>
      )}
      <RichText text={q.explanation} className="mt-2 text-[0.875rem] leading-relaxed text-foreground/90" />
      <Button variant="outline" size="sm" onClick={onRetry} className="mt-3">
        <RotateCcw /> Qayta urinish
      </Button>
    </div>
  );
}
