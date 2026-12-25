'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, ChevronDown, Eye, FileText, Pencil, Search, ShieldCheck, Sparkles, Square, Undo2 } from 'lucide-react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { toast } from 'sonner';
import type { StudioClient, StudioMessage, StudioState, StudioStep } from '@/lib/studio-api';
import { cn } from '@/lib/utils';

const ICON: Record<StudioStep['kind'], typeof Eye> = { read: Search, change: Pencil, look: Eye, check: ShieldCheck, report: FileText, other: Check };
export const complain = (e: unknown) => toast.error((e as Error).message);

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const inWords = (s: number) => (s < 60 ? `${Math.max(1, Math.round(s))} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`);

/** How long Claude has been at it, counted here: nothing has to arrive for it to go on. */
function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const tick = setInterval(() => setNow(Date.now()), 1_000); return () => clearInterval(tick); }, []);
  const s = (now - Date.parse(since)) / 1_000;
  return Number.isFinite(s) ? <span className="shrink-0 tabular-nums">{clock(Math.max(0, s))}</span> : null;
}

function Steps({ m, working }: { m: StudioMessage; working: boolean }) {
  const [open, setOpen] = useState(false);
  const steps = m.steps ?? [];
  const last = steps.at(-1);
  if (!last && !working) return null;
  const Icon = last ? ICON[last.kind] : Sparkles;
  const now = m.doing ?? last?.label ?? 'Thinking';
  const done = `${steps.length} ${steps.length === 1 ? 'step' : 'steps'}${m.took ? ` in ${inWords(m.took)}` : ''}`;
  return (
    <div className="text-[12px] text-slate-500">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} disabled={!last} className="flex max-w-full items-center gap-1.5 rounded py-0.5 enabled:hover:text-slate-800">
        <Icon className={cn('size-3.5 shrink-0', working && 'animate-pulse text-brand-deep motion-reduce:animate-none')} aria-hidden />
        <span className="truncate">{working ? (m.doing || !last ? `${now}…` : now) : done}</span>
        {working && <span aria-hidden><Elapsed since={m.at} /></span>}
        {last && <ChevronDown className={cn('size-3 shrink-0 transition', open && 'rotate-180')} aria-hidden />}
      </button>
      {open && (
        <ol className="mt-1 max-h-48 space-y-1 overflow-y-auto border-l border-slate-200 pl-3">
          {steps.map((s, i) => { const I = ICON[s.kind]; return <li key={i} className="flex items-center gap-1.5"><I className="size-3 shrink-0" aria-hidden /><span className="min-w-0 flex-1 truncate">{s.label}</span>{s.at !== undefined && <span className="shrink-0 pr-1 tabular-nums text-slate-400">{clock(s.at)}</span>}</li>; })}
        </ol>
      )}
    </div>
  );
}

function Reply({ m, canUndo, onUndo }: { m: StudioMessage; canUndo: boolean; onUndo: () => void }) {
  const working = m.state === 'working';
  return (
    <div className="space-y-1.5">
      <Steps m={m} working={working} />
      {m.text ? (
        <div className={cn('studio-text text-[14px] leading-relaxed text-slate-800', m.state === 'failed' && 'text-red-700')}>
          <Markdown remarkPlugins={[remarkGfm]} components={{ a: ({ children, href }) => <a href={href} target="_blank" rel="noreferrer noopener" className="underline">{children}</a>, img: () => null }}>{m.text}</Markdown>
        </div>
      ) : null}
      {working && !!m.shown && <p className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2 py-1 text-[12.5px] font-medium text-emerald-800"><Check className="size-3.5" aria-hidden />In the game now. Claude is still finishing.</p>}
      {m.state === 'stopped' && <p className="text-[13px] text-slate-500">Stopped.</p>}
      {m.change && (
        <div className="flex items-center gap-2 text-[12.5px]">
          <span className={cn('inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium', m.change.undone ? 'bg-slate-100 text-slate-500 line-through' : 'bg-emerald-50 text-emerald-800')} title={m.change.files.map((f) => f.path).join('\n')}>
            <Check className="size-3.5" aria-hidden />Game changed
          </span>
          {m.change.undone ? <span className="text-slate-500">Undone</span> : canUndo && (
            <button type="button" onClick={onUndo} className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-950"><Undo2 className="size-3.5" aria-hidden />Undo</button>
          )}
        </div>
      )}
    </div>
  );
}

const ASKS_ALL = ['Which games do players leave before the end?', 'How do points compare between our games?', 'Give me an idea for a game we do not have yet.'];
const ASKS = ['How do the points work in this game?', 'What happens when time runs out?', 'Give me three ideas to make this game better.'];

export function Chat({ game, gameName, flow, screen, state, messages, client, text, onText, loading }: {
  game: string;
  gameName: string;
  flow?: string;
  /** The open screen's name, shown and sent with each message. */
  screen?: string;
  state: StudioState;
  messages: StudioMessage[];
  client: StudioClient;
  /** What is typed and not sent yet: the page keeps it per game. */
  text: string;
  onText: (change: (now: string) => string) => void;
  /** Its messages are still being read. */
  loading: boolean;
}) {
  const list = useRef<HTMLDivElement>(null);
  const near = useRef(true);
  const off = state.claude === 'none';
  const busy = state.busy !== null || off;
  const mine = state.busy?.what === 'chat' && state.busy.game === game;

  useEffect(() => { near.current = true; }, [game]);
  useEffect(() => { if (near.current && list.current) list.current.scrollTop = list.current.scrollHeight; }, [messages, game]);

  const send = async (suggested?: string) => {
    const said = (suggested ?? text).trim();
    if (!said || busy) return;
    near.current = true;
    if (!suggested) onText(() => '');
    await client.send({ game, flow, screen, text: said }).catch((e: unknown) => { if (!suggested) onText((now) => now || said); complain(e); });
  };

  return (
    <section aria-label="Chat with Claude" className="flex min-h-0 flex-1 flex-col">
      <div ref={list} onScroll={(e) => { const t = e.currentTarget; near.current = t.scrollHeight - t.scrollTop - t.clientHeight < 80; }} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
        {loading && !off && messages.length === 0 && <div aria-label="Opening the chat" className="animate-pulse space-y-2.5 pt-2 motion-reduce:animate-none">{['w-4/5', 'w-full', 'w-3/5'].map((w) => <div key={w} className={cn('h-3.5 rounded bg-slate-100', w)} />)}</div>}
        {!loading && messages.length === 0 && (
          <div className="space-y-3 pt-2">
            <p className="text-[14px] leading-relaxed text-slate-700">{!state.you.canChange ? `What ${state.person} asks and changes ${game === 'all' ? '' : 'in this game '}shows up here.` : game === 'all' ? 'Ask anything about our games, their rules or their figures. To change a game, open it and ask there.' : <>Ask how <b>{gameName}</b> works, or say what you want different. Changes show up in the game, and only in your copy.</>}</p>
            {state.you.canChange && !off && (
              <ul className="space-y-1.5">
                {(game === 'all' ? ASKS_ALL : ASKS).map((a) => <li key={a}><button type="button" disabled={busy} onClick={() => void send(a)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-left text-[13px] text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50">{a}</button></li>)}
              </ul>
            )}
          </div>
        )}
        {messages.map((m) => m.flow === 'undo' ? (
          <p key={m.id} className="text-center text-[12px] text-slate-500">{m.text}</p>
        ) : m.role === 'person' ? (
          <div key={m.id} className="ml-8 flex flex-col items-end gap-1">
            <p className="whitespace-pre-wrap rounded-2xl rounded-br-md bg-slate-900 px-3.5 py-2 text-[14px] leading-relaxed text-white [overflow-wrap:anywhere]">{m.text}</p>
            {m.flow && <span className="text-[11px] text-slate-500">on “{m.flow}”</span>}
          </div>
        ) : <Reply key={m.id} m={m} canUndo={state.you.canChange && !busy} onUndo={() => void client.undo(game, m.id).catch(complain)} />)}
      </div>

      {state.you.canChange ? (
        <form className="border-t border-slate-200 p-3" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <div className="rounded-xl border border-slate-300 bg-white transition focus-within:border-slate-500">
            <textarea
              value={text}
              onChange={(e) => { const typed = e.target.value; onText(() => typed); }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}
              rows={2}
              aria-label="Message to Claude"
              placeholder={game === 'all' ? 'Ask about any game' : `Ask or change something in ${gameName}`}
              className="block max-h-48 w-full resize-none bg-transparent px-3 pt-2.5 text-[14px] text-slate-950 outline-none max-lg:text-[16px] [field-sizing:content] placeholder:text-slate-500"
            />
            <div className="flex items-center justify-between gap-2 px-2 pb-2 pl-3">
              <span className="truncate text-[12px] text-slate-500">{screen ? `Claude knows you are on “${screen}”` : ''}</span>
              {mine ? (
                <button type="button" onClick={() => void client.stop(state.busy!.id).catch(complain)} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-slate-100 px-3 text-[13px] font-medium text-slate-900 hover:bg-slate-200"><Square className="size-3 fill-current" aria-hidden />Stop</button>
              ) : (
                <button type="submit" disabled={busy || !text.trim()} aria-label="Send" title={off ? 'Connect your Claude account first' : busy ? 'The Studio is busy with something else' : undefined} className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-900 text-white transition hover:bg-slate-700 disabled:bg-slate-200 disabled:text-slate-500"><ArrowUp className="size-4" aria-hidden /></button>
              )}
            </div>
          </div>
          {state.busy && !mine && <p className="mt-1.5 px-1 text-[12px] text-slate-500">{state.busy.what === 'chat' ? 'Claude is working on another game.' : 'The Studio is busy for a moment.'}</p>}
        </form>
      ) : <p className="border-t border-slate-200 px-4 py-3 text-[13px] text-slate-600">This is {state.person}’s chat. You can read along, play everything and approve concepts.</p>}
    </section>
  );
}
