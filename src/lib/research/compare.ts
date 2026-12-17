import { similarity } from "./text";

export interface ComparableFinding {
  id: string;
  type: string;
  title: string;
  observation: string;
}

export interface ComparableResponse {
  question_position: number;
  sentiment: string | null;
  status: string;
}

export interface RunComparison {
  matched: { a: ComparableFinding; b: ComparableFinding; score: number }[];
  onlyA: ComparableFinding[];
  onlyB: ComparableFinding[];
  /** Share of findings that reappear in the other run (0..1). */
  stability: number;
  sentimentShifts: { question_position: number; a: Record<string, number>; b: Record<string, number>; shift: number }[];
  substantialDifference: boolean;
  notes: string[];
}

const MATCH_THRESHOLD = 0.3;

function findingSimilarity(a: ComparableFinding, b: ComparableFinding) {
  if (a.type !== b.type) return 0;
  return Math.max(similarity(a.title, b.title), similarity(`${a.title} ${a.observation}`, `${b.title} ${b.observation}`));
}

function distribution(responses: ComparableResponse[], position: number) {
  const out: Record<string, number> = {};
  const list = responses.filter((r) => r.question_position === position && r.status === "completed" && r.sentiment);
  for (const r of list) out[r.sentiment!] = (out[r.sentiment!] ?? 0) + 1 / list.length;
  return out;
}

/**
 * Compares two runs of the same experiment. Findings are matched greedily by
 * type and wording; per-question sentiment distributions are compared with
 * total variation distance. Rule-based "data quality" findings are ignored.
 */
export function compareRuns(
  a: { findings: ComparableFinding[]; responses: ComparableResponse[] },
  b: { findings: ComparableFinding[]; responses: ComparableResponse[] },
): RunComparison {
  const fa = a.findings.filter((f) => f.type !== "data_quality");
  const fb = b.findings.filter((f) => f.type !== "data_quality");
  const candidates: { i: number; j: number; score: number }[] = [];
  fa.forEach((x, i) =>
    fb.forEach((y, j) => {
      const score = findingSimilarity(x, y);
      if (score >= MATCH_THRESHOLD) candidates.push({ i, j, score });
    }),
  );
  candidates.sort((x, y) => y.score - x.score);
  const usedA = new Set<number>();
  const usedB = new Set<number>();
  const matched: RunComparison["matched"] = [];
  for (const c of candidates) {
    if (usedA.has(c.i) || usedB.has(c.j)) continue;
    usedA.add(c.i);
    usedB.add(c.j);
    matched.push({ a: fa[c.i], b: fb[c.j], score: c.score });
  }
  const total = Math.max(fa.length, fb.length);
  const stability = total ? matched.length / total : 1;

  const positions = [...new Set([...a.responses, ...b.responses].map((r) => r.question_position))].sort((x, y) => x - y);
  const sentimentShifts = positions
    .map((p) => {
      const da = distribution(a.responses, p);
      const db = distribution(b.responses, p);
      const keys = new Set([...Object.keys(da), ...Object.keys(db)]);
      let tv = 0;
      for (const k of keys) tv += Math.abs((da[k] ?? 0) - (db[k] ?? 0));
      return { question_position: p, a: da, b: db, shift: tv / 2 };
    })
    .filter((s) => s.shift > 0);

  const notes: string[] = [];
  if (stability < 0.5) notes.push(`Only ${Math.round(stability * 100)}% of findings reappeared in the other run.`);
  const bigShifts = sentimentShifts.filter((s) => s.shift >= 0.5);
  if (bigShifts.length) {
    notes.push(`Sentiment changed substantially on ${bigShifts.map((s) => `Q${s.question_position + 1}`).join(", ")}.`);
  }
  return {
    matched,
    onlyA: fa.filter((_, i) => !usedA.has(i)),
    onlyB: fb.filter((_, j) => !usedB.has(j)),
    stability,
    sentimentShifts,
    substantialDifference: notes.length > 0,
    notes,
  };
}
