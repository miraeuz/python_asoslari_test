import type { PartConfig } from "@/config/exam.config";
import { examConfig } from "@/config/exam.config";
import type { Bank } from "@/data/schema";
import { createRng, shuffle } from "./random";

/** Question types that every sizeable part must contain (so students always meet the variety). */
const RESERVED_TYPES = ["order", "match", "find_line"] as const;
const RESERVED_PER_TYPE = 2;

/** Questions eligible for a part. */
export function poolFor(part: PartConfig, bank: Bank): number[] {
  if (part.kind === "problems") {
    const units = part.pool === "all" ? undefined : part.pool.units;
    return bank.problems.filter((p) => !units || (p.unit != null && units.includes(p.unit))).map((p) => p.id);
  }
  if (part.pool === "all") return bank.questions.map((q) => q.id);
  const { topicNumbers, topics } = part.pool;
  return bank.questions
    .filter(
      (q) =>
        (topicNumbers && q.topicNumber && topicNumbers.includes(q.topicNumber)) ||
        (topics && topics.includes(q.topic)),
    )
    .map((q) => q.id);
}

/**
 * Draw `count` items. With stratification, every topic gets a share
 * proportional to its size in the pool (largest-remainder rounding), so a
 * random exam never skips a topic by accident.
 */
export function drawPart(part: PartConfig, bank: Bank, seed: number): number[] {
  const rng = createRng(seed);
  let pool = poolFor(part, bank);
  if (part.kind === "questions") {
    // One random member of every family: neighbours get different (same-structure) variants.
    const fam = new Map<number, number[]>();
    const famOf = new Map(bank.questions.map((q) => [q.id, q.family]));
    for (const id of pool) {
      const f = famOf.get(id) ?? id;
      fam.set(f, [...(fam.get(f) ?? []), id]);
    }
    pool = [...fam.values()].map((members) => members[Math.floor(rng() * members.length)]);
  }
  // Reserve a few items of each special type (when the part is big enough to carry them).
  let reserved: number[] = [];
  if (part.kind === "questions" && part.count >= 20) {
    const typeOf = new Map(bank.questions.map((q) => [q.id, q.type as string]));
    for (const t of RESERVED_TYPES) {
      reserved.push(...shuffle(pool.filter((id) => typeOf.get(id) === t), rng).slice(0, RESERVED_PER_TYPE));
    }
    const taken = new Set(reserved);
    pool = pool.filter((id) => !taken.has(id));
  }
  const count = Math.min(part.count - reserved.length, pool.length);
  let picked: number[];

  if (examConfig.stratifyByTopic) {
    // questions are grouped by topic, problems by unit
    const groupOf = (id: number) =>
      part.kind === "questions" ? bank.questions.find((x) => x.id === id)!.topic : String(bank.problems.find((x) => x.id === id)!.unit ?? 0);
    const byTopic = new Map<string, number[]>();
    for (const id of pool) {
      const g = groupOf(id);
      byTopic.set(g, [...(byTopic.get(g) ?? []), id]);
    }
    const groups = [...byTopic.values()];
    const quotas = groups.map((g) => (g.length / pool.length) * count);
    const base = quotas.map(Math.floor);
    let left = count - base.reduce((s, n) => s + n, 0);
    quotas
      .map((q, i) => ({ i, r: q - Math.floor(q) + rng() * 1e-6 }))
      .sort((a, b) => b.r - a.r)
      .forEach(({ i }) => {
        if (left > 0 && base[i] < groups[i].length) {
          base[i]++;
          left--;
        }
      });
    picked = groups.flatMap((g, i) => shuffle(g, rng).slice(0, base[i]));
  } else {
    picked = shuffle(pool, rng).slice(0, count);
  }

  picked = [...reserved, ...picked];
  if (examConfig.shuffleQuestions) return shuffle(picked, rng);
  const order = new Map([...reserved, ...pool].map((id, i) => [id, i]));
  return picked.sort((a, b) => order.get(a)! - order.get(b)!);
}

export function optionOrder(keys: string[], seed: number): string[] {
  return examConfig.shuffleOptions ? shuffle(keys, createRng(seed)) : keys;
}
