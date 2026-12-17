const STOPWORDS = new Set(
  "about after again also because been before being between both could does doing during each from further have having here into itself just more most other over same should some such than that their them then there these they this those through under until very were what when where which while will with would your yours".split(
    " ",
  ),
);

/** Lower-cased content words of 4+ letters, without common stopwords. */
export function contentWords(s: string): Set<string> {
  return new Set((s.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !STOPWORDS.has(w)));
}

/** Jaccard similarity on content words: 0 = nothing shared, 1 = identical vocabulary. */
export function similarity(a: string, b: string) {
  const wa = contentWords(a);
  const wb = contentWords(b);
  if (!wa.size && !wb.size) return 0;
  let inter = 0;
  for (const w of wa) if (wb.has(w)) inter++;
  return inter / (wa.size + wb.size - inter);
}

/** Share of `needle`'s content words that appear in `haystack` (0..1). */
export function coverage(needle: string, haystack: string) {
  const wn = contentWords(needle);
  if (!wn.size) return 0;
  const wh = contentWords(haystack);
  let hit = 0;
  for (const w of wn) if (wh.has(w)) hit++;
  return hit / wn.size;
}
