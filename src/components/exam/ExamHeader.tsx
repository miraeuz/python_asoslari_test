import { Keyboard, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { ProgressRing } from "@/components/ui/progress-ring";
import { Tip } from "@/components/ui/tooltip";
import { examConfig } from "@/config/exam.config";
import { useExam } from "@/store/examStore";
import { usePrefs } from "@/store/prefsStore";
import { SaveIndicator } from "./SaveIndicator";
import { ThemeMenu } from "./ThemeMenu";
import { TimerPill } from "./TimerPill";

export function ExamHeader({
  partIndex,
  answered,
  total,
  remainingMs,
  onShortcuts,
}: {
  partIndex: number;
  answered: number;
  total: number;
  remainingMs: number;
  onShortcuts: () => void;
}) {
  const cfg = examConfig.parts[partIndex];
  const { sidebarCollapsed, toggleSidebar } = usePrefs();
  const left = total - answered;
  const allottedMs = useExam((s) => s.attempt?.parts[partIndex]?.allottedMs) ?? cfg.durationMinutes * 60_000;
  return (
    <header className="glass sticky top-0 z-40 border-b border-border/70">
      <div className="flex h-16 w-full items-center gap-3 px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <Tip label={sidebarCollapsed ? "Navigatorni ochish (N)" : "Navigatorni yigʻish (N)"}>
            <Button variant="ghost" size="icon" className="hidden lg:inline-flex" onClick={toggleSidebar} aria-label="Savollar navigatori">
              {sidebarCollapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </Button>
          </Tip>
          <Logo compact className="xl:hidden" />
          <Logo className="hidden xl:flex" />
        </div>

        <div className="mx-auto hidden min-w-0 items-center gap-2 md:flex">
          <div className="flex items-center gap-1 rounded-full border bg-card/70 p-1">
            {examConfig.parts.map((p, i) => (
              <span
                key={p.id}
                className={
                  i === partIndex
                    ? "whitespace-nowrap rounded-full bg-foreground px-3 py-1 text-xs font-semibold text-background"
                    : "whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium text-muted-foreground"
                }
              >
                {p.title}
              </span>
            ))}
          </div>
          <span className="hidden truncate text-sm text-muted-foreground xl:inline">{cfg.subtitle}</span>
        </div>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <SaveIndicator />
          {Number.isFinite(remainingMs) ? (
            <TimerPill remainingMs={remainingMs} totalMs={allottedMs} />
          ) : (
            <span className="flex h-10 items-center rounded-full border bg-card/80 px-3.5 text-[0.8125rem] font-semibold text-muted-foreground">Vaqtsiz mashq</span>
          )}
          <Tip label={`${answered} ta javob berildi, ${left} ta qoldi`}>
            <div className="flex h-10 items-center gap-2 rounded-full border bg-card/80 pl-1 pr-3">
              <ProgressRing value={total ? answered / total : 0} size={32} stroke={3.5}>
                <span className="text-[0.625rem] font-bold tabular-nums">{Math.round((answered / Math.max(1, total)) * 100)}</span>
              </ProgressRing>
              <div className="leading-none">
                <div className="text-[0.8125rem] font-semibold tabular-nums">
                  {answered}/{total}
                </div>
                <div className="mt-0.5 hidden whitespace-nowrap text-[0.6562rem] text-muted-foreground sm:block">{left} ta qoldi</div>
              </div>
            </div>
          </Tip>
          <Tip label="Klaviatura yorliqlari (?)">
            <Button variant="ghost" size="icon" className="hidden sm:inline-flex" onClick={onShortcuts} aria-label="Klaviatura yorliqlari">
              <Keyboard />
            </Button>
          </Tip>
          <ThemeMenu />
        </div>
      </div>
    </header>
  );
}
