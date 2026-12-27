/** Finding questions in the shared list. */
const COMMON = new Set('a an and any are as at be by can could do does for from get have how i if in is it me my of on or our should that the there this to use we what when where which who will with would you your'.split(' '));
const plain = (word) => word.replace(/(ting|ing|ies|es|s)$/, '').slice(0, 7); // "submitting" and "submit", "files" and "file"
const words = (text) => new Set((text.toLowerCase().match(/[\p{L}\p{N}+#]+/gu) ?? []).filter((w) => w.length > 1 && !COMMON.has(w)).map((w) => (w.length > 4 ? plain(w) : w)));

/** Questions that contain every typed word, in the question or the answer. */
export function search(list, text) {
  const wanted = text.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter((q) => { const all = `${q.question} ${q.answer}`.toLowerCase(); return wanted.every((w) => all.includes(w)); });
}

/** Up to three questions that share at least two telling words with a draft. */
export function similar(list, draft) {
  const mine = [...words(draft)];
  return list.map((q) => { const theirs = words(q.question); return { q, n: mine.filter((w) => theirs.has(w)).length }; })
    .filter((x) => x.n >= 2).sort((a, b) => b.n - a.n).slice(0, 3).map((x) => x.q);
}
