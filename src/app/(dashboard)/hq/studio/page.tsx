'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Loader2, Monitor, Plus, RefreshCw, RotateCcw, Search, Send, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { STUDIO_URL, studioPeople, type StudioClient, type StudioFlow, type StudioGame, type StudioState } from '@/lib/studio-api';
import { cn } from '@/lib/utils';
import { EmptyState } from '../hq-ui';
import { Chat, complain } from './chat';
import { Concepts, ShareDialog } from './concepts';
import { ConnectClaude } from './connect';
import { useCatalogue } from './feed';
import { outdate, prepareFrame } from './frames';
import { fetchPicture, Placeholders, Player, Screens, type PictureOf, type Shot } from './stage';
import { useStudio } from './use-studio';

// Game Studio: the games lead's own copy of every game. Play it, ask Claude about it or have it changed, make a new
// one, share a version with the team, and have an approved one built for real. Nothing here reaches players.

const LANGUAGES: Array<[string, string]> = [['en', 'English'], ['ka', 'Georgian'], ['es', 'Spanish'], ['pt', 'Portuguese'], ['tr', 'Turkish'], ['fr', 'French'], ['de', 'German'], ['it', 'Italian'], ['el', 'Greek'], ['ru', 'Russian'], ['ar', 'Arabic'], ['id', 'Indonesian']];
const ICON_BUTTON = 'grid size-8 shrink-0 place-items-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 disabled:opacity-40';
/** The chat that belongs to no single game, and the page that shows them all. */
const ALL = 'all';
/** On a phone the page shows one of these at a time. */
type Pane = 'game' | 'claude';
type Tab = 'play' | 'screens' | 'concepts';

export default function GameStudioPage() {
  const [as, setAs] = useState<string | null>(studioPeople[0] ?? null);
  const [key, setKey] = useState(ALL);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [wide, setWide] = useState(false);
  const [locale, setLocale] = useState('en');
  const [pane, setPane] = useState<Pane>('game');
  const [making, setMaking] = useState(false);
  const { client, state, problem, refused, messages, loaded, unread } = useStudio(as, key);
  const { games, fresh } = useCatalogue(client, state);
  const game = games?.find((g) => g.key === key);
  // While somebody is still choosing: the page that the first game will open in.
  const origin = games && state ? state.preview : null;
  const copy = state?.games;
  const begun = useRef<string | null>(null);
  useEffect(() => {
    if (!origin) return;
    // After a change the open game loads again first.
    const first = setTimeout(() => prepareFrame(origin), begun.current === origin ? 8_000 : 300);
    begun.current = origin;
    return () => { clearTimeout(first); outdate(); };
  }, [origin, copy]);

  if (!STUDIO_URL) return <EmptyState>Game Studio is not connected to this copy of HQ. Open it in the live HQ.</EmptyState>;
  if (refused) return <EmptyState>{refused}</EmptyState>;
  if (!state) return problem ? <EmptyState>{problem} This page tries again by itself.</EmptyState> : <Opening>Opening the Studio…</Opening>;
  // A game that is not in the copy (its making failed or was undone, or players no longer have it) keeps its place, and its chat.
  const old = state.touched.filter((k) => !state.made.some((m) => m.key === k)).map((k) => ({ key: k, name: nameOf(k) }));
  const missing = games ? [...state.made, ...old].filter((m) => !games.some((g) => g.key === m.key)) : [];
  const list = games && [...games, ...missing.map((m): StudioGame => ({ ...m, version: '', flows: [] }))];
  return (
    <div className="hq-card grid h-[calc(100dvh-7.25rem)] grid-cols-[212px_minmax(0,1fr)_344px] overflow-hidden max-xl:grid-cols-[180px_minmax(0,1fr)_330px] max-lg:grid-cols-1 max-lg:grid-rows-[auto_minmax(0,1fr)] md:h-[calc(100dvh-4.75rem)] lg:h-[calc(100dvh-5.75rem)] lg:min-h-[600px]">
      <Rail games={list} open={key} state={state} client={client} onOpen={setKey} onNew={() => setMaking(true)} />
      <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50/70 p-2 lg:hidden">
        <select value={key} onChange={(e) => setKey(e.target.value)} aria-label="Choose a game" className="h-10 min-w-0 flex-1 truncate rounded-lg border border-slate-200 bg-white px-2 text-[16px] font-semibold text-slate-950">
          <option value={ALL}>All games</option>
          {key !== ALL && !list?.some((g) => g.key === key) && <option value={key}>New game</option>}
          {(list ?? []).map((g) => <option key={g.key} value={g.key}>{g.name}</option>)}
        </select>
        {state.you.canChange && <Button size="icon" className="size-10 shrink-0" aria-label="New game" title="New game" onClick={() => setMaking(true)} disabled={state.busy !== null}><Plus className="size-4" /></Button>}
        <Switch label="Show" value={pane} onChange={setPane} tall options={[['game', 'Game'], ['claude', 'Claude', state.busy?.what === 'chat' && state.busy.game === key ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : undefined]]} />
      </div>
      <NewGame open={making} onClose={() => setMaking(false)} client={client} onMade={(k) => { setKey(k); setPane('claude'); }} />
      <Centre key={key} gameKey={key} madeName={missing.find((m) => m.key === key)?.name} game={game} games={list} fresh={fresh} pane={pane} wide={wide} onWide={setWide} locale={locale} onLocale={setLocale} chatRead={loaded} chatLoading={!loaded && !unread} onOpen={setKey} state={state} client={client} lost={problem ?? unread} messages={messages} as={as} onAs={setAs} text={drafts[key] ?? ''} onText={(change) => setDrafts((d) => ({ ...d, [key]: change(d[key] ?? '') }))} />
    </div>
  );
}

const Opening = ({ children }: { children: React.ReactNode }) => <div className="grid min-h-0 flex-1 place-items-center p-10 text-[14px] text-slate-600"><span className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" aria-hidden />{children}</span></div>;

/** Two or three choices next to each other. With an icon, the words go away where there is no room for them. */
function Switch<T extends string>({ label, value, options, onChange, tall }: { label: string; value: T; options: Array<[T, string, React.ReactNode?]>; onChange: (value: T) => void; tall?: boolean }) {
  return (
    <div role="group" aria-label={label} className="flex shrink-0 rounded-lg bg-slate-200/70 p-0.5">
      {options.map(([id, name, icon]) => (
        <button key={id} type="button" aria-pressed={value === id} aria-label={name} title={name} onClick={() => onChange(id)} className={cn('flex items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium transition', tall ? 'h-9' : 'h-7', value === id ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-950')}>{icon}<span className={cn(icon && !tall && 'max-sm:hidden')}>{name}</span></button>
      ))}
    </div>
  );
}

/** "road-to-goal" → "Road to goal". */
const nameOf = (key: string) => key.charAt(0).toUpperCase() + key.slice(1).replaceAll('-', ' ');
/** Made or changed here, so it is not what players have. */
const isTheirs = (state: StudioState, key: string) => state.touched.includes(key) || state.made.some((m) => m.key === key);

function Rail({ games, open, state, client, onOpen, onNew }: { games: StudioGame[] | null; open: string; state: StudioState; client: StudioClient; onOpen: (key: string) => void; onNew: () => void }) {
  const [find, setFind] = useState('');
  const [updating, setUpdating] = useState(false);
  const found = (games ?? []).filter((g) => g.name.toLowerCase().includes(find.trim().toLowerCase()));
  const theirs = found.filter((g) => isTheirs(state, g.key));
  const row = (g: StudioGame) => <li key={g.key}><RailRow active={g.key === open} onClick={() => onOpen(g.key)} name={g.name} count={g.flows.length || undefined} busy={state.busy?.what === 'chat' && state.busy.game === g.key} /></li>;
  const update = async () => {
    setUpdating(true);
    await client.update().then((r) => toast.success(r.updated ? 'Your copy has the latest games, with your changes on top' : 'You already have the latest games'), complain);
    setUpdating(false);
  };
  return (
    <nav aria-label="Games" className="flex min-h-0 flex-col border-r border-slate-200 bg-slate-50/70 max-lg:hidden">
      <div className="space-y-2 p-3 pb-2">
        <h1 className="px-1 font-display text-[17px] font-semibold tracking-tight text-slate-950">Game Studio</h1>
        {state.you.canChange && <Button size="sm" className="w-full" onClick={onNew} disabled={state.busy !== null}><Plus className="size-4" />New game</Button>}
        <label className="flex h-8 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-slate-500 focus-within:border-slate-400">
          <Search className="size-3.5 shrink-0" aria-hidden />
          <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a game" aria-label="Find a game" className="w-full bg-transparent text-[13px] text-slate-950 outline-none placeholder:text-slate-500" />
        </label>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {!find && <li><RailRow active={open === ALL} onClick={() => onOpen(ALL)} name="All games" busy={state.busy?.what === 'chat' && state.busy.game === ALL} /></li>}
        {!games && <li aria-label="Loading the games" className="animate-pulse space-y-3 px-2 py-2.5 motion-reduce:animate-none">{Array.from({ length: 10 }, (_, i) => <div key={i} className="h-4 rounded bg-slate-200/70" style={{ width: `${55 + ((i * 17) % 40)}%` }} />)}</li>}
        {games && found.length === 0 && <li className="px-2 py-1.5 text-[13px] text-slate-500">No game with that name.</li>}
        {theirs.length > 0 && <li className="px-2 pb-1 pt-3 text-[11.5px] font-semibold text-slate-500">{state.person}’s games</li>}
        {theirs.map(row)}
        {theirs.length > 0 && found.length > theirs.length && <li className="px-2 pb-1 pt-3 text-[11.5px] font-semibold text-slate-500">As players have them</li>}
        {found.filter((g) => !theirs.includes(g)).map(row)}
      </ul>
      {state.you.canChange && (
        <div className="border-t border-slate-200 p-2">
          {state.behind && <p className="px-2 pb-1.5 text-[12px] leading-snug text-amber-800">Not the newest games yet. {state.behind}</p>}
          <button type="button" onClick={() => void update()} disabled={updating || state.busy !== null} className="flex h-8 w-full items-center gap-2 rounded-lg px-2 text-[13px] text-slate-600 transition hover:bg-slate-200/70 hover:text-slate-950 disabled:opacity-50"><RefreshCw className={cn('size-3.5', updating && 'animate-spin')} aria-hidden />Get the latest games</button>
        </div>
      )}
    </nav>
  );
}

function RailRow({ active, onClick, name, count, busy }: { active: boolean; onClick: () => void; name: string; count?: number; busy: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-current={active || undefined} className={cn('flex h-8 w-full items-center justify-between gap-2 rounded-lg px-2 text-left text-[13.5px] transition', active ? 'bg-slate-900 font-medium text-white' : 'text-slate-700 hover:bg-slate-200/70 hover:text-slate-950')}>
      <span className="truncate">{name}</span>
      {busy ? <Loader2 className="size-3.5 shrink-0 animate-spin" aria-label="Claude is working on it" /> : count !== undefined && <span className={cn('text-[11.5px] tabular-nums', active ? 'text-white/70' : 'text-slate-500')} title={`${count} screens`}>{count}</span>}
    </button>
  );
}

function NewGame({ open, onClose, client, onMade }: { open: boolean; onClose: () => void; client: StudioClient; onMade: (key: string) => void }) {
  const [name, setName] = useState('');
  const [idea, setIdea] = useState('');
  const [busy, setBusy] = useState(false);
  const make = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { key } = await client.newGame(name, idea);
      onMade(key);
      setName('');
      setIdea('');
      onClose();
    } catch (err) {
      complain(err);
    }
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>New game</DialogTitle>
          <DialogDescription>Tell the idea the way you would tell a friend. Claude makes a first version you can play against a bot, and you go on from there in the chat.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void make(e)} className="space-y-3">
          <Input value={name} onChange={(e) => setName(e.target.value)} disabled={busy} maxLength={60} required aria-label="Name" placeholder="Name of the game" />
          <Textarea value={idea} onChange={(e) => setIdea(e.target.value)} disabled={busy} rows={7} maxLength={12000} required aria-label="The idea" placeholder="What do you do in it, how do you win, how long does it last? Mention a game it should feel like." />
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" disabled={busy || !name.trim() || !idea.trim()}>{busy && <Loader2 className="size-4 animate-spin" />}Make it</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Centre({ gameKey, madeName, game, games, fresh, pane, wide, onWide, locale, onLocale, chatRead, chatLoading, onOpen, state, client, lost, messages, as, onAs, text, onText }: {
  gameKey: string; /** Set for a game made here that is not in the copy. */ madeName?: string; game?: StudioGame; games: StudioGame[] | null; /** The list is the one of right now, not of the last visit. */ fresh: boolean; pane: Pane; wide: boolean; onWide: (wide: boolean) => void; locale: string; onLocale: (locale: string) => void; chatRead: boolean; chatLoading: boolean; onOpen: (key: string) => void; state: StudioState; client: StudioClient; lost: string | null; messages: Parameters<typeof Chat>[0]['messages']; as: string | null; onAs: (email: string) => void; text: string; onText: Parameters<typeof Chat>[0]['onText'];
}) {
  const [tab, setTab] = useState<Tab>('play');
  const [flowId, setFlowId] = useState<string | null>(null);
  const [run, setRun] = useState(0);
  const [sharing, setSharing] = useState(false);
  const flow = game?.flows.find((f) => f.id === flowId) ?? game?.flows.find((f) => f.kind === 'play') ?? game?.flows[0];
  const at = game && flow ? game.flows.indexOf(flow) : 0;
  const groups = useMemo(() => {
    const by = new Map<string, StudioFlow[]>();
    for (const f of game?.flows ?? []) { const k = f.kind === 'play' ? 'Play against bots' : f.group; by.set(k, [...(by.get(k) ?? []), f]); }
    return [...by].sort(([a], [b]) => Number(b === 'Play against bots') - Number(a === 'Play against bots'));
  }, [game]);
  // Each time the game gets something new, it is opened again, so that a changed rule is played from the beginning. That
  // can be before Claude has finished; finishing alone changes nothing in it.
  const changes = messages.filter((m) => m.change || m.shown).map((m) => `${m.id}:${m.shown ?? 1}${m.change?.undone ? '-' : ''}`).join();
  // The changes that were there when the chat had been read are in the game already.
  const [before, setBefore] = useState<string | null>(null);
  if (chatRead && before === null) setBefore(changes);
  const changed = before === null || changes === before ? '' : changes;
  const playable = game?.flows.some((f) => f.kind === 'play') ?? false;
  const all = gameKey === ALL;
  const name = all ? 'All games' : (game?.name ?? madeName ?? 'New game');
  const shares = state.shares.filter((s) => s.game === gameKey).length;
  const sizes = <Switch label="Screen size" value={wide ? 'web' : 'phone'} onChange={(v) => onWide(v === 'web')} options={[['phone', 'Phone', <Smartphone key="p" className="size-3.5" aria-hidden />], ['web', 'Web', <Monitor key="w" className="size-3.5" aria-hidden />]]} />;
  const picture: PictureOf = (o) => `${state.pictures}?${new URLSearchParams({ game: o.game, ...(o.flow ? { flow: o.flow } : {}), ...(o.wide ? { wide: '1' } : {}), locale: o.locale, v: o.version })}`;
  /** What the game opens on, seen first in its picture. */
  const startOf = (g: StudioGame) => (g.flows.find((f) => f.kind === 'play') ?? g.flows[0])?.id;
  const still = (id: string) => picture({ game: gameKey, version: game?.version ?? '', flow: id, wide, locale });
  // The ones next to this one, so that going through them never waits.
  const near = tab === 'play' && game ? [game.flows[at - 1], game.flows[at + 1]].flatMap((f) => (f ? [still(f.id)] : [])).join(' ') : '';
  // Right after a change they would have to be taken first, while the changed game is loading.
  const pictured = useRef(game?.version);
  useEffect(() => {
    const later = pictured.current !== undefined && pictured.current !== game?.version;
    const fetchAll = setTimeout(() => { pictured.current = game?.version; for (const src of near.split(' ').filter(Boolean)) fetchPicture(src); }, later ? 60_000 : 0);
    return () => clearTimeout(fetchAll);
  }, [near, game?.version]);
  const step = (by: number) => { const next = game?.flows[at + by]; if (next) setFlowId(next.id); };
  const screenName = flow && (wide ? `${flow.name} (web)` : flow.name);

  return (
    <>
      <section aria-label={name} className={cn('flex min-h-0 min-w-0 flex-col bg-white', pane !== 'game' && 'max-lg:hidden')}>
        <header className="flex h-[52px] shrink-0 items-center gap-3 border-b border-slate-200 px-4 max-lg:gap-2 max-lg:px-2">
          <h2 className="truncate max-lg:hidden font-display text-[16px] font-semibold text-slate-950">{name}</h2>
          {!all && <div role="tablist" aria-label="View" className="flex shrink-0 rounded-lg bg-slate-100 p-0.5">
            {([['play', 'Play'], ['screens', 'Screens'], ['concepts', shares ? `Shared ${shares}` : 'Shared']] as Array<[Tab, string]>).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cn('h-7 whitespace-nowrap rounded-md px-3 text-[13px] font-medium transition max-sm:px-2', tab === id ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-950')}>{label}</button>
            ))}
          </div>}
          <span className="flex-1" />
          {(all || tab === 'screens') && games && sizes}
          <select value={locale} onChange={(e) => onLocale(e.target.value)} aria-label="Language" className="h-8 min-w-0 rounded-lg max-sm:w-[88px] border border-slate-200 bg-white px-2 text-[13px] text-slate-800">{LANGUAGES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select>
          {state.you.canChange && !all && <Button size="sm" aria-label="Share" onClick={() => setSharing(true)} disabled={!playable} title={game && !playable ? 'This game has nothing to play here yet, so there is nothing to share' : undefined}><Send className="size-3.5" /><span className="max-sm:hidden">Share</span></Button>}
        </header>
        {!games ? <Placeholders wide={wide} /> : all ? (
          <Screens wide={wide} empty={{ group: `${state.person}’s games`, text: 'Nothing made or changed yet. A new game, or a game with changes in it, shows up here for everybody.' }} shots={games.map((g): Shot => { const start = startOf(g); return { id: g.key, name: g.name, group: isTheirs(state, g.key) ? `${state.person}’s games` : 'As players have them', picture: start ? picture({ game: g.key, version: g.version, wide, locale }) : null, label: state.made.some((m) => m.key === g.key) ? 'New' : state.touched.includes(g.key) ? 'Changed' : undefined, // Only what the service has ready: the rest it would have to take for everybody who moves the mouse across.
            next: start && !wide && locale === 'en' ? picture({ game: g.key, version: g.version, flow: start, wide, locale }) : undefined, onOpen: () => onOpen(g.key) }; })} />
        ) : tab === 'concepts' && (game || madeName) ? (
          <Concepts game={gameKey} gameName={name} state={state} client={client} onShare={playable ? () => setSharing(true) : null} />
        ) : !game ? (!fresh ? <Placeholders wide={wide} /> : madeName && state.busy?.game !== gameKey ? <div className="p-6"><EmptyState>{state.made.some((m) => m.key === gameKey) ? `${madeName} is not in this copy: making it was undone or did not finish. “New game” with the same name makes it again, and this chat goes on.` : `Players no longer have ${madeName}, so it cannot be opened. Its chat is still here, and its changes can be undone in it.`}</EmptyState></div> : <Opening>Claude is setting up the new game…</Opening>) : tab === 'screens' ? (
          <Screens wide={wide} shots={game.flows.map((f): Shot => ({ id: f.id, name: f.name, group: f.group, note: f.note, picture: still(f.id), label: f.kind === 'play' && game.flows.some((x) => x.kind === 'screen') ? 'Play' : undefined, onOpen: () => { setFlowId(f.id); setTab('play'); } }))} />
        ) : flow && (
          <div className="flex min-h-0 flex-1 flex-col bg-slate-100/70">
            <div className="flex shrink-0 items-center gap-1 px-3 py-2">
              <button type="button" className={ICON_BUTTON} aria-label="Previous screen" disabled={at === 0} onClick={() => step(-1)}><ChevronLeft className="size-4" /></button>
              <select value={flow.id} onChange={(e) => setFlowId(e.target.value)} aria-label="What to open" className="h-8 min-w-0 max-w-sm flex-1 truncate rounded-lg border border-slate-200 bg-white px-2 text-[13px] font-medium text-slate-900">
                {groups.map(([label, flows]) => <optgroup key={label} label={label}>{flows.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</optgroup>)}
              </select>
              <button type="button" className={ICON_BUTTON} aria-label="Next screen" disabled={at === game.flows.length - 1} onClick={() => step(1)}><ChevronRight className="size-4" /></button>
              <span className="ml-1 mr-auto whitespace-nowrap text-[12px] tabular-nums text-slate-500 max-sm:hidden">{at + 1} / {game.flows.length}</span>
              <span className="max-sm:hidden">{sizes}</span>
              <button type="button" className={ICON_BUTTON} aria-label="Start again" title="Start again" onClick={() => setRun((r) => r + 1)}><RotateCcw className="size-4" /></button>
              <a className={ICON_BUTTON} aria-label="Open in its own window" title="Open in its own window" href={`${state.preview}${flow.path}&locale=${locale}`} target="_blank" rel="noreferrer"><ExternalLink className="size-4" /></a>
            </div>
            {flow.hint && <p className="shrink-0 px-4 pb-2 text-center text-[12.5px] leading-snug text-slate-600">{flow.hint}</p>}
            <div className="flex min-h-0 flex-1 px-3 pb-3 max-sm:p-0"><Player run={run} changed={changed} origin={state.preview} picture={still(flow.id)} cover={picture({ game: gameKey, version: game.version, wide, locale })} flow={flow} locale={locale} wide={wide} /></div>
          </div>
        )}
      </section>
      <aside className={cn('flex min-h-0 flex-col border-l border-slate-200 bg-white max-lg:border-l-0', pane !== 'claude' && 'max-lg:hidden')}>
        <header className="flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-4">
          <div className="min-w-0">
            <p className="text-[14px] font-semibold leading-tight text-slate-950">Claude</p>
            <p className="truncate text-[12px] leading-tight text-slate-500">{lost ?? { own: 'Connected to a Claude account', computer: 'This computer’s account', none: 'Not connected yet' }[state.claude]}</p>
          </div>
          {state.share === 'hosted' && state.claude === 'own' && state.you.canChange && <button type="button" onClick={() => void client.disconnect().catch(complain)} disabled={state.busy !== null} className="shrink-0 rounded-md px-2 py-1 text-[12px] text-slate-600 hover:bg-slate-100 hover:text-slate-950 disabled:opacity-50">Disconnect</button>}
          {studioPeople.length > 1 && <select value={as ?? ''} onChange={(e) => onAs(e.target.value)} aria-label="See it as" title="Local preview: see it as" className="h-7 max-w-36 rounded-md border border-slate-200 bg-white px-1.5 text-[12px] text-slate-700">{studioPeople.map((p) => <option key={p} value={p}>as {p.split('@')[0]}</option>)}</select>}
        </header>
        {state.claude === 'none' && <ConnectClaude client={client} person={state.person} mine={state.you.canChange} />}
        <Chat game={gameKey} gameName={name} flow={tab === 'play' ? flow?.id : undefined} screen={tab === 'play' ? screenName : undefined} state={state} messages={messages} client={client} text={text} onText={onText} loading={chatLoading} />
      </aside>
      <ShareDialog open={sharing} onClose={() => setSharing(false)} game={gameKey} gameName={name} state={state} client={client} />
    </>
  );
}
