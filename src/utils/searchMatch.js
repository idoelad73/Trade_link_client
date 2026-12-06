// As-you-type search: every word typed must be the START of a word in one of
// the fields — "chu" finds "Church of the Heavenly Rest", "ido sol" finds
// "Ido solutions". Case doesn't matter; an empty search matches everything.
export function startsMatch(query, ...fields) {
  const tokens = String(query ?? '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  const values = fields.flat().filter((f) => f != null && f !== '').map((f) => String(f).toLowerCase());
  const words  = values.flatMap((v) => [v, ...v.split(/[\s,/()·-]+/)]).filter(Boolean);
  return tokens.every((tk) => words.some((w) => w.startsWith(tk)));
}
