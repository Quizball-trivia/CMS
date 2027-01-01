'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowDown, Check, ChevronLeft, ChevronRight, ExternalLink, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { Panel } from '../hq-ui';
import { CHECK_OPEN, LIST_WORDS, LIVE_WORDS, failReason, formatCheckDetail, formatProofBox, minutesIn, plainDates, reasonsFor, wordsFor } from './local-desk.copy';
import { ORDERS_COPY } from './local-desk-orders.copy';
import type { DeskGate, DeskLang, LocalDeskReviewPayload, ReviewItem } from './local-desk.types';
import { PlayerPreviewCard, questionOf } from './player-preview';
import { markedText, shownIn } from './proof-names';

export type ReviewStep = 'none' | 'change' | 'not_good' | 'fact_wrong';

/** One question, read from top to bottom: what the player sees, the answer, the proof, what nobody has checked, the decision. */
export function ReviewCard({
  item,
  lang,
  countryName,
  gate,
  approved = false,
  busy,
  saving,
  step,
  place,
  total,
  onLook,
  onStep,
  onDecide,
  onBringBack,
  onReadIt,
}: {
  item: ReviewItem;
  lang: DeskLang;
  /** The country as it stands inside a sentence. */
  countryName: string;
  gate?: DeskGate;
  /** Somebody said yes to it already: it can only be taken out or changed. */
  approved?: boolean;
  busy: boolean;
  saving: boolean;
  step: ReviewStep;
  /** Where it stands in its list, from 0, and how to look at the others without deciding anything. */
  place: number;
  total: number;
  onLook: (step: 'next' | 'previous') => void;
  onStep: (step: ReviewStep) => void;
  /** It is out: the only thing to decide is whether it comes back. */
  onBringBack?: () => void;
  /** It was changed since its checks, and one person who read it can open it. */
  onReadIt?: () => void;
  onDecide: (action: LocalDeskReviewPayload['action'], opts?: Pick<LocalDeskReviewPayload, 'reason' | 'note'>) => void;
}) {
  const t = wordsFor(lang, gate);
  const [note, setNote] = useState('');
  const [wrong, setWrong] = useState('');
  // The question follows the page's language; one chosen by hand holds until the page's changes.
  const [chosen, setChosen] = useState<{ page: DeskLang; question: DeskLang } | null>(null);
  const itemLang = chosen?.page === lang ? chosen.question : lang;

  const { view, heading, prompt, answers } = questionOf(item, itemLang);
  const failed = item.checks.filter((ck) => ck.state === 'failed');
  const sourceCheck = item.checks.find((ck) => ck.key === 'a');
  // What is open with the source is said beside the answer.
  const open = item.checks.filter((ck) => ck.state === 'open' && ck.key !== 'a');
  const onlyLevel = open.length === 1 && open[0]!.key === 'e';
  const blocked = isBlocked(item);
  const why = [...new Set(failed.map((ck) => failReason(ck, lang)))].join(' · ');
  // The source is in one language, the answer on the page may be in the other: either will do.
  const inEnglish = questionOf(item, 'en');
  const wantedEn = inEnglish.answers ?? [inEnglish.view.expected];
  const wanted = (answers ?? [view.expected]).map((shown, i) => ({ shown, en: wantedEn[i] ?? shown }));
  const box = formatProofBox(item.proof, lang);
  const proofText = item.proof.sourceUrl ? box.text : plainDates(box.text, lang);
  const { missing, marks } = shownIn(proofText, wanted, item.proof.sourceTitle, item.game === 'careerPath');
  // Green says: the source was checked, and it names every answer. Anything less is amber, with what is missing.
  const proven = sourceCheck?.state === 'passed' && missing.length === 0;
  const SHOW = 5;

  const search = [heading, view.subheading, answers && item.game === 'missingXi' ? t.lineUpWords : prompt].filter(Boolean).join(' ');

  // The buttons stay in reach while the proof may still be below them: then the way to it stands there too.
  const proofRef = useRef<HTMLElement>(null);
  const [proofBelow, setProofBelow] = useState(false);
  useEffect(() => {
    const proof = proofRef.current;
    if (!proof || typeof IntersectionObserver === 'undefined') return;
    const watch = new IntersectionObserver(([seen]) => setProofBelow(Boolean(seen?.rootBounds && seen.boundingClientRect.bottom > seen.rootBounds.bottom)), { rootMargin: '0px 0px -120px 0px', threshold: [0, 0.25, 0.5, 0.75, 1] });
    watch.observe(proof);
    return () => watch.disconnect();
  }, []);
  const proofLink = (where: string) => (proofBelow ? (
    <button type="button" onClick={() => proofRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })} className={cn('inline-flex min-h-8 items-center gap-1 text-sm font-medium text-slate-950 underline underline-offset-2', where)}>
      {t.seeProof}<ArrowDown className="h-3.5 w-3.5" aria-hidden />
    </button>
  ) : null);
  const country = <span className="block text-[11px] font-normal leading-tight sm:inline sm:text-sm sm:font-medium">{t.forCountry(countryName)}</span>;

  const list = LIST_WORDS[lang];
  const looks = total > 1 && step !== 'change' && step !== 'not_good';
  const lookAt = (to: 'next' | 'previous', icon: ReactNode) => (
    <button type="button" aria-label={list[to]} aria-keyshortcuts={to === 'previous' ? 'ArrowLeft' : 'ArrowRight'} disabled={busy || (to === 'previous' ? place === 0 : place >= total - 1)} onClick={() => onLook(to)} className="inline-flex min-h-10 min-w-11 items-center justify-center gap-1 rounded-md border border-slate-300 bg-white px-2 text-sm font-medium text-slate-900 transition-colors hover:bg-slate-100 disabled:opacity-40 sm:px-3">
      {to === 'previous' && icon}<span className="hidden sm:inline">{list[to]}</span>{to === 'next' && icon}
    </button>
  );
  return (
    <Panel className="p-3 sm:p-4">
      {item.held && (
        <div data-testid="held-why" className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-950">
          <p className="font-semibold">{LIVE_WORDS[lang].heldWhy[item.held.why]}</p>
          {/* Written by a check, in English only. */}
          {item.held.said.map((why) => <p key={why} lang="en" className="mt-0.5">{why}</p>)}
          {onReadIt && item.held.read && (
            <div data-testid="to-read" className="mt-2 space-y-2">
              {item.held.read.parts.map(({ part, lines }) => (
                <div key={part}>
                  <p className="font-medium">{LIVE_WORDS[lang].unread[part]}</p>
                  <dl className="mt-1 divide-y divide-amber-200 rounded-md border border-amber-200 bg-white px-2.5 text-slate-950">
                    {lines.map((l, i) => (
                      <div key={`${i}-${l.label}`} className="py-1.5 sm:grid sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-3">
                        <dt className="text-xs text-slate-600 sm:pt-0.5">{part === 'facts' ? l.label : languageName(l.label, lang)}</dt>
                        <dd lang={part === 'facts' ? 'en' : l.label} dir="auto" className="break-words">{l.text}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
              <p>{LIVE_WORDS[lang].readHint}</p>
              <Button type="button" disabled={busy} onClick={onReadIt} className="h-11 w-full bg-slate-950 text-white hover:bg-slate-800 sm:w-auto">{saving ? t.saving : LIVE_WORDS[lang].readIt}</Button>
            </div>
          )}
        </div>
      )}
      {item.against?.length ? (
        <ul data-testid="taken-out" className="mb-3 space-y-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm text-slate-900">
          {item.against.map((no) => (
            <li key={no.id}>
              <p className="font-semibold">{no.change ? list.wished(no.by) : list.saidNo(no.by)}</p>
              {no.note && <p className="mt-0.5 whitespace-pre-line">{no.note.replace(/^change: /, '')}</p>}
              {no.since && <p className="mt-0.5 text-xs text-slate-600">{list.since}</p>}
            </li>
          ))}
        </ul>
      ) : null}
      {blocked && (
        <div data-testid="failed-reason-banner" className="mb-3 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{t.blockedBannerTitle(why || t.blockedBannerFallback)}</p>
            {failed.length > 0 ? failed.map((ck) => {
              const detail = formatCheckDetail(ck.detail, ck.state, lang);
              return detail && <p key={ck.key} className="mt-0.5 text-xs text-red-900">{failed.length > 1 ? `${failReason(ck, lang)}: ${detail}` : detail[0]!.toUpperCase() + detail.slice(1)}</p>;
            }) : <p className="mt-0.5 text-xs text-red-900">{lang === 'ka' ? item.blockedReasonKa : item.blockedReason}</p>}
            <p className="mt-1 text-xs text-red-900">{t.blockedBannerHint}</p>
          </div>
        </div>
      )}

      {item.order && <p className="mb-2 whitespace-pre-line text-xs text-slate-600">{ORDERS_COPY[lang].fromOrder(item.order.topic)} · {ORDERS_COPY[lang].by(item.order.by)}</p>}
      <PlayerPreviewCard item={item} uiLang={lang} lang={itemLang} onLang={(question) => setChosen({ page: lang, question })} />

      {/* Green only when our own proof shows the answer. */}
      <section data-testid="expected-answer" className={cn('mt-3 rounded-lg border px-3 py-2.5', !proven ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-emerald-300 bg-emerald-50 text-emerald-950')}>
        {!proven && (
          <div data-testid="not-proven" className="mb-2 flex items-start gap-1.5 text-sm font-medium">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <p>
              {sourceCheck?.state !== 'passed' && `${sourceCheck?.state === 'failed' ? t.sourceFailed : t.sourceOpen} ${sourceCheck?.state === 'open' ? formatCheckDetail(sourceCheck.detail, 'open', lang) ?? '' : ''} `}
              {missing.length > 0 && `${t.notNamed(missing.slice(0, SHOW).join(', '), Math.max(0, missing.length - SHOW))} `}
              {t.lookUp}{' '}
              <a href={`https://www.google.com/search?q=${encodeURIComponent(search)}`} target="_blank" rel="noopener noreferrer" className="inline-block underline underline-offset-2">{t.searchWeb}</a>
            </p>
          </div>
        )}
        {answers ? (
          <>
            <h3 className="text-xs font-medium">{t.expectedAll(answers.length)}</h3>
            <ol className="mt-1 list-inside list-decimal gap-x-6 text-sm font-medium columns-2">
              {answers.map((entry, i) => <li key={`${i}-${entry}`} className="break-inside-avoid py-0.5">{entry}</li>)}
            </ol>
          </>
        ) : (
          <>
            <h3 className="text-xs font-medium">{t.expectedLabel}</h3>
            <p className="text-base font-semibold leading-snug">{view.expected || '—'}</p>
          </>
        )}
      </section>

      <section ref={proofRef} data-testid="proof" className="mt-3 scroll-mt-20 text-sm leading-relaxed text-slate-800">
        <h3 className="text-xs font-semibold text-slate-950">{missing.length >= wanted.length || !item.proof.sourceUrl ? t.noProof : t.proofTitle}</h3>
        <p className="whitespace-pre-line">
          {box.label !== t.proofLabel && <span className="font-medium">{box.label}: </span>}
          {markedText(proofText, marks).map((part, i) => (part.hit ? <mark key={i} className="rounded bg-emerald-100 px-0.5 font-semibold text-emerald-950">{part.text}</mark> : <span key={i}>{part.text}</span>))}
        </p>
        {minutesIn(box.text).slice(0, 1).map((m) => <p key={m.said} className="text-xs text-slate-600">{t.minuteNote(m.said, m.minute)}</p>)}
        {box.url ? (
          <a href={box.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1.5 font-medium text-slate-950 underline underline-offset-2 hover:text-slate-700">
            {t.openSource(box.meta)}
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
          </a>
        ) : box.text !== box.meta && <p className="text-xs text-slate-600">{box.meta}</p>}
        {item.proof.pages?.slice(1).map((page) => (
          <a key={page.url} href={page.url} target="_blank" rel="noopener noreferrer" className="flex min-h-9 items-center gap-1.5 font-medium text-slate-950 underline underline-offset-2 hover:text-slate-700">
            {t.openSource(page.title)}
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
          </a>
        ))}
      </section>

      {(open.length > 0 ? !(blocked && onlyLevel) : !blocked && proven) && <section data-testid="not-checked" className="mt-3 border-t border-slate-200 pt-3 text-sm text-slate-800">
        {open.length > 0 && !(onlyLevel && proven) ? (
          <>
            <h3 className="text-xs font-semibold text-slate-950">{t.checksAttention}</h3>
            <ul className="space-y-1">
              {open.map((ck) => {
                const detail = ck.key === 'e' ? null : formatCheckDetail(ck.detail, ck.state, lang);
                return <li key={ck.key}>{CHECK_OPEN[ck.key][lang]()}{detail ? ` ${detail}` : ''}</li>;
              })}
            </ul>
          </>
        ) : (
          <p className="flex items-start gap-1.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden />{onlyLevel && !blocked ? t.onlyLevelOpen : t.allChecksPassed}</p>
        )}
      </section>}

      {/* `data-stays`: the decision stays in reach at the bottom of the window until the card ends. */}
      <div data-stays className="sticky bottom-0 z-[5] -mx-3 -mb-3 mt-3 rounded-b-[0.875rem] border-t border-slate-200 bg-white px-3 pb-1 pt-2.5 sm:-mx-4 sm:-mb-4 sm:px-4">
        {looks && (
          <div className="mb-2 flex items-center justify-between gap-2">
            {(!onBringBack && proofLink('sm:hidden')) || <span className="sm:hidden" />}
            <nav aria-label={list.lookThrough} className="flex items-center gap-2 sm:w-full sm:justify-between">
              {lookAt('previous', <ChevronLeft className="h-4 w-4" aria-hidden />)}
              <span data-testid="place" className="min-w-16 text-center text-sm font-medium tabular-nums text-slate-700">{list.place(place + 1, total)}</span>
              {lookAt('next', <ChevronRight className="h-4 w-4" aria-hidden />)}
            </nav>
          </div>
        )}
        {onBringBack ? (
          <Button type="button" disabled={busy} onClick={onBringBack} className="mb-2 h-12 w-full bg-slate-950 text-white hover:bg-slate-800">{saving ? t.saving : list.bringBack}</Button>
        ) : step === 'change' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (note.trim().length >= 2) onDecide('change', { note: note.trim() });
            }}
          >
            <label htmlFor="desk-change" className="block text-sm font-semibold text-slate-950">{t.changeTitle}</label>
            <p className="text-xs text-slate-600">{t.changeHint}</p>
            <input
              id="desk-change"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') onStep('none'); }}
              placeholder={t.changePlaceholder}
              maxLength={450}
              disabled={saving}
              autoFocus
              className="mt-2 h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-slate-950 focus:outline-none sm:text-sm"
            />
            <div className="mt-2 flex gap-2">
              <Button type="submit" disabled={busy || note.trim().length < 2} className="h-11 flex-1 bg-slate-950 text-white hover:bg-slate-800 sm:flex-initial">{saving ? t.saving : t.changeSend}</Button>
              <Button type="button" variant="outline" disabled={saving} onClick={() => onStep('none')} className="h-11">{t.cancel}</Button>
            </div>
          </form>
        ) : step === 'not_good' ? (
          <div>
            <p className="text-sm font-semibold text-slate-950">{t.notGoodPick(countryName)}</p>
            <p className="text-xs text-slate-600">{t.notGoodHint} <button type="button" disabled={busy} onClick={() => onStep('change')} className="min-h-8 font-medium text-slate-950 underline underline-offset-2 disabled:opacity-50">{t.notGoodEdit}</button></p>
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {reasonsFor(item.game).map((r, i) => (
                <button
                  key={r.id}
                  type="button"
                  disabled={busy}
                  onClick={() => onDecide('not_good', { reason: r.id, note: lang === 'ka' ? r.labelKa : r.label })}
                  className="flex min-h-11 items-center justify-between gap-2 rounded-md border border-slate-300 bg-white px-3 text-left text-sm font-medium text-slate-900 transition-colors hover:bg-slate-100 disabled:opacity-50"
                >
                  {lang === 'ka' ? r.labelKa : r.label}
                  <span className="hidden text-xs font-normal text-slate-500 lg:inline">{i + 1}</span>
                </button>
              ))}
              <Button type="button" variant="outline" disabled={saving} onClick={() => onStep('none')} className="h-11 border-transparent shadow-none">{t.cancel}</Button>
            </div>
          </div>
        ) : (
          <>
          {!looks && proofLink('-mt-1 mb-1 sm:hidden')}
          <div className={cn('grid gap-2', blocked || approved ? 'grid-cols-2' : 'grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.3fr)]')}>
            {!blocked && !approved && <Button type="button" disabled={busy} onClick={() => onDecide('good')} className="h-12 gap-1.5 whitespace-normal bg-emerald-700 px-1 text-[13px] leading-tight sm:text-sm text-white hover:bg-emerald-800 disabled:opacity-40">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Check className="hidden h-4 w-4 sm:block" aria-hidden />}
              <span>{saving ? t.saving : <>{t.btnGood} {gate !== 'spot_check' && country}</>}</span>
            </Button>}
            <Button type="button" variant="outline" disabled={busy} onClick={() => onStep('change')} className="h-12 whitespace-normal border-slate-300 px-1 text-[13px] leading-tight text-slate-900 sm:text-sm">{t.btnChange}</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => onStep('not_good')} className="h-12 gap-1.5 whitespace-normal border-red-300 px-1 text-[13px] leading-tight sm:text-sm text-red-700 hover:bg-red-50 hover:text-red-800">
              <X className="hidden h-4 w-4 sm:block" aria-hidden />
              <span>{t.btnNotGood} {country}</span>
            </Button>
          </div>
          </>
        )}

        {!onBringBack && <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3">
          {/* Beside the decision for one country and never among its buttons: this one is for all of them, and asks first. */}
          <button type="button" disabled={busy} onClick={() => onStep('fact_wrong')} className="inline-flex min-h-10 items-center gap-1.5 text-left text-[13px] font-medium text-red-700 underline underline-offset-2 hover:text-red-900 disabled:opacity-50 sm:text-sm">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
            {t.btnFactWrong}
          </button>
          {step !== 'change' && step !== 'not_good' && (proofLink('hidden sm:inline-flex') ?? <span className="hidden text-xs text-slate-600 lg:inline">{t.reviewKeys(!blocked && !approved)}</span>)}
        </div>}
      </div>

      <Dialog open={step === 'fact_wrong'} onOpenChange={(isOpen) => { if (!isOpen && !saving) onStep('none'); }}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{t.factWrongTitle}</DialogTitle>
            {heading && item.game === 'missingXi' && <p className="text-xs text-slate-600">{[heading, view.subheading].filter(Boolean).join(' · ')}</p>}
            <p className="font-medium text-slate-950">{prompt || view.heading}</p>
            {!answers && <p className="text-sm text-slate-700">{t.expectedLabel}: <span className="font-medium text-slate-950">{view.expected}</span></p>}
            <DialogDescription className="text-slate-700">{t.factWrongBody(countryName)}</DialogDescription>
          </DialogHeader>
          <label className="text-sm text-slate-700">{t.factWrongWhat}
            <input type="text" value={wrong} onChange={(e) => setWrong(e.target.value)} maxLength={400} disabled={saving} className="mt-1 h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-slate-950 focus:outline-none sm:text-sm" />
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={() => onStep('none')} className="h-11">{t.cancel}</Button>
            <Button type="button" disabled={busy} onClick={() => onDecide('not_good', { reason: 'fact_wrong', note: wrong.trim() ? `${t.factWrongSent}: ${wrong.trim()}` : t.factWrongSent })} className="h-11 whitespace-normal bg-red-700 text-white hover:bg-red-800">{saving ? t.saving : t.factWrongYes}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}

function languageName(code: string, lang: DeskLang): string {
  try { return new Intl.DisplayNames([lang], { type: 'language' }).of(code) ?? code; } catch { return code; }
}

export const isBlocked = (item: ReviewItem) => Boolean(item.blockedReason) || item.checks.some((ck) => ck.state === 'failed');
