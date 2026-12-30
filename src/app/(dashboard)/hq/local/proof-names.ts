/** Whether a source's words name an answer: the whole name, word for word, whatever its accents. One common word of it is none. */

const LETTERS: Record<string, string> = { ø: 'o', ł: 'l', đ: 'd', ı: 'i', ß: 'ss', æ: 'ae', œ: 'oe' };
const plain = (word: string) => word.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[øłđıßæœ]/g, (l) => LETTERS[l]!);
interface Token { word: string; from: number; to: number }
const tokensOf = (text: string): Token[] => [...text.matchAll(/[\p{L}\p{N}\p{M}]+/gu)].map((m) => ({ word: plain(m[0]), from: m.index, to: m.index + m[0].length }));
/** In a Georgian sentence a name loses its last „ი“ and gets an ending: ხუციშვილი, ხუციშვილმა. */
const same = (said: string, name: string, last: boolean) => said === name || (last && /^[ა-ჰ]{4,}ი$/.test(name) && said.startsWith(name.slice(0, -1)));

function placesOf(text: readonly Token[], name: string): Array<{ from: number; to: number }> {
  const wanted = tokensOf(name).map((t) => t.word);
  if (!wanted.length || wanted.join('').length < 2) return [];
  return text.flatMap((first, i) => (wanted.every((w, j) => text[i + j] && same(text[i + j]!.word, w, j === wanted.length - 1)) ? [{ from: first.from, to: text[i + wanted.length - 1]!.to }] : []));
}

/** A line-up's entry may begin with its position: "GK · Arlan Moss". */
export const withoutPosition = (entry: string) => entry.replace(/^[A-Z]{1,3} · /, '');
/** "Tarnwick, then Orvel": two answers in one, and each has to be there. */
const partsOf = (answer: string) => answer.split(/\s*(?:,\s*(?:then|and|და|შემდეგ)\s+|,\s+|;\s+|\s+(?:and|then|და|&)\s+)\s*/iu).filter(Boolean);

export interface Shown { missing: string[]; marks: Array<{ from: number; to: number }> }

/**
 * Pure. `answers`: each as the card shows it, and in English, the language of most sources; either will do. `page`: the name of
 * the page. A page of its own about somebody is about nobody else of that name: there the surname in its words is enough, and
 * for a career, whose clubs are the proof, the name of the page alone.
 */
export function shownIn(proof: string, answers: ReadonlyArray<{ shown: string; en: string }>, page: string, career = false): Shown {
  const text = tokensOf(proof);
  const about = plain(page.replace(/^[^:]{2,30}:\s+/, '').replace(/\s+\([^)]*\)$/, ''));
  const marks: Shown['marks'] = [];
  const find = (name: string) => {
    let at = placesOf(text, name);
    if (!at.length && about === plain(name)) {
      if (career) return true;
      const last = name.trim().split(/\s+/).at(-1)!;
      if (last !== name.trim()) at = placesOf(text, last);
    }
    marks.push(...at);
    return at.length > 0;
  };
  const missing = answers.flatMap(({ shown, en }) => {
    const names = [...new Set([withoutPosition(shown), withoutPosition(en)])].filter(Boolean);
    if (!names.length) return ['—'];
    if (names.some((n) => find(n) || (/\(/.test(n) && find(n.replace(/\s*\([^)]*\)/g, '').trim())))) return [];
    const parts = partsOf(names.at(-1)!);
    if (parts.length < 2) {
      // Of one answer it is worth saying that at least its last word is there: "Villa 83'".
      const last = names.at(-1)!.split(/\s+/).at(-1)!;
      return [answers.length === 1 && last !== names.at(-1) && last.length > 2 && placesOf(text, last).length ? `${withoutPosition(shown)} (${last} ✓)` : withoutPosition(shown)];
    }
    const gone = parts.filter((p) => !find(p));
    return gone.length === parts.length ? [withoutPosition(shown)] : gone;
  });
  marks.sort((a, b) => a.from - b.from || b.to - a.to);
  return { missing, marks: marks.filter((m, i) => i === 0 || m.from >= Math.max(...marks.slice(0, i).map((x) => x.to))) };
}

/** Pure: the words of the proof with the names in them marked. */
export function markedText(proof: string, marks: Shown['marks']): Array<{ text: string; hit: boolean }> {
  const out: Array<{ text: string; hit: boolean }> = [];
  let at = 0;
  for (const m of marks) {
    if (m.from > at) out.push({ text: proof.slice(at, m.from), hit: false });
    out.push({ text: proof.slice(m.from, m.to), hit: true });
    at = m.to;
  }
  if (at < proof.length) out.push({ text: proof.slice(at), hit: false });
  return out;
}
