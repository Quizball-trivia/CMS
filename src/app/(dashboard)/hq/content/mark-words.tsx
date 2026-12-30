import { marksDo, onlyNote, type Marked } from './mark-does';

/** Over the buttons Good and Bad, where neither takes anything out. */
export function NoteOnly(m: Marked) {
  if (!onlyNote(m)) return null;
  return <p className="mt-2.5 text-[13px] leading-snug text-slate-600"><b className="font-semibold text-slate-900">Only a note to the team and the agents.</b> {m.waits ? `This ${m.word} can still go into the game.` : `This ${m.word} stays in the game.`}</p>;
}

/** Under the buttons Good and Bad: what happens when you press one. */
export function MarkWords(m: Marked) {
  const { good, bad } = marksDo(m);
  // Said over the buttons already (NoteOnly).
  if (onlyNote(m)) return null;
  return (
    <p className="mt-2 text-[13px] leading-snug text-slate-700"><b className="font-semibold text-emerald-800">Good:</b> {good} <b className="font-semibold text-red-700">Bad:</b> {bad}</p>
  );
}
