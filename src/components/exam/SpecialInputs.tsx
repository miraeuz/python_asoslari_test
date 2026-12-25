import { ArrowDown, RotateCcw, Undo2 } from "lucide-react";
import { RichInline } from "@/components/code/RichText";
import type { Question } from "@/data/schema";
import type { Answer } from "@/lib/grading";
import { cn } from "@/lib/utils";

const textOf = (a: Answer | undefined) => (a?.kind === "text" ? a.value : "");
const codeFont = "font-mono text-[0.875rem] leading-[1.6]";

/** "Tartibga keltiring": tap the lines in the order they must run. Answer = keys joined by commas. */
export function OrderInput({ q, order, answer, onChange }: { q: Question; order: string[]; answer: Answer | undefined; onChange: (a: Answer | null) => void }) {
  const picked = textOf(answer) ? textOf(answer).split(",") : [];
  const byKey = new Map(q.options.map((o) => [o.key, o.text]));
  const set = (keys: string[]) => onChange(keys.length ? { kind: "text", value: keys.join(",") } : null);
  const left = order.filter((k) => !picked.includes(k));
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border bg-card p-4 sm:p-5">
        <p className="mb-3 flex items-center gap-2 text-[0.8125rem] font-semibold text-muted-foreground">
          <ArrowDown className="size-4" /> Dastur (yuqoridan pastga bajariladi)
        </p>
        {picked.length === 0 ? (
          <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">Quyidagi qatorlarni bosib, toʻgʻri tartibda joylashtiring.</p>
        ) : (
          <ol className="grid gap-2">
            {picked.map((k, i) => (
              <li key={k}>
                <button
                  type="button"
                  onClick={() => set(picked.filter((x) => x !== k))}
                  title="Olib tashlash"
                  className={cn("flex w-full items-center gap-3 rounded-xl border border-primary/40 bg-primary-soft/40 px-3 py-2 text-left transition hover:border-destructive/50", codeFont)}
                >
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-[0.6875rem] font-bold text-primary-foreground">{i + 1}</span>
                  <span className="min-w-0 flex-1 whitespace-pre-wrap break-all">{byKey.get(k)}</span>
                </button>
              </li>
            ))}
          </ol>
        )}
        {picked.length > 0 && (
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => set(picked.slice(0, -1))} className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground">
              <Undo2 className="size-3.5" /> Oxirgisini olib tashlash
            </button>
            <button type="button" onClick={() => set([])} className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground">
              <RotateCcw className="size-3.5" /> Tozalash
            </button>
          </div>
        )}
      </div>
      {left.length > 0 && (
        <div>
          <p className="mb-2 text-[0.75rem] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Qatorlar</p>
          <ul className="grid gap-2">
            {left.map((k) => (
              <li key={k}>
                <button type="button" onClick={() => set([...picked, k])} className={cn("w-full rounded-xl border bg-code-bg px-3.5 py-2.5 text-left transition hover:border-primary/60", codeFont)}>
                  <span className="whitespace-pre-wrap break-all">{byKey.get(k)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** "Juftlab bogʻlang": each left item gets a number from the right column. Answer = "A2,B1,C4,D3". */
export function MatchInput({ q, order, answer, onChange, idPrefix }: { q: Question; order: string[]; answer: Answer | undefined; onChange: (a: Answer | null) => void; idPrefix: string }) {
  const cur = new Map<string, string>();
  for (const p of textOf(answer).split(",")) if (p.length > 1) cur.set(p[0], p.slice(1));
  const byKey = new Map(q.options.map((o) => [o.key, o.text]));
  const setPair = (key: string, n: string) => {
    const next = new Map(cur);
    if (n) next.set(key, n);
    else next.delete(key);
    const value = q.options
      .map((o) => (next.has(o.key) ? `${o.key}${next.get(o.key)}` : ""))
      .filter(Boolean)
      .join(",");
    onChange(value ? { kind: "text", value } : null);
  };
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border bg-card p-4 sm:p-5">
        <p className="mb-3 text-[0.8125rem] font-semibold text-muted-foreground">Har bir kodga mos natijani tanlang</p>
        <ul className="grid gap-3">
          {order.map((k, i) => (
            <li key={k} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_7.5rem] sm:items-center">
              <div className={cn("rounded-xl border bg-code-bg px-3.5 py-2.5", codeFont)}>
                <span className="mr-2 text-muted-foreground">{String.fromCharCode(65 + i)}.</span>
                <span className="whitespace-pre-wrap break-all">{byKey.get(k)}</span>
              </div>
              <select
                id={`${idPrefix}-m-${k}`}
                aria-label={`${String.fromCharCode(65 + i)} kodi uchun natija raqami`}
                value={cur.get(k) ?? ""}
                onChange={(e) => setPair(k, e.target.value)}
                className="h-11 rounded-xl border border-input bg-card px-3 font-mono text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/15"
              >
                <option value="">— tanlang —</option>
                {q.right.map((_, n) => (
                  <option key={n} value={String(n + 1)}>
                    Natija {n + 1}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <p className="mb-2 text-[0.75rem] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Natijalar</p>
        <ol className="grid gap-2">
          {q.right.map((r, n) => (
            <li key={n} className={cn("flex gap-3 rounded-xl border bg-card px-3.5 py-2.5", codeFont)}>
              <span className="font-bold text-primary">{n + 1}</span>
              <span className="whitespace-pre-wrap break-all">{r}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** "Xato qatorni toping": numbered code, tap the offending line. Answer = line number. */
export function FindLineInput({ q, answer, onChange }: { q: Question; answer: Answer | undefined; onChange: (a: Answer | null) => void }) {
  const lines = (q.code ?? "").split("\n");
  const value = answer?.kind === "choice" ? answer.value : "";
  return (
    <div role="radiogroup" aria-label="Qatorni tanlang" className="overflow-hidden rounded-2xl border border-code-border bg-code-bg shadow-soft">
      <p className="border-b border-code-border px-4 py-2.5 text-[0.7812rem] font-semibold text-muted-foreground">
        <RichInline text="Xato beradigan qatorni bosing" />
      </p>
      <ul>
        {lines.map((line, i) => {
          const n = String(i + 1);
          const on = value === n;
          return (
            <li key={i}>
              <button
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onChange(on ? null : { kind: "choice", value: n })}
                className={cn("flex w-full items-start gap-3 px-4 py-1.5 text-left transition", codeFont, on ? "bg-destructive-soft/70 ring-1 ring-inset ring-destructive/50" : "hover:bg-secondary/60")}
              >
                <span className={cn("w-5 shrink-0 select-none text-right tabular-nums", on ? "font-bold text-destructive" : "text-muted-foreground")}>{n}</span>
                <span className="min-w-0 flex-1 whitespace-pre-wrap break-all">{line || " "}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
