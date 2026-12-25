import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Home, Printer, RotateCcw } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { ThemeMenu } from "@/components/exam/ThemeMenu";
import { PartBreakdown, TopicBars } from "@/components/results/Breakdown";
import { ReviewList } from "@/components/results/ReviewList";
import { ScoreHero } from "@/components/results/ScoreHero";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { examConfig, getExam } from "@/config/exam.config";
import { problemById } from "@/data/bank";
import { judge } from "@/lib/judge";
import { buildPayload, buildSummaryText } from "@/lib/report";
import { deliverResult, outboxState, type DeliveryStatus } from "@/lib/telegram";
import { telegramConfigured } from "@/config/telegram";
import { computeResults, hasSolution } from "@/lib/results";
import { itemKey, useExam, type Attempt } from "@/store/examStore";
import { useOpenAttempt } from "@/store/examStore";
import { Backdrop } from "./WelcomeScreen";

/** After the final submit, runs every written solution against ALL tests (hidden included). */
function useFinalChecks() {
  const attempt = useOpenAttempt();
  const setRun = useExam((s) => s.setRun);
  const setTests = useExam((s) => s.setTests);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      for (const [pi, part] of attempt.parts.entries()) {
        if (examConfig.parts[pi].kind !== "problems") continue;
        for (const id of part.itemIds) {
          const key = itemKey(part.id, id);
          const st = useExam.getState().attempt;
          const code = st?.code[key];
          if (!hasSolution(code) || st?.finalTests[key]) continue;
          const res = await judge(code!, problemById.get(id)!.tests);
          if (res.first) setRun(key, res.first, true);
          setTests(key, res.summary);
          if (res.summary.unavailable) {
            // engine can't load — mark the remaining solutions as unchecked without retrying each one
            for (const rest of part.itemIds) {
              const k = itemKey(part.id, rest);
              const cur = useExam.getState().attempt!;
              if (hasSolution(cur.code[k]) && !cur.finalTests[k]) setTests(k, res.summary);
            }
            return;
          }
        }
      }
    })();
  }, [attempt.parts, setRun, setTests]);
}

/** Exam mode: send the summary + result.json to Telegram once all solutions are judged (idempotent, retryable). */
function useDelivery(attempt: Attempt, results: ReturnType<typeof computeResults>) {
  const exam = getExam(attempt.examId);
  const enabled = exam.mode === "exam";
  const [status, setStatus] = useState<DeliveryStatus>(() => {
    if (!enabled) return "idle";
    if (!telegramConfigured()) return "unconfigured";
    const o = outboxState(attempt.id);
    return o.messageSent && o.fileSent ? "sent" : "idle";
  });
  const running = useRef(false);
  const send = async () => {
    if (running.current) return;
    running.current = true;
    setStatus("sending");
    const who = attempt.student ? `${attempt.student.lastName}_${attempt.student.firstName}` : "natija";
    const s = await deliverResult(attempt.id, buildSummaryText(attempt, results), JSON.stringify(buildPayload(attempt, results), null, 2), `natija_${who}_${attempt.id}.json`);
    running.current = false;
    setStatus(s);
  };
  useEffect(() => {
    if (enabled && status === "idle" && !results.checking) void send();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, status, results.checking]);
  return { enabled, status, retry: send };
}

export function ResultsScreen() {
  const attempt = useOpenAttempt();
  const reset = useExam((s) => s.reset);
  const backToMenu = useExam((s) => s.backToMenu);
  const exam = getExam(attempt.examId);
  const [confirmReset, setConfirmReset] = useState(false);
  useFinalChecks();
  const results = useMemo(() => computeResults(attempt), [attempt]);
  const delivery = useDelivery(attempt, results);

  const exportJson = () => {
    const payload = buildPayload(attempt, results);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    const who = attempt.student ? `${attempt.student.lastName}_${attempt.student.firstName}` : "natija";
    a.href = URL.createObjectURL(blob);
    a.download = `asoslari_${exam.id}_${who}_${attempt.id}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="relative min-h-dvh">
      <Backdrop />
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-5 sm:px-8 print:hidden">
        <Logo />
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={backToMenu}>
            <Home /> <span className="hidden sm:inline">Bosh sahifa</span>
          </Button>
          <Button variant="ghost" size="sm" onClick={exportJson}>
            <Download /> <span className="hidden sm:inline">JSON</span>
          </Button>
          <Button variant="ghost" size="sm" onClick={() => window.print()}>
            <Printer /> <span className="hidden sm:inline">Chop etish</span>
          </Button>
          <ThemeMenu />
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-5 pb-20 sm:px-8">
        <p className="-mb-4 text-sm font-semibold text-muted-foreground">
          {exam.badge} · {exam.title}
        </p>
        {delivery.enabled && (
          <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card/70 px-4 py-3 text-sm print:hidden">
            <span className="font-medium">
              {delivery.status === "sent" && "✅ Natija Telegramga yuborildi."}
              {delivery.status === "sending" && "Natija Telegramga yuborilmoqda…"}
              {delivery.status === "idle" && (results.checking ? "Yechimlar tekshirilmoqda — soʻng natija yuboriladi…" : "Yuborishga tayyor…")}
              {delivery.status === "failed" && "⚠️ Natija yuborilmadi (internet yoki bot muammosi). Qayta urinib koʻring yoki JSON faylini nazoratchiga bering."}
              {delivery.status === "unconfigured" && "⚠️ Telegram sozlanmagan — JSON faylini yuklab, nazoratchiga bering."}
            </span>
            {(delivery.status === "failed" || delivery.status === "unconfigured") && (
              <Button size="sm" variant="outline" onClick={delivery.retry} disabled={delivery.status === "unconfigured"}>
                Qayta yuborish
              </Button>
            )}
          </div>
        )}
        <ScoreHero attempt={attempt} results={results} />
        <PartBreakdown results={results} />
        {results.topics.length > 0 && <TopicBars results={results} />}
        <ReviewList results={results} attempt={attempt} />

        <div className="flex flex-col items-center gap-3 pt-6 text-center print:hidden">
          <div className="flex flex-wrap justify-center gap-2">
            <Button size="lg" onClick={backToMenu}>
              <Home /> Boshqa testni tanlash
            </Button>
            <Button variant="outline" size="lg" onClick={() => setConfirmReset(true)}>
              <RotateCcw /> Qayta topshirish
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Natija shu qurilmada saqlanadi. Qayta topshirilsa, u oʻchiriladi.</p>
        </div>
      </main>

      <Dialog open={confirmReset} onOpenChange={setConfirmReset}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Natijani oʻchirib, yangidan boshlaysizmi?</DialogTitle>
            <DialogDescription>Kerak boʻlsa, avval JSON faylini yuklab oling.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmReset(false)}>
              Bekor qilish
            </Button>
            <Button variant="destructive" onClick={reset}>
              Ha, yangidan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
