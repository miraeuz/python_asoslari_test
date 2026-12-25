import type { ProblemTest } from "@/data/schema";
import type { TestSummary } from "@/store/examStore";
import { normalizeOutput } from "./grading";
import { runPython, type RunResult } from "./python";

export interface TestDetail {
  index: number;
  hidden: boolean;
  ok: boolean;
  input: string;
  expected: string;
  got: string;
  status: RunResult["status"];
  stderr: string;
}

export interface JudgeResult {
  summary: TestSummary;
  details: TestDetail[];
  /** Run of the first test (used for the "last run" view). */
  first?: RunResult;
}

/** Run a solution against every test (hidden ones included). Never throws. */
export async function judge(code: string, tests: ProblemTest[]): Promise<JudgeResult> {
  const details: TestDetail[] = [];
  const results: boolean[] = [];
  let first: RunResult | undefined;
  let unavailable = false;
  for (const [i, t] of tests.entries()) {
    const r = await runPython(code, t.input);
    if (i === 0) first = r;
    if (r.status === "unavailable") {
      unavailable = true;
      break;
    }
    const ok = r.status === "ok" && normalizeOutput(r.stdout) === normalizeOutput(t.output);
    results.push(ok);
    details.push({ index: i, hidden: t.hidden, ok, input: t.input, expected: t.output, got: r.stdout, status: r.status, stderr: r.stderr });
  }
  return {
    summary: { passed: results.filter(Boolean).length, total: tests.length, results, unavailable: unavailable || undefined },
    details,
    first,
  };
}
