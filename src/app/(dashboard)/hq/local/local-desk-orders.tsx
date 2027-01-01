'use client';

import { Fragment, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Panel } from '../hq-ui';
import { ToneMark, type Tone } from '../content/top';
import { GAME_LABELS, LEVEL_LABELS, LIVE_WORDS, countryName } from './local-desk.copy';
import { DECLINE_REASONS, knownIdeas, ORDERS_COPY, refusedList } from './local-desk-orders.copy';
import type { DeskCampaignIdea, DeskIdea, DeskTopicIdea, DeskLang, DeskLevel, DeskOrderHandlers, LocalDeskData, OrderStage } from './local-desk.types';

const LEVELS: readonly DeskLevel[] = ['mixed', 'easy', 'medium', 'hard'];
const FIELD = 'h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-slate-950 focus:outline-none disabled:opacity-50';
const TONE: Record<OrderStage, Tone> = { waiting: 'off', making: 'soon', done: 'good', short: 'soon', nothing: 'bad', trouble: 'bad', cancelled: 'off' };

/**
 * The keys of orders that were sent and whose answers have not come, one entry each, by editor. They stay, in the browser too,
 * until the server has said what became of that very press: a list without the order says nothing. Other tabs have theirs
 * beside these: nobody writes over anybody's. With each stands what was ordered, so that a person knows which one it is.
 */
const PRESS = 'quizball_desk_press:';
const readPresses = (editor: string): string[] => {
  try {
    const of = `${PRESS}${editor}:`;
    return Array.from({ length: window.localStorage.length }, (_, i) => window.localStorage.key(i) ?? '').filter((k) => k.startsWith(of)).map((k) => k.slice(of.length)).sort();
  } catch { return []; }
};
interface Sent { market: string; count: number; difficulty: DeskLevel; topic: string }
const sentWith = (editor: string, key: string): Sent | null => {
  try {
    const said = JSON.parse(window.localStorage.getItem(`${PRESS}${editor}:${key}`) ?? '') as Partial<Sent> | null;
    return said && typeof said === 'object' && typeof said.market === 'string' && typeof said.count === 'number' && LEVELS.includes(said.difficulty as DeskLevel) ? { market: said.market, count: said.count, difficulty: said.difficulty as DeskLevel, topic: String(said.topic ?? '') } : null;
  } catch { return null; }
};
const keepPress = (editor: string, key: string, what: Sent) => { try { window.localStorage.setItem(`${PRESS}${editor}:${key}`, JSON.stringify(what)); } catch { /* no storage here */ } };
const dropPress = (editor: string, key: string) => { try { window.localStorage.removeItem(`${PRESS}${editor}:${key}`); } catch { /* no storage here */ } };
/** The answers by which the server says that it did nothing. Any other failure leaves it open. */
const REFUSED = new Set([400, 401, 403, 404, 409, 422]);

interface Notice { bad: boolean; text: Record<DeskLang, string>; declined?: string }

/** The morning's ideas, an order of one's own, and what became of the orders. Everything shown is the server's last answer. */
export function DeskOrders({ data, lang, busy, onBusy, onCreateOrder, onAskPress, onGiveUpPress, onCancelOrder, onConfirmIdea, onDeclineIdea, onStopCampaign, onStopTopic, onRefresh }: DeskOrderHandlers & {
  data: LocalDeskData; lang: DeskLang; busy: boolean; onBusy: (busy: boolean) => void; onRefresh?: () => Promise<unknown> | void;
}) {
  const t = ORDERS_COPY[lang];
  const ideas = knownIdeas(data.ideas);
  const makers = data.makers ?? [];
  const [notice, setNotice] = useState<Notice | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [changing, setChanging] = useState<string | null>(null);
  const [change, setChange] = useState<{ count: number; difficulty: DeskLevel; note: string }>({ count: 3, difficulty: 'mixed', note: '' });
  const [stopping, setStopping] = useState<string | null>(null);
  const [country, setCountry] = useState(data.selectedCountry);
  const [count, setCount] = useState(3);
  const [level, setLevel] = useState<DeskLevel>('easy');
  const [topic, setTopic] = useState('');
  const [note, setNote] = useState('');
  const editor = data.editorId ?? '';
  const [presses, setPresses] = useState<readonly string[]>(() => readPresses(editor));
  const keep = (key: string, what: Sent) => { keepPress(editor, key, what); setPresses((all) => [...all.filter((k) => k !== key), key]); };
  const drop = (key: string) => { dropPress(editor, key); setPresses((all) => all.filter((k) => k !== key)); };

  const both = (key: 'accepted' | 'declined' | 'thanks' | 'failed' | 'gone' | 'unsure' | 'onItsWay' | 'saved' | 'notSaved' | 'readAgain' | 'topicAccepted') => ({ en: ORDERS_COPY.en[key], ka: ORDERS_COPY.ka[key] });
  /** Where a question goes when it has passed every check: to players, or to a person first. */
  const ordered = (market: string) => (data.countries.find((c) => c.code === market)?.gate === 'spot_check' ? { en: LIVE_WORDS.en.accepted, ka: LIVE_WORDS.ka.accepted } : both('accepted'));
  // A field keeps its focus while the page reads itself again.
  const saving = working !== null;
  /**
   * Looks for each of these presses, or gives them up, and that only on a click. An order or a press given up ends one; one that
   * the server does not know yet stays: this or another tab may still be sending it.
   */
  const askPresses = async (keys: readonly string[], ask = onAskPress) => {
    let found = 0;
    let silent = 0;
    let onItsWay = 0;
    for (const key of keys) {
      try {
        const { order: made, givenUp } = await ask(key);
        if (!made && !givenUp) { onItsWay += 1; continue; }
        drop(key);
        if (made) found += 1;
      } catch {
        silent += 1;
      }
    }
    if (found) { setTopic(''); setNote(''); await onRefresh?.(); }
    setNotice(silent ? { bad: true, text: both('unsure') } : onItsWay ? { bad: true, text: both('onItsWay') } : { bad: !found, text: both(found ? 'saved' : 'notSaved') });
  };
  /** This one and no other. */
  const givePressUp = async (key: string) => {
    if (busy) return;
    setWorking('give-up'); onBusy(true);
    try { await askPresses([key], onGiveUpPress); } finally { setWorking(null); onBusy(false); }
  };
  // Some tab was left with orders still unanswered.
  useEffect(() => {
    if (presses.length) void askPresses(presses);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page is opened
  }, []);
  const run = async (what: string, work: () => Promise<Notice | null>) => {
    if (busy) return;
    setWorking(what); onBusy(true); setNotice(null);
    try {
      setNotice(await work());
    } catch (err) {
      const status = (err as { status?: number } | null)?.status;
      const refused = status !== undefined && REFUSED.has(status);
      if (refused) setNotice({ bad: true, text: both(status === 404 || status === 409 ? 'gone' : 'failed') });
      await onRefresh?.();
      if (!refused) setNotice({ bad: true, text: both('readAgain') });
    } finally {
      setWorking(null); onBusy(false);
    }
  };

  const acceptCampaign = (idea: DeskCampaignIdea) => run(idea.id, async () => { await onConfirmIdea(idea.id, {}); return { bad: false, text: ordered(idea.country) }; });
  const acceptTopic = (idea: DeskTopicIdea) => run(idea.id, async () => { await onConfirmIdea(idea.id, {}); return { bad: false, text: both('topicAccepted') }; });
  const accept = (idea: DeskIdea, changed: boolean) => run(idea.id, async () => {
    await onConfirmIdea(idea.id, changed ? { count: Math.min(change.count, Math.max(1, leftFor(idea.country))), difficulty: change.difficulty, ...(change.note.trim() ? { note: change.note.trim() } : {}) } : {});
    setChanging(null);
    return { bad: false, text: ordered(idea.country) };
  });
  const decline = (id: string, reason?: string) => run(id, async () => {
    await onDeclineIdea(id, reason);
    return reason ? { bad: false, text: both('thanks') } : { bad: false, text: both('declined'), declined: id };
  });

  const cap = data.nightlyCap;
  const leftFor = (market: string) => Math.max(0, Math.min(cap.remainingTotal, cap.maxPerGameCountry - (cap.usedByGameCountry[`moneyDrop:${market}`] ?? 0)));
  const left = leftFor(country);
  const need = data.needs.find((n) => n.country === country && n.game === 'moneyDrop');
  const order = async () => {
    if (busy || presses.length) return;
    // Another tab may have lost an answer since this one was opened.
    const theirs = readPresses(editor);
    if (theirs.length) { setPresses(theirs); setNotice({ bad: true, text: both('unsure') }); return; }
    const key = crypto.randomUUID();
    setWorking('order'); onBusy(true); setNotice(null); keep(key, { market: country, count: Math.min(count, left), difficulty: level, topic: topic.trim() });
    try {
      await onCreateOrder({ game: 'moneyDrop', market: country, count: Math.min(count, left), difficulty: level, topic: topic.trim(), note: note.trim(), requestKey: key });
      drop(key); setTopic(''); setNote('');
      setNotice({ bad: false, text: ordered(country) });
    } catch (err) {
      const status = (err as { status?: number } | null)?.status;
      if (status !== undefined && REFUSED.has(status)) {
        drop(key);
        setNotice({ bad: true, text: both(status === 404 || status === 409 ? 'gone' : 'failed') });
        await onRefresh?.();
      } else await askPresses([key]);
    } finally {
      setWorking(null); onBusy(false);
    }
  };

  const flag = (code: string) => { const c = data.countries.find((x) => x.code === code); return c ? `${c.flag} ${countryName(c, lang)}` : code.toUpperCase(); };
  // A topic is for everybody who shares a market.
  const marketFlag = (code: string) => (code === 'de' ? `🇩🇪🇦🇹 ${t.germanyAustria}` : flag(code));
  const canOrder = makers.includes('moneyDrop');
  const dayOf = (day: string) => `${day.slice(8)}.${day.slice(5, 7)}.${day.slice(0, 4)}`;
  const spin = (what: string) => (working === what ? <Loader2 className="mr-1.5 h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden /> : null);
  const countSelect = (value: number, set: (n: number) => void, max: number, label: string) => (
    <select aria-label={label} value={Math.min(value, Math.max(1, max))} disabled={saving} onChange={(e) => set(Number(e.target.value))} className={FIELD}>
      {Array.from({ length: Math.max(1, max) }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
    </select>
  );
  const levelSelect = (value: DeskLevel, set: (l: DeskLevel) => void) => (
    <select aria-label={t.level} value={value} disabled={saving} onChange={(e) => set(e.target.value as DeskLevel)} className={FIELD}>
      {LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABELS[l][lang]}</option>)}
    </select>
  );

  return (
    <div className="space-y-4">
      {notice && (
        <div role={notice.bad ? 'alert' : 'status'} className={cn('space-y-2 rounded-xl border px-3.5 py-2.5 text-sm', notice.bad ? 'border-red-200 bg-red-50 text-red-900' : 'border-emerald-200 bg-emerald-50 text-emerald-900')}>
          <p>{notice.text[lang]}</p>
          {presses.length > 0 && !saving && (
            <>
              <ul className="space-y-1">
                {presses.map((key) => {
                  const what = sentWith(editor, key);
                  return (
                    <li key={key} className="flex flex-wrap items-center justify-between gap-x-4 rounded-lg bg-white/70 px-2.5 py-1 text-xs text-slate-900">
                      <span className="min-w-0 break-words">{what ? `${flag(what.market)} · ${t.questions(what.count)} · ${LEVEL_LABELS[what.difficulty][lang]} · ${what.topic || t.noTopic}` : t.someOrder}</span>
                      <button type="button" disabled={busy} onClick={() => void givePressUp(key)} className="min-h-8 font-medium underline underline-offset-2 disabled:opacity-50">{t.giveUp}</button>
                    </li>
                  );
                })}
              </ul>
              <button type="button" disabled={busy} onClick={() => void askPresses(presses)} className="min-h-8 text-xs font-medium underline underline-offset-2 disabled:opacity-50">{t.askAgain}</button>
            </>
          )}
          {notice.declined && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span>{t.whyDeclined}</span>
              {DECLINE_REASONS.map((r) => (
                <button key={r.id} type="button" disabled={busy} onClick={() => void decline(notice.declined!, r.id)} className="min-h-8 rounded-md border border-emerald-300 bg-white px-2.5 font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50">{r[lang]}</button>
              ))}
            </div>
          )}
        </div>
      )}
      {data.canOrder && !canOrder && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-950">{t.helperOff}</p>}

      {data.canOrder && (
        <section aria-label={t.ideasTitle} className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-950">{t.ideasTitle}</h2>
            <p className="text-xs text-slate-600">{t.ideasWait}</p>
          </div>
          {(data.ideasMissing ?? []).length > 0 && (
            <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-950">
              <p className="font-medium">{t.missingTitle}</p>
              <ul className="mt-1 space-y-0.5 text-xs">{data.ideasMissing!.map((m) => <li key={m.country}>{flag(m.country)}: {t.missing[m.why] ?? m.why}</li>)}</ul>
            </div>
          )}
          {ideas.length === 0 && <p className="text-sm text-slate-600">{t.ideasNone}</p>}
          {ideas.map((idea) => {
            if (idea.kind === 'campaign') {
              const all = idea.days.reduce((n, d) => n + d.count, 0);
              // Its days are those of the daily games, which begin at midnight UTC.
              const late = idea.starts <= new Date().toISOString().slice(0, 10);
              return (
                <Panel key={idea.id} className="space-y-3 p-4">
                  <div>
                    <p className="text-xs text-slate-600"><span className="font-semibold text-slate-900">{t.campaign}</span> · {flag(idea.country)} · {t.campaignSpan(all, new Set(idea.days.map((d) => d.day)).size)}</p>
                    <h3 className="mt-1 text-base font-semibold text-slate-950">{idea.title[lang]}</h3>
                    <p className="mt-1 text-sm text-slate-700"><span className="font-medium">{t.whyNow}:</span> {idea.why[lang]}</p>
                    <p className="mt-1 break-words text-xs text-slate-600">{t.eventOn(dayOf(idea.event.day))}, {idea.event.what}{([[idea.event.url, t.page], [idea.event.also, t.secondPage]] as const).map(([url, label]) => url && /^https?:\/\//i.test(url) && <Fragment key={label}> · <a href={url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{label}</a></Fragment>)}</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800">
                    <p className="text-xs text-slate-500">{t.planTitle}</p>
                    <ul className="mt-1 space-y-0.5">{idea.days.map((d) => <li key={`${d.day} ${d.game}`}><span className="font-medium">{dayOf(d.day)}</span> · {GAME_LABELS[d.game][lang]} · {t.questions(d.count)} · {d.topic}</li>)}</ul>
                    <p className="mt-2 text-xs text-slate-500">{t.examples}</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4">{idea.examples.map((ex) => <li key={ex.en}>{ex[lang]}</li>)}</ul>
                  </div>
                  <p className="text-xs text-slate-500">{t.campaignSays}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" disabled={busy || late || cap.remainingTotal < all || idea.days.some((d) => !makers.includes(d.game))} onClick={() => void acceptCampaign(idea)} className="bg-slate-950 text-white hover:bg-slate-800">{spin(idea.id)}{t.accept}</Button>
                    <Button type="button" variant="outline" disabled={busy} onClick={() => void decline(idea.id)}>{t.decline}</Button>
                    {(late || cap.remainingTotal < all) && <span className="text-xs text-slate-600">{late ? t.campaignLate : t.campaignRoom}</span>}
                  </div>
                </Panel>
              );
            }
            if (idea.kind === 'topic') {
              return (
                <Panel key={idea.id} className="space-y-3 p-4">
                  <div className="flex gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a small picture of the game itself */}
                    {/^https:\/\//i.test(idea.imageUrl) && <img src={idea.imageUrl} alt="" className="h-16 w-20 shrink-0 rounded-lg border border-slate-200 object-cover" />}
                    <div className="min-w-0">
                      <p className="text-xs text-slate-600"><span className="font-semibold text-slate-900">{t.kickOff}</span> · {marketFlag(idea.country)}</p>
                      <h3 className="mt-1 text-base font-semibold text-slate-950">{idea.title[lang]}</h3>
                      <p className="mt-1 text-sm text-slate-700"><span className="font-medium">{t.whyNow}:</span> {idea.why[lang]}</p>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600">{idea.back ? t.topicBack : t.topicNew} {t.topicYes(idea.needs.questions)}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" disabled={busy} onClick={() => void acceptTopic(idea)} className="bg-slate-950 text-white hover:bg-slate-800">{spin(idea.id)}{t.accept}</Button>
                    <Button type="button" variant="outline" disabled={busy} onClick={() => void decline(idea.id)}>{t.decline}</Button>
                  </div>
                </Panel>
              );
            }
            const room = leftFor(idea.country);
            return (
              <Panel key={idea.id} className="space-y-3 p-4">
                <div>
                  <p className="text-xs text-slate-600">{flag(idea.country)} · {GAME_LABELS[idea.game][lang]} · {t.questions(idea.count)} · {LEVEL_LABELS[idea.difficulty][lang]}{idea.day < cap.nightDay ? ` · ${t.fromDay(`${idea.day.slice(8)}.${idea.day.slice(5, 7)}.${idea.day.slice(0, 4)}`)}` : ''}</p>
                  <h3 className="mt-1 text-base font-semibold text-slate-950">{idea.title[lang]}</h3>
                  <p className="mt-1 text-sm text-slate-700"><span className="font-medium">{t.whyNow}:</span> {idea.why[lang]}</p>
                  <p className="mt-1 text-xs text-slate-500">{idea.clubs?.length ? `${t.clubs(idea.clubs.join(', '))} · ` : ''}{t.searches(idea.topic)}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800">
                  <p className="text-xs text-slate-500">{t.examples}</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">{idea.examples.map((ex) => <li key={ex.en}>{ex[lang]}</li>)}</ul>
                </div>
                {changing === idea.id && (
                  <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void accept(idea, true); }}>
                    {countSelect(change.count, (n) => setChange((c) => ({ ...c, count: n })), room, t.count)}
                    {levelSelect(change.difficulty, (l) => setChange((c) => ({ ...c, difficulty: l })))}
                    <input aria-label={t.note} placeholder={t.note} maxLength={300} value={change.note} disabled={saving} onChange={(e) => { const said = e.target.value; setChange((c) => ({ ...c, note: said })); }} className={cn(FIELD, 'min-w-48 flex-1')} />
                    <Button type="submit" disabled={busy || !canOrder || room < 1} className="h-10 bg-slate-950 text-white hover:bg-slate-800">{spin(idea.id)}{t.acceptChanged}</Button>
                    <p className="w-full text-xs text-slate-500">{t.noteSays}</p>
                  </form>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" disabled={busy || !canOrder || room < idea.count} onClick={() => void accept(idea, false)} className="bg-slate-950 text-white hover:bg-slate-800">{changing === idea.id ? null : spin(idea.id)}{t.accept}</Button>
                  <Button type="button" variant="outline" aria-expanded={changing === idea.id} disabled={busy} onClick={() => { setChange({ count: Math.min(idea.count, Math.max(1, room)), difficulty: idea.difficulty, note: '' }); setChanging(changing === idea.id ? null : idea.id); }}>{t.change}</Button>
                  <Button type="button" variant="outline" disabled={busy} onClick={() => void decline(idea.id)}>{t.decline}</Button>
                  {room < idea.count && <span className="text-xs text-slate-600">{t.limitReached}</span>}
                </div>
              </Panel>
            );
          })}
        </section>
      )}

      {data.canOrder && canOrder && (
        <Panel className="space-y-3 p-4">
          <h2 className="text-sm font-semibold text-slate-950">{t.orderTitle}</h2>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (left > 0) void order(); }}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <label className="space-y-1 text-xs text-slate-600"><span className="block">{t.country}</span>
                <select aria-label={t.country} value={country} disabled={saving} onChange={(e) => setCountry(e.target.value)} className={cn(FIELD, 'w-full')}>
                  {data.countries.map((c) => <option key={c.code} value={c.code}>{flag(c.code)}</option>)}
                </select>
              </label>
              <label className="space-y-1 text-xs text-slate-600"><span className="block">{t.game}</span>
                <select aria-label={t.game} value="moneyDrop" disabled={saving} onChange={() => undefined} className={cn(FIELD, 'w-full')}>{makers.map((g) => <option key={g} value={g}>{GAME_LABELS[g][lang]}</option>)}</select>
              </label>
              <label className="flex flex-col gap-1 text-xs text-slate-600"><span>{t.count}</span>{countSelect(count, setCount, left, t.count)}</label>
              <label className="flex flex-col gap-1 text-xs text-slate-600"><span>{t.level}</span>{levelSelect(level, setLevel)}</label>
            </div>
            <label className="block space-y-1 text-xs text-slate-600"><span className="block">{t.topic}</span>
              <input aria-label={t.topic} placeholder={t.topicHint} maxLength={300} value={topic} disabled={saving} onChange={(e) => setTopic(e.target.value)} className={cn(FIELD, 'w-full')} />
              <span className="block text-slate-500">{t.topicSays}</span>
            </label>
            <label className="block space-y-1 text-xs text-slate-600"><span className="block">{t.note}</span>
              <input aria-label={t.note} placeholder={t.noteHint} maxLength={300} value={note} disabled={saving} onChange={(e) => setNote(e.target.value)} className={cn(FIELD, 'w-full')} />
              <span className="block text-slate-500">{t.noteSays}</span>
            </label>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-600">{left < 1 ? t.limitReached : t.limit(cap.usedTotal, cap.maxTotal, cap.maxPerGameCountry)}{need ? ` ${t.have(need.have, need.target)}` : ''}</p>
              <Button type="submit" disabled={busy || left < 1 || presses.length > 0} className="bg-slate-950 text-white hover:bg-slate-800">{spin('order')}{t.orderButton(Math.min(count, Math.max(1, left)))}</Button>
            </div>
          </form>
        </Panel>
      )}

      {(data.campaigns ?? []).length > 0 && (
        <section aria-label={t.campaignsTitle} className="space-y-2">
          <h2 className="text-sm font-semibold text-slate-950">{t.campaignsTitle}</h2>
          {data.campaigns!.map((k) => (
            <Panel key={k.id} className="space-y-2 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-sm font-medium text-slate-950">{flag(k.country)} · {k.title[lang]}{k.stopped ? ` · ${t.stopped}` : ''}</p>
                  <p className="text-xs text-slate-600">{dayOf(k.starts)} - {dayOf(k.ends)} · {t.campaignReady(k.days.reduce((n, d) => n + d.ready, 0), k.days.reduce((n, d) => n + d.wanted, 0))} · {t.by(k.by)}</p>
                </div>
                {k.canStop && onStopCampaign && stopping !== k.id && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setStopping(k.id)}>{t.stop}</Button>}
              </div>
              {stopping === k.id && k.canStop && onStopCampaign && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                  <span className="min-w-0 flex-1">{t.stopSays}</span>
                  <Button type="button" size="sm" disabled={busy} onClick={() => void run(k.id, async () => { await onStopCampaign(k.id); setStopping(null); return null; })} className="bg-slate-950 text-white hover:bg-slate-800">{spin(k.id)}{t.stopSure}</Button>
                  <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setStopping(null)}>{t.stopNo}</Button>
                </div>
              )}
              <ul className="space-y-1 text-xs text-slate-800">
                {k.days.map((d) => (
                  <li key={`${d.day} ${d.game}`} className="flex flex-wrap items-center gap-1.5">
                    <ToneMark tone={TONE[d.stage]} /><span className="font-medium">{dayOf(d.day)}</span> · {GAME_LABELS[d.game][lang]} · {t.stage(d.stage, d.ready, d.wanted)}
                    {d.stage === 'waiting' && d.waitsFor && <span className="text-slate-600">{t.waitsFor[d.waitsFor]}</span>}
                    <span className="w-full break-words pl-4 text-slate-500 sm:w-auto sm:pl-0">{d.topic}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          ))}
        </section>
      )}

      {(data.topics ?? []).length > 0 && (
        <section aria-label={t.topicsTitle} className="space-y-2">
          <h2 className="text-sm font-semibold text-slate-950">{t.topicsTitle}</h2>
          {data.topics!.map((k) => (
            <Panel key={k.id} className="space-y-2 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-sm font-medium text-slate-950">{marketFlag(k.country)} · {k.title[lang]}</p>
                  <p className="text-xs text-slate-600">{t.topicFar(k.questions, k.needs.questions, k.numbers, k.needs.numbers)} · {t.by(k.by)}</p>
                  <p className="flex items-center gap-1.5 text-xs text-slate-800"><ToneMark tone={TONE[k.state === 'filling' ? 'making' : k.state === 'open' ? 'done' : k.state === 'short' ? 'trouble' : 'cancelled']} />{t.topicState[k.state]}</p>
                </div>
                {k.canStop && onStopTopic && stopping !== k.id && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setStopping(k.id)}>{t.topicStop}</Button>}
              </div>
              {stopping === k.id && k.canStop && onStopTopic && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                  <span className="min-w-0 flex-1">{t.topicStopSays}</span>
                  <Button type="button" size="sm" disabled={busy} onClick={() => void run(k.id, async () => { await onStopTopic(k.id); setStopping(null); return null; })} className="bg-slate-950 text-white hover:bg-slate-800">{spin(k.id)}{t.stopSure}</Button>
                  <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setStopping(null)}>{t.stopNo}</Button>
                </div>
              )}
            </Panel>
          ))}
        </section>
      )}

      <section aria-label={t.ordersTitle} className="space-y-2">
        <h2 className="text-sm font-semibold text-slate-950">{t.ordersTitle}</h2>
        {data.orders.length === 0 ? <p className="text-sm text-slate-600">{t.ordersNone}</p> : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {data.orders.map((o) => (
              <li key={o.id} data-testid={`order-${o.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-sm font-medium text-slate-950">{flag(o.market)} · {t.questions(o.wanted)} · {LEVEL_LABELS[o.difficulty][lang]}</p>
                  <p className="whitespace-pre-line text-xs text-slate-600">{o.topic || t.noTopic} · {t.by(o.by)}</p>
                  {o.note && <p className="text-xs text-slate-500">{t.note}: {o.note}</p>}
                  <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-800"><ToneMark tone={TONE[o.stage]} />{t.stage(o.stage, o.ready, o.wanted)}{(o.stage === 'waiting' || o.stage === 'making') && o.ready > 0 ? ` · ${t.soFar(o.ready, o.wanted)}` : ''}</p>
                  {o.stage === 'waiting' && o.waitsFor && <p className="text-xs text-slate-700">{t.waitsFor[o.waitsFor]}</p>}
                  {o.stage === 'trouble' && <p className="text-xs text-slate-700">{o.endedBy ? t.endedBy[o.endedBy] : t.broken(o.refused.broken ?? 0)}</p>}
                  {o.stage !== 'cancelled' && !!o.takenBack && <p className="text-xs text-slate-500">{t.takenBack(o.takenBack)}</p>}
                  {refusedList(o.refused, lang) && <p className="text-xs text-slate-500">{t.refused(refusedList(o.refused, lang))}</p>}
                </div>
                {o.canCancel && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void run(o.id, async () => { await onCancelOrder(o.id); return null; })}>{spin(o.id)}{t.cancel}</Button>}
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="text-xs text-slate-500">{t.unseen}</p>
    </div>
  );
}
