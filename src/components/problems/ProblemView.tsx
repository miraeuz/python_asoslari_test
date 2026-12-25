import { forwardRef, useEffect, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, CircleAlert, Copy, Loader2, Play, RotateCcw, TerminalSquare, Timer as TimerIcon, X } from "lucide-react";
import { CodeEditor } from "@/components/code/CodeEditor";
import { RichText } from "@/components/code/RichText";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { DifficultyDots } from "@/components/exam/Difficulty";
import { examConfig } from "@/config/exam.config";
import { judge, type JudgeResult } from "@/lib/judge";
import type { Problem } from "@/data/schema";
import { normalizeOutput } from "@/lib/grading";
import { pythonEngine, runPython, type RunResult } from "@/lib/python";
import { STARTER_CODE } from "@/lib/results";
import { cn } from "@/lib/utils";

/** Emphasise "Kirish:" / "Chiqish:" section labels inside statements. */
const emphasiseSections = (s: string) =>
  s.replace(/^((?:\d+-qator|Kirish|Chiqish)[^:\n]{0,90}:)/gm, "**$1**");

function ExampleBlock({ title, value }: { title: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="overflow-hidden rounded-xl border border-code-border bg-code-bg">
      <div className="flex items-center justify-between border-b border-code-border px-3.5 py-2">
        <span className="text-[0.7188rem] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{title}</span>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setCopied(true);
              setTimeout(() => setCopied(false), 1400);
            } catch {
              /* ignore */
            }
          }}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.7188rem] text-muted-foreground hover:bg-secondary hover:text-foreground"
          aria-label={`${title}ni nusxalash`}
        >
          {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
        </button>
      </div>
      <pre className="overflow-x-auto whitespace-pre px-3.5 py-3 font-mono text-[0.8438rem] leading-[1.7] text-foreground scrollbar-thin">{value}</pre>
    </div>
  );
}

function useEngineState() {
  return useSyncExternalStore(pythonEngine.subscribe, () => pythonEngine.state);
}

export const ProblemView = forwardRef<
  HTMLHeadingElement,
  {
    p: Problem;
    number: number;
    total: number;
    code: string | undefined;
    run: RunResult | undefined;
    onCode: (c: string) => void;
    onRun: (r: RunResult) => void;
    /** Sample mode: let the student check the solution against all tests. */
    instant?: boolean;
  }
>(function ProblemView({ p, number, total, code, run, onCode, onRun, instant }, headingRef) {
  const [judged, setJudged] = useState<JudgeResult | null>(null);
  const [judging, setJudging] = useState(false);
  const checkAll = async () => {
    if (judging) return;
    setJudging(true);
    const r = await judge(value, p.tests);
    setJudged(r);
    setJudging(false);
  };
  const value = code ?? STARTER_CODE;
  const [stdin, setStdin] = useState(p.inputExample);
  const [running, setRunning] = useState(false);
  const engine = useEngineState();

  useEffect(() => setStdin(p.inputExample), [p.id, p.inputExample]);
  useEffect(() => setJudged(null), [p.id, code]);

  const usingExample = stdin === p.inputExample;
  const matches = run?.status === "ok" && usingExample && normalizeOutput(run.stdout) === normalizeOutput(p.outputExample);

  const execute = async () => {
    if (running) return;
    setRunning(true);
    const r = await runPython(value, stdin);
    onRun(r);
    setRunning(false);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        execute();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <article className="mx-auto grid w-full max-w-[100rem] gap-6 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] xl:gap-10" aria-labelledby={`p${p.id}-title`}>
      {/* ── Statement ── */}
      <section className="min-w-0 xl:sticky xl:top-24 xl:max-h-[calc(100dvh-12rem)] xl:overflow-y-auto xl:pr-2 scrollbar-thin">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="font-mono text-[0.8125rem] font-semibold tabular-nums text-primary">
            {String(number).padStart(2, "0")}
            <span className="text-muted-foreground/60"> / {total}</span>
          </span>
          <span className="h-4 w-px bg-border" />
          <Badge tone="accent">Amaliy masala</Badge>
          <DifficultyDots level={p.difficulty} className="ml-auto" />
        </div>
        <h1 id={`p${p.id}-title`} ref={headingRef} tabIndex={-1} className="text-2xl font-semibold tracking-[-0.015em] outline-none sm:text-[1.7rem]">
          {p.title}
        </h1>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {p.topics.map((t) => (
            <Badge key={t} tone="outline" className="font-medium">
              {t}
            </Badge>
          ))}
        </div>
        <RichText text={emphasiseSections(p.description)} className="mt-5 text-[0.9688rem] leading-[1.75] text-foreground/90" />
        <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
          <ExampleBlock title="Namuna kirish" value={p.inputExample} />
          <ExampleBlock title="Namuna chiqish" value={p.outputExample} />
        </div>
      </section>

      {/* ── Workspace ── */}
      <section className="min-w-0 space-y-4" aria-label="Yechim">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Yechimingizni yozing</h2>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="hidden sm:inline">
              <Kbd>Tab</Kbd> chekinish · <Kbd>Ctrl</Kbd>+<Kbd>Enter</Kbd> ishga tushirish
            </span>
            <Button variant="ghost" size="sm" onClick={() => onCode(STARTER_CODE)} aria-label="Kodni tozalash">
              <RotateCcw /> Tozalash
            </Button>
          </div>
        </div>

        <CodeEditor value={value} onChange={onCode} minLines={18} label={`${p.title} — yechim kodi`} />

        <div className="grid gap-3 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div className="overflow-hidden rounded-xl border bg-card">
            <div className="flex items-center justify-between border-b px-3.5 py-2">
              <label htmlFor={`stdin-${p.id}`} className="text-[0.7188rem] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Kirish (stdin)
              </label>
              {!usingExample && (
                <button onClick={() => setStdin(p.inputExample)} className="text-[0.7188rem] font-medium text-primary hover:underline">
                  Namunani tiklash
                </button>
              )}
            </div>
            <textarea
              id={`stdin-${p.id}`}
              value={stdin}
              onChange={(e) => setStdin(e.target.value)}
              spellCheck={false}
              wrap="off"
              rows={4}
              className="block w-full resize-y bg-transparent px-3.5 py-3 font-mono text-[0.8438rem] leading-[1.7] outline-none"
            />
          </div>

          <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-code-border bg-code-bg">
            <div className="flex items-center justify-between gap-2 border-b border-code-border px-3.5 py-2">
              <span className="flex items-center gap-2 text-[0.7188rem] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                <TerminalSquare className="size-3.5 text-accent" /> Natija
              </span>
              <AnimatePresence mode="wait">
                {run && !running && (
                  <motion.span key={run.at} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
                    {run.status === "timeout" ? (
                      <Badge tone="warning">
                        <TimerIcon /> Vaqt tugadi
                      </Badge>
                    ) : run.status === "unavailable" ? (
                      <Badge tone="outline">
                        <CircleAlert /> Python mavjud emas
                      </Badge>
                    ) : run.status === "error" ? (
                      <Badge tone="destructive">
                        <X /> Xato
                      </Badge>
                    ) : usingExample ? (
                      matches ? (
                        <Badge tone="success">
                          <Check /> Namunaga mos
                        </Badge>
                      ) : (
                        <Badge tone="destructive">
                          <X /> Namunaga mos emas
                        </Badge>
                      )
                    ) : (
                      <Badge tone="neutral">Bajarildi · {run.ms} ms</Badge>
                    )}
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
            <div className="min-h-[7.5rem] flex-1 overflow-auto px-3.5 py-3 font-mono text-[0.8438rem] leading-[1.7] scrollbar-thin" aria-live="polite">
              {running ? (
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                  {engine === "ready" ? "Bajarilmoqda…" : "Python muhiti yuklanmoqda (faqat birinchi marta)…"}
                </span>
              ) : run ? (
                <>
                  {run.stdout && <pre className="whitespace-pre text-foreground">{run.stdout}</pre>}
                  {run.stderr && <pre className="mt-1 whitespace-pre-wrap text-destructive">{run.stderr}</pre>}
                  {!run.stdout && !run.stderr && <span className="text-muted-foreground">(hech narsa chiqmadi)</span>}
                </>
              ) : (
                <span className="text-muted-foreground">Kodni namuna kirish bilan sinab koʻring — natija shu yerda chiqadi.</span>
              )}
            </div>
          </div>
        </div>


        {instant && judged && (
          <div className={cn("rounded-xl border p-4", judged.summary.unavailable ? "border-border" : judged.summary.passed === judged.summary.total ? "border-success/40 bg-success-soft/50" : "border-destructive/30 bg-destructive-soft/40")} role="status">
            {judged.summary.unavailable ? (
              <p className="text-sm font-semibold">Python muhitini yuklab boʻlmadi — internetni tekshiring.</p>
            ) : (
              <>
                <p className="text-sm font-bold">
                  {judged.summary.passed === judged.summary.total ? "✓ Barcha testlar oʻtdi — masala yechildi!" : `Testlar: ${judged.summary.passed} / ${judged.summary.total} oʻtdi`}
                </p>
                <ul className="mt-3 space-y-2 text-[0.8125rem]">
                  {judged.details.map((d) => (
                    <li key={d.index} className="rounded-lg border bg-card/70 p-2.5">
                      <div className="flex items-center gap-2 font-semibold">
                        {d.ok ? <Check className="size-4 text-success" /> : <X className="size-4 text-destructive" />}
                        {d.hidden ? `Yashirin test ${d.index + 1}` : `Test ${d.index + 1}`}
                        <span className="font-normal text-muted-foreground">{d.ok ? "oʻtdi" : "oʻtmadi"}</span>
                      </div>
                      {!d.hidden && !d.ok && (
                        <div className="mt-2 grid gap-2 font-mono text-[0.75rem] sm:grid-cols-3">
                          <div><div className="mb-0.5 font-sans font-semibold text-muted-foreground">Kirish</div><pre className="whitespace-pre-wrap">{d.input}</pre></div>
                          <div><div className="mb-0.5 font-sans font-semibold text-muted-foreground">Kutilgan</div><pre className="whitespace-pre-wrap">{d.expected}</pre></div>
                          <div><div className="mb-0.5 font-sans font-semibold text-muted-foreground">Sizniki</div><pre className="whitespace-pre-wrap">{d.stderr ? d.stderr.split("\n").slice(-2).join("\n") : d.got || "(boʻsh)"}</pre></div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-md text-xs leading-relaxed text-muted-foreground">
            {instant
              ? "“Tekshirish” yechimingizni barcha testlar bilan sinaydi (yashirinlari ham). Cheksiz urinish mumkin."
              : "Yakuniy topshirishda yechimingiz barcha testlar (yashirinlari ham) bilan avtomatik tekshiriladi. Ishga tushirish ixtiyoriy."}
          </p>
          <div className="flex flex-wrap gap-2">
          {instant && (
            <Button onClick={checkAll} disabled={judging || running || !examConfig.python.enabled} className="min-w-[10rem]">
              {judging ? <Loader2 className="animate-spin" /> : <Check />}
              {judging ? "Tekshirilmoqda" : "Tekshirish"}
            </Button>
          )}
          <Button onClick={execute} disabled={running || !examConfig.python.enabled} variant="accent" className={cn("min-w-[11rem]")}>
            {running ? <Loader2 className="animate-spin" /> : <Play className="fill-current" />}
            {running ? "Bajarilmoqda" : "Ishga tushirish"}
          </Button>
          </div>
        </div>
      </section>
    </article>
  );
});
