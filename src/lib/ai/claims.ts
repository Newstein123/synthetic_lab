/*
 * Deterministic checks on claims in AI-written research text. A synthetic study has a
 * handful of AI participants, so percentages and statistical language overclaim, and
 * any participant count or name must be backed by the evidence actually cited.
 */

const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, both: 2 };
const NUM = String.raw`(\d+|one|two|three|four|five|six|seven|eight|nine|ten)`;

function toNumber(s: string): number | null {
  const lower = s.toLowerCase();
  if (/^\d+$/.test(lower)) return Number(lower);
  return WORDS[lower] ?? null;
}

/** Percentages ("40%", "40 percent"). */
export function findPercentages(text: string): string[] {
  return [...text.matchAll(/\b\d+(?:\.\d+)?\s?(?:%|percent\b)/gi)].map((m) => m[0]);
}

/** Statistical or market-validation language that a synthetic study cannot support. */
export function findStatisticalClaims(text: string): string[] {
  return [
    ...text.matchAll(/statistically significant|statistical significance|p-value|confidence interval|validated (market )?demand|proves? that|market (is|has been) validated/gi),
  ].map((m) => m[0]);
}

/**
 * Participant counts stated in text, e.g. "3 of 4 participants" → {count: 3, of: 4},
 * "two participants" → {count: 2}, "all participants" → {count: total}.
 */
export function findParticipantCounts(text: string, total: number): { phrase: string; count: number; of: number | null }[] {
  const out: { phrase: string; count: number; of: number | null }[] = [];
  const noun = String.raw`(?:synthetic\s+|simulated\s+|AI\s+)?(?:participants?|personas?|respondents?|testers?)`;
  const ofPattern = new RegExp(String.raw`\b${NUM}\s+(?:out\s+)?of\s+(?:the\s+)?${NUM}\s+${noun}`, "gi");
  for (const m of text.matchAll(ofPattern)) {
    const count = toNumber(m[1]);
    const of = toNumber(m[2]);
    if (count !== null && of !== null) out.push({ phrase: m[0], count, of });
  }
  const plain = new RegExp(String.raw`\b(${NUM.slice(1, -1)}|both|all|every)\s+(?:of\s+the\s+)?${noun}`, "gi");
  for (const m of text.matchAll(plain)) {
    if (out.some((o) => o.phrase.includes(m[0]) || m[0].includes(o.phrase))) continue;
    const word = m[1].toLowerCase();
    const count = word === "all" || word === "every" ? total : toNumber(word);
    if (count !== null) out.push({ phrase: m[0], count, of: null });
  }
  // Absolute wording is an "all participants" claim.
  for (const m of text.matchAll(/\b(universal(?:ly)?|unanimous(?:ly)?|everyone|everybody|all of them|widely|across the board|consensus)\b/gi)) out.push({ phrase: m[0], count: total, of: null });
  return out;
}

/** Problems with counts against the number of distinct participants backing the text. */
export function countProblem(text: string, backing: number, total: number): string | null {
  const pcts = findPercentages(text);
  if (pcts.length) return `uses percentages (${pcts.join(", ")}); with a few synthetic participants, state counts like "2 of ${total} participants" instead`;
  const stats = findStatisticalClaims(text);
  if (stats.length) return `uses statistical or validation language (${stats.join(", ")}) that a synthetic study cannot support`;
  for (const c of findParticipantCounts(text, total)) {
    if (c.of !== null && c.of !== total) return `says "${c.phrase}" but the study has ${total} participants`;
    if (c.count > backing) return `says "${c.phrase}" but only ${backing} participant(s) back it in the cited evidence`;
  }
  return null;
}

/** Participant names mentioned in text (whole-word, case-sensitive as names are proper nouns). */
export function mentionedNames(text: string, names: string[]): string[] {
  return names.filter((n) => {
    if (!n.trim()) return false;
    // Word boundaries don't exist around Japanese names (e.g. 田中さんは…), so match them as substrings.
    if (/[^\x00-\x7F]/.test(n)) return text.includes(n);
    return new RegExp(String.raw`\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\b`).test(text);
  });
}
