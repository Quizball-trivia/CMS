'use client';

import { useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, ChevronRight, Loader2, RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useHarnessAgentsLatest, useHarnessMade } from '@/hooks';
import { formatRelative, formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import { questionsService } from '@/services';
import type { HarnessAgentOutput, HarnessFlow, HarnessGameLineDetail, HarnessShelfItem } from '@/types';
import { errorMessage } from '../hq-ui';
import { cardId, doingText } from './agent-panel';
import { worksFor, type Worker } from './agents-team';
import { boardOf, ItemCard } from './each-game';
import { useFocusBack } from './focus-back';
import { Fold } from './fold';
import { rowSays } from './made';
import { verdictWord, whoMade, whoOf } from './mark-does';
import { MarkWords } from './mark-words';
import { MarkItem } from './marks';
import { some, writtenWord } from './numbers';
import { listed, playName } from './play';
import { sayMatch } from './say-match';
import { FixBadge, ToneMark } from './top';
import { comesBack } from './trouble';
import { lightOf, placeOf, waitsForYes, WAY, type Light, type Place, type WayKey, type WayStep } from './way-plan';
import { whoFixes } from './who-fixes';

// The picture "from source to player": six steps in a row (one under the other on a phone). A step opens under itself:
// who does it, each with its switch, and what they did last. The counting is in way-plan.ts.

const ON_WHITE: Record<Light | 'warn', { dot: string; ink: string }> = {
  working: { dot: 'h-2 w-2 rounded-full bg-emerald-600 ring-4 ring-emerald-600/25', ink: 'text-emerald-800' },
  fine: { dot: 'h-2 w-2 rounded-full bg-emerald-600', ink: 'text-slate-600' },
  warn: { dot: 'h-2 w-2 rounded-full bg-orange-500', ink: 'text-orange-700 font-medium' },
  needs: { dot: 'h-2 w-2 rounded-full bg-red-600', ink: 'text-red-700 font-semibold' },
  off: { dot: 'h-2 w-2 rounded-full border border-slate-500 bg-white', ink: 'text-slate-600' },
};
const WORD: Record<Light | 'warn', string> = { working: 'At work now', fine: 'Runs', warn: 'Out of date', needs: 'Broken', off: 'Off' };
export const LightDot = ({ light }: { light: Light | 'warn'; dark?: boolean }) => <span className={cn('inline-block shrink-0', ON_WHITE[light].dot)} role="img" aria-label={WORD[light]} />;

/** Pure: why a program broke off, without the words of the machine. */
export const faultText = (text: string): string => text.replace(/^(Stopped|Failed):\s*/i, '').replace(/^exit-code, code (\d+)$/i, 'it ended with an error (code $1)');
/** Pure: one line on what somebody does now, or did last. */
export function lineOf(w: Worker, games: HarnessFlow['games'], ago: (iso: string) => string): string {
  if (w.now[0]) return `${w.agent ? doingText(w.now[0], games) : 'Running'}${w.now.length > 1 ? `, and ${w.now.length - 1} more` : ''}`;
  if (comesBack(w) && w.state === 'failed') return 'Its AI account is used up. It goes on by itself';
  // Why stands in its window: a code of the machine helps nobody here.
  if (w.state === 'failed') return `Broken: its last try failed${w.lastAt ? ` ${ago(w.lastAt)}` : ''}`;
  if (waitsForYes(w)) return 'Ready to turn on. Needs approval';
  if (w.state === 'off') return w.detail || 'Switched off';
  if (w.state === 'hand') return 'Works only when a person starts it';
  if (w.state === 'unknown') return 'It does not tell HQ how it went';
  if (/solved it$|Nothing to do now\./.test(w.detail)) return w.detail;
  const failedText = w.failed > 0 ? `${w.failed.toLocaleString('en-US')} failed and ${w.failed === 1 ? 'is' : 'are'} tried again` : '';
  // Question Maker's rolling 24h tally differs from Kick Off's one daily number; its full counts stay in its panel, while failed tries still show here.
  const did = w.id === 'question-maker' ? '' : w.made.slice(0, 2).map((m) => `${m.n.toLocaleString('en-US')} ${m.word}`).join(', ');
  if (did) return [`${did} in 24 hours`, failedText].filter(Boolean).join('. ');
  if (failedText) return [w.lastAt ? `Last worked ${ago(w.lastAt)}` : '', failedText].filter(Boolean).join('. ');
  // What a program wrote into its log stands in its window: its numbers are counted in another way than those here.
  return w.lastAt ? `Last worked ${ago(w.lastAt)}` : 'Has not worked yet';
}

/** Pure: who thinks with AI and who follows fixed rules. Which AI stands in the agent's own window. */
export const kindOf = (w: Pick<Worker, 'agent' | 'brand'>): string => (w.agent ? 'Agent' : w.brand === 'none' ? 'Program' : 'Program that uses AI');
/** One agent or program: its light, what it is for, what it did, and its switch. The row opens it. */
export function WorkerRow({ w, games, ago, now, onOpen, wide }: { w: Worker; games: HarnessFlow['games']; ago: (iso: string) => string; now?: number; onOpen: (id: string) => void; /** What it did stands beside it where there is room. */ wide?: boolean; }) {
  const light = lightOf(w);
  const fixMark = light === 'needs' ? whoFixes(`${w.id} ${w.name} ${w.detail} ${w.failing ?? ''}`, now) : waitsForYes(w) ? { owner: 'you' as const, label: 'You' as const, note: '' } : null;
  return (
    <li className={cn('relative grid grid-cols-[0.625rem_minmax(0,1fr)] items-start gap-x-3 px-4 py-3 hover:bg-slate-50', wide && 'lg:grid-cols-[0.625rem_minmax(0,6fr)_minmax(0,5fr)]', light === 'needs' && 'bg-red-50/60 hover:bg-red-50')}>
      <span className="flex h-5 items-center"><LightDot light={light} /></span>
      <div className="min-w-0">
        <button type="button" id={cardId(w.id)} onClick={() => onOpen(w.id)} className="block rounded text-left text-sm font-semibold leading-5 text-slate-950 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand">{w.name}</button>
        <p className="text-[13px] leading-snug text-slate-700"><span className="text-slate-600">{(() => { const scope = worksFor(w, games); return `${wide ? kindOf(w) : 'Works'} for ${scope}${/[?.!]$/.test(scope) ? ' ' : '. '}`; })()}</span>{w.does}</p>
      </div>
      <div className={cn('col-start-2 text-[13px] leading-5 tabular-nums [overflow-wrap:anywhere]', wide && 'lg:col-start-3', ON_WHITE[light].ink)}>
        <p>{light === 'working' && <b className="font-semibold">Now: </b>}{light === 'working' ? lineOf(w, games, ago).replace(/^./, (c) => c.toLowerCase()) : lineOf(w, games, ago)}</p>
        {fixMark && <FixBadge mark={fixMark} className="mt-1" />}
      </div>
    </li>
  );
}

/** The same in one line: the name, and what it does now or did last. */
export function WorkerLine({ w, games, ago, now, onOpen, hideYou = false }: Omit<Parameters<typeof WorkerRow>[0], 'wide'> & { hideYou?: boolean }) {
  const light = lightOf(w);
  const fixMark = light === 'needs' ? whoFixes(`${w.id} ${w.name} ${w.detail} ${w.failing ?? ''}`, now) : !hideYou && waitsForYes(w) ? { owner: 'you' as const, label: 'You' as const, note: '' } : null;
  return (
    <li className={cn('relative grid min-h-11 grid-cols-[0.625rem_minmax(0,1fr)_1rem] items-center gap-x-3 gap-y-1 px-4 py-2 hover:bg-slate-50 sm:grid-cols-[0.625rem_15rem_minmax(0,1fr)_1rem]', light === 'needs' && 'bg-red-50/60 hover:bg-red-50')}>
      <LightDot light={light} />
      <button type="button" id={cardId(w.id)} onClick={() => onOpen(w.id)} className="min-w-0 rounded text-left text-sm font-semibold text-slate-950 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand">{w.name}</button>
      <span className={cn('min-w-0 text-[13px] tabular-nums max-sm:col-start-2', ON_WHITE[light].ink)}>
        <span className="block max-sm:line-clamp-3 sm:truncate">{lineOf(w, games, ago)}</span>
        {fixMark && <FixBadge mark={fixMark} className="mt-1" />}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 max-sm:col-start-3 max-sm:row-start-1 max-sm:row-span-2" aria-hidden />
    </li>
  );
}

const SHOWN = 3;
const FOLD = 'flex min-h-11 w-full items-center gap-1.5 border-t border-slate-100 px-4 text-left text-[13px] hover:bg-slate-50 hover:text-slate-950 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand';
const APART: ReadonlyArray<{ key: Place; says: (v: number) => string }> = [
  { key: 'yes', says: (v) => `${v} built, ${v === 1 ? 'waits' : 'wait'} for your yes` }, { key: 'off', says: (v) => `${v} switched off` },
  { key: 'hand', says: (v) => `${v} started by a person` }, { key: 'silent', says: (v) => `${v} that ${v === 1 ? 'does' : 'do'} not tell HQ how it went` },
];
/** The first few who work by themselves; everybody else behind one line. Who needs a person or is at work is never hidden. */
export function WorkerList({ workers: everyone, first = SHOWN, ...row }: { workers: readonly Worker[]; first?: number } & Omit<Parameters<typeof WorkerRow>[0], 'w'>) {
  const [all, setAll] = useState(false);
  const self = everyone.filter((w) => placeOf(w) === 'self');
  const apart = APART.map((a) => ({ ...a, mine: everyone.filter((w) => placeOf(w) === a.key) })).filter((a) => a.mine.length > 0);
  const most = Math.max(first, self.filter((w) => ['needs', 'working'].includes(lightOf(w))).length);
  const others = everyone.length - Math.min(most, self.length);
  const rows = (list: readonly Worker[]) => list.length > 0 && <ul className="divide-y divide-slate-100">{list.map((w) => <WorkerRow key={w.id} w={w} {...row} />)}</ul>;
  return (
    <>
      {rows(all || others < 2 ? self : self.slice(0, most))}
      {(all || others < 2) && apart.map((a) => <div key={a.key} className="border-t border-slate-100"><p className="px-4 pt-3 text-[13px] font-semibold text-slate-600">{a.says(a.mine.length)}</p>{rows(a.mine)}</div>)}
      {others > 1 && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={cn(FOLD, 'font-medium text-slate-700')}>
          {all ? 'Show fewer' : `Show the other ${others}`}<ChevronDown className={cn('h-4 w-4 transition-transform', all && 'rotate-180')} aria-hidden />
        </button>
      )}
    </>
  );
}

export interface Work { id: string; at: string; title: string; verdict: string; tone: HarnessAgentOutput['tone']; why: string; item: HarnessShelfItem | null; game: string | null; shelf: string | null; by: string; /** What it is: "question", "board". */ word: string; /** Said over it, when the page is not about one game. */ gameName?: string }
const CHIP: Record<Work['tone'], string> = { good: 'bg-emerald-50 text-emerald-800', warn: 'bg-slate-100 text-slate-800', bad: 'bg-slate-200/80 text-slate-900', plain: 'bg-slate-100 text-slate-700' };

/** Pure: what a person asks about a question: who wrote it, who checked it, since when, and what kind it is. */
export function factsOf({ item, at, by }: Pick<Work, 'item' | 'at' | 'by'>): Array<readonly [string, string]> {
  if (!item) return [];
  const { wrote, checked } = whoMade({ writer: item.writer, checkers: item.checkers, madeBy: item.madeBy || by });
  const day = item.tags.map((t) => /^in the game of (.+)$/.exec(t)?.[1]).find(Boolean) ?? '';
  // Written first, checked last: a puzzle is ready at the end of it.
  const when = day ? at || item.madeAt : item.madeAt ?? at;
  const tags = item.tags.filter((t) => !t.startsWith('in the game of '));
  const isLevel = (t: string) => /^(very )?(easy|medium|hard)$/i.test(t);
  return ([['Who wrote it', wrote], ['Who checked it', boardOf(item) && !item.checkers?.length ? 'Programs, by the rules of the game' : checked], [day ? 'Ready since' : item.live ? 'In the game since' : 'Made', when ? formatTbilisi(when) : ''], ['Players get it', day && `On ${day}`], ['Difficulty', tags.filter(isLevel).join(', ').replace(/^[a-z]/, (c) => c.toUpperCase())], ['Category', tags.filter((t) => !isLevel(t)).join(', ')]] as const).filter(([, text]) => text !== '');
}

/** A question in a window in the middle: its answer, and what was said about it. */
export function WorkWindow({ work, place, onBack, onNext, onClose }: { work: Work | null; /** "3 of 45" */ place?: string; onBack?: () => void; onNext?: () => void; onClose: () => void }) {
  const [last, setLast] = useState<Work | null>(null);
  if (work && work !== last) setLast(work);
  const w = work ?? last;
  const [removedMap, setRemovedMap] = useState<ReadonlyMap<string, 'published' | 'draft'>>(() => new Map());
  const [removing, setRemoving] = useState(false);
  const focusBack = useFocusBack();
  const bankId = w?.shelf === 'bank' && w.item?.id ? w.item.id : null;
  const isRemovedHere = Boolean(bankId && removedMap.has(bankId));
  const canTakeOut = Boolean(bankId && w?.item?.live);
  const takeOut = async () => {
    if (!bankId || removing) return;
    setRemoving(true);
    try {
      await questionsService.updateStatus(bankId, { status: 'archived' });
      setRemovedMap((m) => new Map(m).set(bankId, 'published'));
      toast.success('Taken out of the game');
    } catch (e) {
      toast.error(errorMessage(e, 'Could not take this question out of the game'));
    } finally {
      setRemoving(false);
    }
  };
  const undoTakeOut = async () => {
    if (!bankId || removing) return;
    const prev = removedMap.get(bankId);
    if (!prev) return;
    setRemoving(true);
    try {
      await questionsService.updateStatus(bankId, { status: prev });
      setRemovedMap((m) => { const next = new Map(m); next.delete(bankId); return next; });
      toast.success('Put back');
    } catch (e) {
      toast.error(errorMessage(e, 'Could not put this question back'));
    } finally {
      setRemoving(false);
    }
  };
  return (
    <Dialog open={work !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent {...focusBack} className="max-h-[94dvh] gap-0 overflow-y-auto sm:max-h-[84dvh] bg-white p-0 sm:max-w-2xl">
        {w && (
          <>
            <div className="border-b border-slate-200 px-4 py-3 pr-12">
              <DialogTitle className="font-display text-lg font-semibold text-slate-950">{[w.gameName, isRemovedHere ? 'Taken out' : w.verdict].filter(Boolean).join(': ')}</DialogTitle>
              <DialogDescription className={cn('text-[13px] text-slate-700', !w.why && 'sr-only')}>{w.why ? `${w.by}: ${w.why}` : `Who made this ${w.word}, and what Good and Bad do`}</DialogDescription>
            </div>
            {w.item && (
              <ul key={w.id}>
                <ItemCard item={w.item} facts={factsOf(w)}>
                  <div className="flex flex-wrap items-center gap-2">
                    {w.game && w.shelf && <div className="[&>div]:mt-0"><MarkItem game={w.game} shelf={w.shelf} item={w.item} maker={w.by} /></div>}
                    {canTakeOut && !isRemovedHere && (
                      <button
                        type="button"
                        disabled={removing}
                        onClick={() => void takeOut()}
                        className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 text-[12px] font-semibold text-red-700 hover:border-red-400 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-brand"
                      >
                        {removing ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Trash2 className="h-3.5 w-3.5" aria-hidden />}
                        Take it out of the game
                      </button>
                    )}
                    {isRemovedHere && (
                      <span className="inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[12px] font-medium text-amber-950">
                        Taken out of the game.
                        <button type="button" disabled={removing} onClick={() => void undoTakeOut()} className="inline-flex items-center gap-1 font-semibold underline hover:text-slate-950">
                          <RotateCcw className="h-3 w-3" aria-hidden />Undo
                        </button>
                      </span>
                    )}
                  </div>
                  {w.item.marks && w.game && w.shelf && (canTakeOut ? <p className="mt-2 text-[12.5px] leading-snug text-slate-600">Good: make more like this. Bad: avoid this style. Take it out: removes it now.</p> : <MarkWords game={w.game} shelf={w.shelf} word={w.word} madeBy={w.item.madeBy || w.by} number={!w.item.lines.some((l) => l.mark === 'wrong')} />)}
                </ItemCard>
              </ul>
            )}
            {place && (
              <div className="sticky bottom-0 flex items-center justify-between border-t border-slate-200 bg-white px-4 py-2.5">
                <Button variant="outline" size="sm" className="h-9" disabled={!onBack} onClick={onBack}><ArrowLeft className="h-4 w-4" aria-hidden />Previous</Button>
                <span className="text-[13px] tabular-nums text-slate-600">{place}</span>
                <Button variant="outline" size="sm" className="h-9" disabled={!onNext} onClick={onNext}>Next<ArrowRight className="h-4 w-4" aria-hidden /></Button>
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Pure: what to call one thing out of a game. */
const wordOf = (item: HarnessShelfItem, game: string | null): string => (boardOf(item) ? 'board' : game && writtenWord(game, 1) !== 'question' ? writtenWord(game, 1) : item.lines.some((l) => l.mark === 'wrong') ? 'question' : 'puzzle');
const LAST = 3;
/** Kick Off's questions are filed under its old key too. */
const sameGame = (a: string | null, b: string) => a === b || (a === 'ranked' && b === 'zone-match');

function LastWork({ step, game, games, ago }: { step: WayStep; game: HarnessGameLineDetail | null; games: HarnessFlow['games']; ago: (iso: string) => string }) {
  const [open, setOpen] = useState<Work | null>(null);
  const agents = step.workers.filter((w) => w.agent).slice(0, 4);
  const { outputs, pending } = useHarnessAgentsLatest(agents.map((w) => w.id));
  const inGame = step.key === 'game';
  // Where a question stands is read off the question itself, so this never says another thing than the page of questions.
  const made = useHarnessMade({}).data?.pages.flatMap((p) => p.items);
  const stands = (id: string) => { const i = made?.find((x) => x.id.replace(/^\w+:/, '') === id); return i && rowSays(i); };
  const live = useHarnessMade({ state: 'live', ...(game && { game: game.key }) });
  const nameOf = (id: string) => step.workers.find((w) => w.id === id)?.name ?? '';
  const byAgents = outputs.filter((o) => !game || sameGame(o.game, game.key)).map((o): Work => ({ id: `${o.agent}:${o.id}`, at: o.at, title: o.item.title, verdict: stands(o.item.id) ?? verdictWord(o.verdict), tone: o.tone, why: o.why, item: o.item, game: o.game, shelf: o.shelf, by: nameOf(o.agent), word: wordOf(o.item, o.game), gameName: !game && o.game ? playName({ key: o.game, name: games.find((g) => g.key === o.game)?.name ?? '' }) : undefined }));
  const newest = inGame
    ? (live.data?.pages[0]?.items ?? []).map((i): Work => ({ id: i.id, at: i.at, title: i.item.title, verdict: rowSays(i), tone: 'good', why: '', item: { ...i.item, ...whoOf(i.steps) }, game: i.game, shelf: i.shelf, by: i.item.madeBy || i.gameName, word: wordOf(i.item, i.game), gameName: playName({ key: i.game, name: i.gameName }) }))
    : [];
  const stored = inGame && newest.length === 0 ? (game?.first?.page.items ?? []).filter((i) => i.live).map((i): Work => ({ id: i.id, at: i.madeAt ?? '', title: i.title, verdict: 'In the game', tone: 'good', why: '', item: i, game: game!.key, shelf: i.shelf ?? game!.first!.shelf, by: i.madeBy, word: wordOf(i, game!.key) })) : [];
  const byTime = byAgents.sort((a, b) => b.at.localeCompare(a.at)).filter((x, i, all) => all.findIndex((y) => y.by === x.by && y.title === x.title) === i);
  // One can hand in twenty at the same minute: the newest of each comes in before the second of anybody.
  const isFirst = (x: Work) => byTime.find((y) => y.by === x.by) === x;
  // One of each game first, so that one long day does not fill the list.
  const own = [...newest.filter((x, i) => newest.findIndex((y) => y.game === x.game) === i), ...newest.filter((x, i) => newest.findIndex((y) => y.game === x.game) !== i)];
  const list = inGame ? [...own, ...stored] : [...byTime.filter(isFirst), ...byTime.filter((x) => !isFirst(x))].slice(0, LAST).sort((a, b) => b.at.localeCompare(a.at));
  if (pending && list.length === 0) return <p className="flex min-h-40 items-center gap-2 px-4 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />Loading its last work…</p>;
  if (list.length === 0) {
    const last = step.workers.filter((w) => w.program && w.lastAt).sort((a, b) => b.lastAt!.localeCompare(a.lastAt!))[0];
    return <p className="px-4 py-3 text-sm text-slate-700">{last ? `${last.name} worked last, ${ago(last.lastAt!)}. What a program did stands in its own window: press its name.` : 'Nothing to show yet.'}</p>;
  }
  return (
    <>
      <ul className="divide-y divide-slate-100">
        {list.slice(0, LAST).map((x) => (
          <li key={x.id} className={cn('relative px-4 py-2.5', x.item && 'pr-10 hover:bg-slate-50')}>
            {x.item && <ChevronRight className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />}
            <p className="flex flex-wrap items-center gap-x-2 text-[12px] text-slate-600">
              <span className={cn('rounded px-1.5 py-0.5 font-semibold', CHIP[x.tone])}>{x.verdict}</span>
              <span>{[x.gameName, x.by !== x.gameName && x.by, x.at && ago(x.at)].filter(Boolean).join(', ')}</span>
            </p>
            {x.item ? <button type="button" onClick={() => setOpen(x)} className="mt-1 line-clamp-2 rounded text-left text-sm leading-snug text-slate-950 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand">{sayMatch(x.title)}</button>
              : <p className="mt-1 line-clamp-2 text-sm leading-snug text-slate-900">{sayMatch(x.title)}</p>}
          </li>
        ))}
      </ul>
      <WorkWindow work={open} onClose={() => setOpen(null)} />
    </>
  );
}

/** Pure: is this step all right, and what can a person do here. */
export function stepStands(s: Pick<WayStep, 'key' | 'light' | 'says' | 'workers' | 'number' | 'words' | 'behind'>): Array<[string, string, Light?]> {
  const broken = s.workers.filter((w) => lightOf(w) === 'needs').length;
  const yes = s.workers.filter(waitsForYes).length;
  const all = some(s.workers.length, 'tool');
  const off = s.workers.filter((w) => placeOf(w) === 'off').length;
  const good = s.behind ? 'Mostly.' : s.key === 'game' ? `Yes. ${[s.number, s.words].filter(Boolean).join(' ')}. ${s.says}.` : s.workers.length === 0 ? `Yes. ${s.says}.` : `All ${s.workers.length} ${s.workers.length === 1 ? 'tool is' : 'tools are'} working.${off ? ` ${off} switched off.` : ''}`;
  return [
    ['Status', s.light === 'needs' ? (broken > 0 ? `${broken} of ${all} ${broken === 1 ? 'is' : 'are'} broken.` : `${s.says}.`) : s.light === 'off' ? `${s.says}.` : good, s.light],
    ...(broken + yes > 0 ? [['For you', broken > 0 ? 'Press the red name and read why.' : `Review ${some(yes, 'new automatic tool')}: ${listed(s.workers.filter(waitsForYes).map((w) => w.name))}.`] as [string, string]] : []),
  ];
}

export interface WayProps {
  steps: readonly WayStep[];
  /** Null: all games together. */
  game: HarnessGameLineDetail | null;
  open: WayKey | null;
  onStep: (key: WayKey | null) => void;
  games: HarnessFlow['games'];
  now: number;
  onWorker: (id: string) => void;
  /** The way on from the step "In the game". */
  onQuestions: () => void;
  /** To the jobs of the football database. */
  onFacts?: () => void;
  /** Over the steps. */
  children?: ReactNode;
}

export function Way({ steps, game, open, onStep, games, now, onWorker, onQuestions, onFacts, children }: WayProps) {
  const ago = (iso: string) => formatRelative(iso, now);
  const at = steps.findIndex((s) => s.key === open);
  return (
    <section className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 sm:p-5" aria-label="From source to player">
      {children}
      <ol className="grid gap-x-5 gap-y-2 xl:grid-cols-6">
        {steps.map((s, i) => {
          const on = s.key === open;
          const first = s.workers.some((w) => lightOf(w) === 'needs') ? undefined : s.workers.find(waitsForYes);
          const cardLight: Light | 'warn' = s.behind && s.light !== 'needs' ? 'warn' : s.light;
          const cardStatus = s.behind && s.light !== 'needs' ? `Out of date · ${s.says}` : s.says;
          return [
            <li key={s.key} className="relative min-w-0 xl:row-start-1">
              <button
                type="button" aria-expanded={on} onClick={() => onStep(on ? null : s.key)}
                className={cn('grid h-full w-full grid-cols-[minmax(0,1fr)_auto] content-start items-center gap-x-3 rounded-xl border bg-white px-3.5 py-3 text-left transition-colors hover:border-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand xl:flex xl:flex-col xl:items-stretch',
                  on ? 'border-slate-950 ring-1 ring-slate-950' : cardLight === 'needs' ? 'border-red-300 bg-red-50/30' : cardLight === 'warn' ? 'border-orange-300' : cardLight === 'working' ? 'border-emerald-300' : 'border-slate-200', s.skipped && 'border-dashed')}
              >
                <span className="text-[13px] font-medium text-slate-600 xl:flex xl:items-center xl:justify-between">{s.title}<ChevronDown className={cn('hidden h-4 w-4 shrink-0 text-slate-500 transition-transform xl:block', on && 'rotate-180')} aria-hidden /></span>
                <ChevronDown className={cn('col-start-2 row-start-1 h-4 w-4 shrink-0 text-slate-500 transition-transform xl:hidden', on && 'rotate-180')} aria-hidden />
                <span className="max-xl:col-span-2 leading-5 xl:mt-1.5 xl:block">
                  {s.number !== null && <span className="mr-1.5 font-display text-xl font-semibold leading-7 tabular-nums text-slate-950 xl:mr-0 xl:block xl:text-[1.625rem] xl:leading-8">{s.number}</span>}
                  <span className={cn('text-sm leading-5 text-slate-900', s.number === null && 'xl:text-[15px] xl:font-medium')}>{s.words}</span>
                </span>
                <span className="text-[13px] leading-[1.125rem] text-slate-600 max-xl:col-span-2 xl:mt-1 xl:block xl:flex-1">{s.more}</span>
                <span className="flex flex-wrap items-center gap-x-2 text-[13px] max-xl:col-span-2 max-xl:mt-1.5 xl:mt-3 xl:content-start xl:border-t xl:border-slate-100 xl:pt-2.5">
                  <span className="flex items-baseline gap-x-2"><LightDot light={cardLight} /><span className={cn('leading-5', ON_WHITE[cardLight].ink)}>{cardStatus}</span></span>
                </span>
              </button>
              {i < steps.length - 1 && (
                <svg viewBox="0 0 20 12" aria-hidden className="absolute -right-5 top-[3.25rem] hidden h-3 w-5 overflow-visible xl:block">
                  <path d="M3 6H16" fill="none" strokeWidth="1.5" className={cardLight === 'working' ? 'stroke-emerald-600' : 'stroke-slate-300'} />
                  <path d="M12.5 2.5l4 3.5-4 3.5" fill="none" strokeWidth="1.5" className={cardLight === 'working' ? 'stroke-emerald-600' : 'stroke-slate-300'} strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </li>,
            on && (
              <li key="detail" className="relative min-w-0 rounded-xl border border-slate-200 bg-white text-slate-950 shadow-sm xl:col-span-full xl:row-start-2 xl:mt-2">
                <span aria-hidden className="absolute -top-1.5 hidden h-3 w-3 rotate-45 border-l border-t border-slate-200 bg-white xl:block" style={{ left: `calc(${((at + 0.5) / steps.length) * 100}% - 6px)` }} />
                <dl className="grid gap-x-4 gap-y-1.5 border-b border-slate-200 px-4 py-3 text-sm leading-snug text-slate-800 sm:grid-cols-[9.5rem_minmax(0,1fr)]">
                  <dt className="font-semibold text-slate-950 max-sm:-mb-1">What happens here</dt><dd>{s.skipped ? `Nothing. ${s.says}: every language shows the same.` : WAY[i]!.note}</dd>
                  {!s.skipped && stepStands(s).map(([label, text, light]) => [<dt key={label} className="font-semibold text-slate-950 max-sm:-mb-1 max-sm:mt-1">{label}</dt>, <dd key={`${label}-text`} className={cn(light && 'flex gap-2.5', light === 'needs' && 'font-semibold text-red-700')}>{light && (s.behind && light !== 'needs' ? <ToneMark tone="soon" /> : <span className="mt-1.5 flex h-2 shrink-0 items-center"><LightDot light={light} /></span>)}<span>{text}{light && s.key === 'source' && s.note && <> {s.note}{onFacts && <> <button type="button" onClick={onFacts} className="rounded font-medium text-slate-950 underline decoration-slate-400 underline-offset-4 hover:decoration-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">See which</button></>}</>}{label === 'For you' && first && <> <button type="button" onClick={() => onWorker(first.id)} className="rounded font-medium text-slate-950 underline decoration-slate-400 underline-offset-4 hover:decoration-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Review tool</button></>}</span></dd>])}
                </dl>
                {s.note && s.key !== 'source' && <p className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-800">{s.note}</p>}
                {!s.skipped && s.key !== 'game' && (
                  <>
                    {s.workers.length > 0 && <h3 className="px-4 pt-3 text-sm font-semibold text-slate-950">Who does it ({s.workers.length})</h3>}
                    {s.workers.length ? <WorkerList workers={s.workers} games={games} ago={ago} onOpen={onWorker} wide /> : <p className="px-4 py-3 text-sm text-slate-700">{s.says}. No tool of HQ works here.</p>}
                    {s.workers.length > 0 && <div className="border-t border-slate-200"><Fold flat title="What they did last" says="The newest three, and where each one is now"><LastWork step={s} game={game} games={games} ago={ago} /></Fold></div>}
                  </>
                )}
                {s.key === 'game' && (
                  <>
                    <h3 className="px-4 pt-3 text-[13px] font-semibold text-slate-600">{game ? 'The newest' : 'The newest that passed'}</h3>
                    <LastWork step={s} game={game} games={games} ago={ago} />
                    <button type="button" onClick={onQuestions} className="flex min-h-11 w-full items-center gap-1.5 border-t border-slate-100 px-4 text-sm font-medium text-slate-950 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">Read all of them<ArrowRight className="h-4 w-4" aria-hidden /></button>
                  </>
                )}
              </li>
            ),
          ];
        })}
      </ol>
    </section>
  );
}
