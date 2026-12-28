import { marksDo, type Marked } from './mark-does';

/** Under the buttons Good and Bad: what happens when you press one. */
export function MarkWords(m: Marked) {
  const { good, bad } = marksDo(m);
  return (
    <p className="mt-2 text-[13px] leading-snug text-slate-700"><b className="font-semibold text-emerald-800">Good:</b> {good} <b className="font-semibold text-red-700">Bad:</b> {bad}</p>
  );
}
