import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  Bookmark,
  CheckCircle2,
  Clock3,
  Code2,
  Crown,
  History,
  Keyboard,
  ListChecks,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  TimerReset,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { CodeBlock } from "@/components/code/CodeBlock";
import { ThemeMenu } from "@/components/exam/ThemeMenu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { MagneticButton } from "@/components/ui/magnetic-button";
import { examConfig, exams, type ExamDef } from "@/config/exam.config";
import { examBank } from "@/data/bank";
import { telegramConfigured } from "@/config/telegram";
import { sendCode, verifyCode } from "@/lib/telegram";
import { formatClock, formatDate, formatDuration } from "@/lib/format";
import { computeResults } from "@/lib/results";
import { cn } from "@/lib/utils";
import { remainingOf, useExam, type Attempt } from "@/store/examStore";

const ease = [0.22, 1, 0.36, 1] as const;

export function Backdrop() {
  const reduce = useReducedMotion();
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className={`absolute -left-[12%] -top-[22%] h-[62vmax] w-[62vmax] rounded-full bg-primary/[0.16] blur-[6.875rem] dark:bg-primary/[0.2] ${reduce ? "" : "animate-float-slow"}`} />
      <div
        className={`absolute -bottom-[28%] -right-[10%] h-[56vmax] w-[56vmax] rounded-full bg-accent/[0.14] blur-[7.5rem] dark:bg-accent/[0.14] ${reduce ? "" : "animate-float-slow"}`}
        style={{ animationDelay: "-9s" }}
      />
      <div
        className="absolute inset-0 opacity-[0.5] dark:opacity-[0.35]"
        style={{
          backgroundImage:
            "linear-gradient(hsl(var(--border)/0.55) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--border)/0.55) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage: "radial-gradient(ellipse 70% 55% at 50% 30%, black, transparent 75%)",
          WebkitMaskImage: "radial-gradient(ellipse 70% 55% at 50% 30%, black, transparent 75%)",
        }}
      />
      <div className="noise absolute inset-0 opacity-[0.035] mix-blend-overlay" />
    </div>
  );
}

const heroCode = `for n in range(1, 4):
    if n % 2 == 0:
        print(n, "juft")
    else:
        print(n, "toq")`;

const totalMinutes = (e: ExamDef) => e.parts.reduce((s, p) => s + p.durationMinutes, 0);
const timeLabel = (e: ExamDef) => (totalMinutes(e) > 0 ? formatDuration(totalMinutes(e) * 60_000) : "vaqt chegarasiz");

function ExamCard({
  exam,
  selected,
  saved,
  onSelect,
  index,
}: {
  exam: ExamDef;
  selected: boolean;
  saved: Attempt | undefined;
  onSelect: () => void;
  index: number;
}) {
  const { resume, discardSaved } = useExam.getState();
  const reduce = useReducedMotion();
  const finished = saved?.phase === "results";
  const active = saved?.parts.find((p) => p.status === "active");
  const result = finished ? computeResults(saved!) : null;
  const isFinal = exam.kind === "final";

  return (
    <motion.div
      initial={{ opacity: 0, y: reduce ? 0 : 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease, delay: 0.12 + index * 0.07 }}
      className="relative"
    >
      <div
        role="radio"
        aria-checked={selected}
        tabIndex={0}
        onClick={onSelect}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelect();
          }
        }}
        className={cn(
          "group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl border bg-card p-5 text-left shadow-soft outline-none transition-[border-color,box-shadow,transform] duration-200 focus-visible:ring-4 focus-visible:ring-primary/25",
          selected ? "border-primary/70 shadow-glow" : "hover:border-foreground/20 hover:shadow-lift",
        )}
      >
        {isFinal && <div aria-hidden className="absolute -right-12 -top-12 size-40 rounded-full bg-gradient-to-br from-primary/25 to-accent/20 blur-2xl" />}
        <div className="relative flex items-start justify-between gap-3">
          <Badge tone={isFinal ? "primary" : "accent"}>
            {isFinal ? <Crown /> : <BookOpenCheck />}
            {exam.badge}
          </Badge>
          <span
            aria-hidden
            className={cn(
              "grid size-6 shrink-0 place-items-center rounded-full border-2 transition-colors",
              selected ? "border-primary bg-primary text-primary-foreground" : "border-border",
            )}
          >
            {selected && <CheckCircle2 className="size-4" strokeWidth={3} />}
          </span>
        </div>

        <h3 className="relative mt-4 text-lg font-bold tracking-tight">{exam.title}</h3>
        <p className="relative mt-1 text-[0.8438rem] leading-snug text-muted-foreground">{exam.subtitle}</p>

        <ul className="relative mt-4 flex flex-wrap gap-1.5">
          {exam.topics.map((t) => (
            <li key={t} className="rounded-full border bg-secondary/50 px-2.5 py-0.5 text-[0.7188rem] font-medium text-secondary-foreground">
              {t}
            </li>
          ))}
        </ul>

        <div className="relative mt-auto pt-5">
          <div className="grid gap-1.5 text-[0.8125rem]">
            {exam.parts.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-muted-foreground">
                  {p.kind === "problems" ? <Code2 className="size-3.5 text-accent" /> : <ListChecks className="size-3.5 text-primary" />}
                  {p.title}: <span className="font-semibold tabular-nums text-foreground">{p.count}</span> {p.kind === "problems" ? "masala" : "savol"}
                </span>
                <span className="tabular-nums text-muted-foreground">{p.durationMinutes ? `${p.durationMinutes} daq` : "vaqtsiz"}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between border-t pt-3 text-[0.7812rem] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Clock3 className="size-3.5" /> {timeLabel(exam)}
            </span>
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="size-3.5" /> Oʻtish — {exam.passPercent}%
            </span>
          </div>

          {saved && (
            <div
              className={cn(
                "mt-4 rounded-xl border p-3",
                finished ? "border-success/30 bg-success-soft/60" : "border-warning/30 bg-warning-soft/60",
              )}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2 text-[0.8125rem] font-semibold">
                {finished ? <Award className="size-4 text-success" /> : <History className="size-4 text-warning" />}
                {finished ? (
                  <span>
                    Natija: <span className="tabular-nums">{result!.percent}%</span>
                    <span className="font-normal text-muted-foreground"> · {formatDate(saved.finishedAt ?? saved.createdAt)}</span>
                  </span>
                ) : (
                  <span>
                    Tugallanmagan{active && <span className="font-normal text-muted-foreground"> · qolgan {formatClock(remainingOf(active))}</span>}
                  </span>
                )}
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <Button size="sm" onClick={() => resume(exam.id)}>
                  {finished ? "Natijani koʻrish" : "Davom etish"} <ArrowRight />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => discardSaved(exam.id)}>
                  <RotateCcw /> {finished ? "Qayta topshirish" : "Bekor qilish"}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}

export function WelcomeScreen() {
  const saved = useExam((s) => s.saved);
  const start = useExam((s) => s.start);
  const [selectedId, setSelectedId] = useState(() => exams.find((e) => !saved[e.id])?.id ?? exams[0].id);
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [nick, setNick] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [code, setCode] = useState("");
  const [gateMsg, setGateMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(Date.now());
  useEffect(() => {
    if (cooldownUntil <= Date.now()) return;
    const t = window.setInterval(() => setTick(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [cooldownUntil]);
  const cooldownLeft = Math.max(0, Math.ceil((cooldownUntil - tick) / 1000));
  const reduce = useReducedMotion();
  const formRef = useRef<HTMLElement>(null);

  const pick = (id: string) => {
    setSelectedId(id);
    // on phones the form is far below the cards — bring it into view
    if (window.matchMedia("(max-width: 767px)").matches) {
      window.setTimeout(() => formRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }), 60);
    }
  };

  const exam = exams.find((e) => e.id === selectedId)!;
  const blocked = !!saved[exam.id];
  const gated = exam.mode === "exam";
  const namesOk = !examConfig.collectStudentInfo || !!(first.trim() && last.trim());
  const canStart = namesOk && agreed && !blocked && (!gated || (code.trim().length === 6 && !busy));
  const student = examConfig.collectStudentInfo ? { firstName: first.trim(), lastName: last.trim(), nickname: nick.trim() || undefined } : null;

  const requestCode = async () => {
    if (!namesOk || busy || cooldownLeft > 0) return;
    setBusy(true);
    setGateMsg(null);
    const who = `${last.trim()} ${first.trim()}${nick.trim() ? ` (${nick.trim()})` : ""}`;
    const r = await sendCode(who);
    setBusy(false);
    if (r.ok) {
      setCooldownUntil(Date.now() + r.cooldownMs);
      setTick(Date.now());
      setGateMsg({ tone: "ok", text: "Kod Telegramga yuborildi. Uni nazoratchidan oling va shu yerga kiriting." });
    } else {
      if (r.reason === "cooldown" && r.waitMs) setCooldownUntil(Date.now() + r.waitMs);
      setGateMsg({ tone: "err", text: r.message });
    }
  };

  const begin = async () => {
    if (!canStart) return;
    if (gated) {
      setBusy(true);
      const v = await verifyCode(code);
      setBusy(false);
      if (!v.ok) {
        setGateMsg({ tone: "err", text: v.message });
        return;
      }
    }
    start(exam.id, student);
  };

  const fade = (delay: number) => ({
    initial: { opacity: 0, y: reduce ? 0 : 18 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.7, ease, delay },
  });

  const hasProblems = exam.parts.some((p) => p.kind === "problems");
  const problemPart = exam.parts.findIndex((p) => p.kind === "problems") + 1;
  const rules = [
    { icon: ListChecks, text: `Bu test ${exam.parts.length} qismdan iborat. Har bir qismning oʻz taymeri bor.` },
    { icon: Bookmark, text: "Qism ichida savollar orasida erkin yurasiz va shubhali savollarni belgilab qoʻyasiz." },
    ...(exam.mode === "exam"
      ? [
          { icon: TimerReset, text: "Qism vaqti tugasa, u avtomatik topshiriladi. Oldingi qismdan qolgan vaqt keyingi qismga qoʻshiladi (davomli)." },
          { icon: ShieldCheck, text: "Imtihon boshlash uchun Telegram orqali bir martalik kod kerak. Kod 10 daqiqa amal qiladi." },
        ]
      : [{ icon: TimerReset, text: "Mashq rejimida vaqt chegarasi yoʻq. “Tekshirish” bosilganda toʻgʻri javob va izoh darhol koʻrinadi; urinishlar cheksiz." }]),
    { icon: Save, text: "Javoblar har 3 soniyada saqlanadi. Sahifa yopilib qolsa — davom ettirasiz (vaqt toʻxtamaydi)." },
    ...(hasProblems ? [{ icon: Code2, text: `${problemPart}-qismda kodni brauzerning oʻzida ishga tushirib, namuna bilan solishtirasiz.` }] : []),
    { icon: Keyboard, text: "Klaviatura bilan ishlash mumkin: ← → oʻtish, A–D tanlash, M belgilash." },
  ];
  const totalItems = exam.parts.reduce((s, p) => s + p.count, 0);

  return (
    <div className="relative min-h-dvh">
      <Backdrop />
      <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
        <Logo />
        <ThemeMenu />
      </header>

      <main className="mx-auto max-w-7xl px-5 pb-16 pt-2 sm:px-8 lg:pt-6">
        {/* ── Hero ── */}
        <section className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <div>
            <motion.div {...fade(0)} className="inline-flex items-center gap-2 rounded-full border bg-card/70 px-3 py-1.5 text-xs font-semibold text-muted-foreground shadow-soft backdrop-blur">
              <span className="size-1.5 animate-pulse-dot rounded-full bg-success" />
              {examConfig.brand.application} · {examBank.questions.length} savol · {examBank.problems.length} amaliy masala
            </motion.div>
            <motion.h1 {...fade(0.06)} className="mt-6 text-balance text-[2.6rem] font-bold leading-[1.02] tracking-[-0.035em] sm:text-6xl lg:text-[4.1rem]">
              {examConfig.brand.title}
              <span className="block bg-gradient-to-r from-primary via-primary to-accent bg-clip-text text-transparent">testlari</span>
            </motion.h1>
            <motion.p {...fade(0.12)} className="mt-6 max-w-xl text-pretty text-lg leading-relaxed text-muted-foreground">
              {examConfig.brand.tagline} Imtihon (Telegram kodi bilan) va ochiq, cheksiz mashq — namuna.
            </motion.p>
          </div>
          <motion.div {...fade(0.2)} className="relative hidden max-w-xl md:block">
            <motion.div animate={reduce ? undefined : { y: [0, -6, 0] }} transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}>
              <CodeBlock code={heroCode} filename="oqim.py" allowCopy={false} compact />
            </motion.div>
            <div className="absolute -bottom-5 right-6 rounded-xl border bg-card px-4 py-2.5 font-mono text-sm shadow-lift">
              <span className="text-accent">❯</span> 1 toq · 2 juft · 3 toq
            </div>
          </motion.div>
        </section>

        {/* ── Exam picker ── */}
        <section className="mt-14" aria-labelledby="pick-title">
          <motion.div {...fade(0.1)} className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="pick-title" className="text-xl font-bold tracking-tight sm:text-2xl">
                Testni tanlang
              </h2>
              <p className="text-sm text-muted-foreground">Har bir test natijasi alohida saqlanadi.</p>
            </div>
          </motion.div>
          <div role="radiogroup" aria-labelledby="pick-title" className="mt-5 grid gap-4 md:grid-cols-2">
            {exams.map((e, i) => (
              <ExamCard key={e.id} exam={e} index={i} selected={e.id === selectedId} saved={saved[e.id]} onSelect={() => pick(e.id)} />
            ))}
          </div>
        </section>

        {/* ── Start ── */}
        <motion.section ref={formRef} {...fade(0.2)} className="mx-auto mt-10 max-w-3xl scroll-mt-4" aria-label="Testni boshlash">
          <div className="glass rounded-[1.4rem] border p-6 shadow-lift sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-accent">
                <Sparkles className="size-3.5" /> Testga kirish
              </div>
              <span className="text-xs text-muted-foreground">
                {totalItems} ta topshiriq · {timeLabel(exam)}
              </span>
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight">{exam.badge}: {exam.title}</h2>

            <form
              className="mt-6 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                begin();
              }}
            >
              {examConfig.collectStudentInfo && (
                <>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="first">Ism</Label>
                      <Input id="first" autoComplete="given-name" value={first} onChange={(e) => setFirst(e.target.value)} placeholder="Malika" required />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="last">Familiya</Label>
                      <Input id="last" autoComplete="family-name" value={last} onChange={(e) => setLast(e.target.value)} placeholder="Karimova" required />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="nick">
                        Guruh <span className="font-normal text-muted-foreground">(ixtiyoriy)</span>
                      </Label>
                      <Input id="nick" value={nick} onChange={(e) => setNick(e.target.value)} placeholder="PY-204" />
                    </div>
                  </div>
                </>
              )}

              {gated && (
                <div className="rounded-xl border bg-card/60 p-4">
                  <Label htmlFor="otp">Telegram kodi</Label>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <Input
                      id="otp"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="••••••"
                      className="w-36 text-center font-mono text-lg tracking-[0.3em]"
                    />
                    <Button type="button" variant="outline" onClick={requestCode} disabled={!namesOk || busy || cooldownLeft > 0}>
                      {cooldownLeft > 0 ? `Qayta yuborish (${cooldownLeft}s)` : "Kod yuborish"}
                    </Button>
                  </div>
                  {!telegramConfigured() && (
                    <p className="mt-2 text-xs text-destructive">Telegram sozlanmagan (VITE_TG_BOT_TOKEN / VITE_TG_CHAT_ID) — imtihon boshlab boʻlmaydi. Mashq rejimi ishlaydi.</p>
                  )}
                  {gateMsg && (
                    <p role="status" className={`mt-2 text-sm ${gateMsg.tone === "ok" ? "text-success" : "text-destructive"}`}>
                      {gateMsg.text}
                    </p>
                  )}
                </div>
              )}

              <details className="group rounded-xl border bg-card/60 open:bg-card">
                <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold">
                  Test qoidalari
                  <ArrowRight className="size-4 text-muted-foreground transition group-open:rotate-90" />
                </summary>
                <ul className="space-y-2.5 px-4 pb-4">
                  {rules.map((r) => (
                    <li key={r.text} className="flex gap-3 text-[0.8438rem] leading-relaxed text-muted-foreground">
                      <r.icon className="mt-0.5 size-4 shrink-0 text-primary" />
                      {r.text}
                    </li>
                  ))}
                </ul>
              </details>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl px-1 py-1 text-sm">
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-[1.125rem] shrink-0 accent-[hsl(var(--primary))]" />
                <span className="text-muted-foreground">
                  Qoidalar bilan tanishdim. Testni <span className="font-semibold text-foreground">mustaqil</span> topshiraman.
                </span>
              </label>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <MagneticButton type="submit" size="xl" disabled={!canStart} className="w-full sm:w-auto">
                  {gated ? "Kodni tasdiqlab boshlash" : "Mashqni boshlash"} <ArrowRight />
                </MagneticButton>
                {blocked && (
                  <p className="text-sm text-muted-foreground">Bu test uchun saqlangan urinish bor — yuqoridagi kartadan davom eting yoki uni bekor qiling.</p>
                )}
              </div>
            </form>
          </div>
        </motion.section>
      </main>
    </div>
  );
}
