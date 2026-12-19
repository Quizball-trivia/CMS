'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Pause, Play, RotateCcw, RotateCw } from 'lucide-react';
import { useAskComedian, useHarnessComedian, useReactToComedian } from '@/hooks';
import { cn } from '@/lib/utils';
import type { HarnessComedianAudio, HarnessComedianReaction, HarnessComedianSet } from '@/types';
import { errorMessage } from './hq-ui';

// ARCHIVED (19 Dec 2026): the home page no longer shows him and his agent writes nothing. Kept so he can come back.
//
// The comedian opens the HQ home page: a grumpy stand-up who roasts the company
// with its real numbers, in Georgian, once a day. His words and the words around
// them are Georgian; the rest of HQ stays English. A roast is not read, it is
// heard: press play and he says it a sentence at a time. The team marks a roast
// "laughed" or "crickets" (everyone sees who did), and he is shown the counts
// the next day. Earlier roasts are one press away and play the same way.

const MONTHS = ['იანვარი', 'თებერვალი', 'მარტი', 'აპრილი', 'მაისი', 'ივნისი', 'ივლისი', 'აგვისტო', 'სექტემბერი', 'ოქტომბერი', 'ნოემბერი', 'დეკემბერი'];

/** "1 დეკემბერი" from a YYYY-MM-DD day. Spelled out here: not every browser carries Georgian month names. */
export function georgianDay(day: string): string {
  const [, m, d] = day.split('-').map(Number);
  const month = MONTHS[(m ?? 0) - 1];
  return month && d ? `${d} ${month}` : day;
}

const MARKS: Array<{ key: HarnessComedianReaction; emoji: string; label: string; by: 'laughedBy' | 'cricketsBy' }> = [
  { key: 'laughed', emoji: '😂', label: 'გამეცინა', by: 'laughedBy' },
  { key: 'crickets', emoji: '🦗', label: 'ჭრიჭინები', by: 'cricketsBy' },
];

function Marks({ set }: { set: HarnessComedianSet }) {
  const react = useReactToComedian();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-start gap-x-5 gap-y-2">
        {MARKS.map((m) => {
          const mine = set.mine === m.key;
          const names = set[m.by] ?? [];
          return (
            <div key={m.key} className="flex items-center gap-2">
              <button
                type="button"
                aria-pressed={mine}
                disabled={react.isPending}
                // A second press on your own mark takes it back.
                onClick={() => react.mutate({ id: set.id, reaction: mine ? null : m.key })}
                className={cn(
                  'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition disabled:opacity-60',
                  mine ? 'border-amber-400 bg-amber-100 text-amber-950' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                )}
              >
                <span aria-hidden>{m.emoji}</span>
                {m.label}
                <span className="tabular-nums text-slate-500">{set[m.key]}</span>
              </button>
              {/* Not a secret ballot: the whole team sees who laughed and who did not. */}
              {names.length > 0 && <span className="text-[13px] text-slate-600">{names.join(', ')}</span>}
            </div>
          );
        })}
      </div>
      {react.error && <p className="text-[13px] text-red-700">{errorMessage(react.error, 'Could not save that.')}</p>}
    </div>
  );
}

function Facts({ facts }: { facts: string[] }) {
  if (!facts.length) return null;
  return (
    <details className="group rounded-xl bg-slate-50 px-4 py-3 text-[13px] text-slate-700">
      <summary className="cursor-pointer select-none font-medium text-slate-900">სამწუხაროდ, სიმართლეა ({facts.length})</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5 leading-relaxed">
        {facts.map((f, i) => (
          <li key={i}>{f}</li>
        ))}
      </ul>
    </details>
  );
}

// ── his delivery ───────────────────────────────────────────────────────────
// A roast is a small show. Press play: the spot comes up on him, he says the
// roast a sentence at a time, and after each bit's last sentence (the punchline)
// he holds the stare for a moment, then laughs at his own joke with the room
// before the next bit. The listener can stop him and step back or forward.

export interface Beat {
  /** Which bit of the roast it belongs to. */
  bit: number;
  text: string;
  /** The last sentence of its bit: the punchline. */
  punch: boolean;
}

/** Pure: a roast's bits cut into the sentences he says one at a time. */
export function beatsOf(lines: string[]): Beat[] {
  return lines.flatMap((line, bit) => {
    // A sentence ends at . ! ? or …, with a closing quote if it has one, before a space.
    const parts = line.split(/(?<=[.!?…]["“”»]?)\s+/u).map((x) => x.trim()).filter(Boolean);
    return parts.map((text, i) => ({ bit, text, punch: i === parts.length - 1 }));
  });
}

/**
 * Pure: the clock of one sentence, in milliseconds. `say`: how long he talks. Then either a breath (`rest`) or,
 * after a punchline, the stare (`hold`) and the laugh (`laugh`).
 */
export function timing(beat: Beat): { say: number; rest: number; hold: number; laugh: number } {
  // Slow enough to read each sentence before the next one: the owner could not keep up with a faster clock.
  const say = Math.min(5200, Math.max(1200, beat.text.length * 75));
  return beat.punch ? { say, rest: 0, hold: 900, laugh: 1800 } : { say, rest: 500, hold: 0, laugh: 0 };
}

/**
 * Pure: where he is in a recorded roast at `t` seconds: how many sentences are out, and whether he is saying the
 * newest one (0) or laughing after it (2). With a voice there is no stare: the recording carries its own pauses.
 */
export function atTime(marks: HarnessComedianAudio['beats'], t: number): { shown: number; part: number } {
  let shown = 0;
  while (shown < marks.length && marks[shown]!.at <= t) shown++;
  const laughAt = shown > 0 ? marks[shown - 1]!.laughAt : undefined;
  return { shown, part: laughAt !== undefined && t >= laughAt ? 2 : 0 };
}

// His animations: strips of frames rendered from one 3D figure (scripts/hq-comedian/avto.py).
/** The room around a recorded roast: the same three sounds every night, kept with the site. */
const ROOM = { room: '/hq/comedian/room.mp3', chuckle: '/hq/comedian/chuckle.mp3', laugh: '/hq/comedian/laugh.mp3' } as const;

const POSES = ['idle', 'talk', 'punch', 'laugh'] as const;
type Pose = (typeof POSES)[number] | 'speak';
/** The frames of the strip for a recorded voice: four moments of his gesture, each with four openings of the mouth. */
const SPEAK_FRAMES = 16;

/** `still`: he holds the frame he is on (the breath between two sentences), instead of dropping the microphone and lifting it again. */
function Figure({ pose, still, speak }: { pose: Pose; still: boolean; speak: number | null }) {
  return (
    <div className={cn('hq-avto relative aspect-[3/4] h-full', still && 'hq-avto-still')} aria-hidden>
      {/* Only a roast with a recorded voice has this one: its frame is chosen by how loud he is at that moment. */}
      {speak !== null && (
        <div
          className={cn('absolute inset-0', pose === 'speak' ? 'opacity-100' : 'opacity-0')}
          style={{ backgroundImage: 'url(/hq/comedian/speak.webp)', backgroundSize: `${SPEAK_FRAMES * 100}% 100%`, backgroundPosition: `${(speak / (SPEAK_FRAMES - 1)) * 100}% 0` }}
        />
      )}
      {POSES.map((p) => (
        // All four are always there (so none has to load mid-joke) and exactly one shows: they are see-through
        // around him, and two at once would give him four arms.
        <div key={p} className={cn('absolute inset-0', `hq-avto-${p}`, p === pose ? 'opacity-100' : 'opacity-0')} style={{ backgroundImage: `url(/hq/comedian/${p}.webp)` }} />
      ))}
    </div>
  );
}

/** How far through the roast he is: one dot a bit. */
function Bits({ total, done }: { total: number; done: number }) {
  return (
    <div className="flex gap-1.5" aria-hidden>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cn('h-1.5 w-5 rounded-full transition-colors duration-500', i < done ? 'bg-amber-400' : 'bg-white/15')} />
      ))}
    </div>
  );
}

const LAUGHS = [8, 22, 37, 51, 66, 80, 91];

/** One roast on his stage. */
function Delivery({ set, onPlay }: { set: HarnessComedianSet; onPlay: () => void }) {
  const beats = useMemo(() => beatsOf(set.lines), [set.lines]);
  const total = beats.length;
  const [playing, setPlaying] = useState(false);
  /** `shown`: how many sentences are out. `part` of the newest one: 0 he is saying it, 1 the breath or the stare after it, 2 the laugh. */
  const [at, setAt] = useState({ shown: 0, part: 0 });
  const [heard, setHeard] = useState(false);
  // His voice, when this roast has one whose marks fit its sentences: then the recording keeps the time, not a clock.
  const voice = set.audio && set.audio.beats.length === total ? set.audio : null;
  const sound = useRef<HTMLAudioElement | null>(null);
  /** Which frame of his talking strip is up while a recording plays: gesture moment * 4 + how far his mouth is open. */
  const [mouth, setMouth] = useState(0);
  /** He has been stopped mid-roast by the listener, and waits. */
  const [paused, setPaused] = useState(false);
  /** How far through a recording he is, 0 to 1 (a roast without one goes by its sentences). */
  const [played, setPlayed] = useState(0);
  /** The listener's hands on a recording while it plays: stop and go, and a jump of some seconds either way. */
  const deck = useRef<{ toggle: () => void; jump: (seconds: number) => void } | null>(null);
  /** He was not played (the reader wants nothing moving): the roast is laid out as text instead. */
  const [asText, setAsText] = useState(false);
  const { shown, part } = at;

  useEffect(() => {
    if (!playing || !voice) return;
    const audio = new Audio();
    // The recording comes from the storage's own address. Asked for this way it may be listened to as it plays (for
    // his mouth); asked for plainly, a browser would play it through the listener as silence.
    audio.crossOrigin = 'anonymous';
    audio.src = voice.url;
    sound.current = audio;
    let frame = 0;
    // Once this effect is taken down nothing of it may run again: not a frame that was already asked for, and not
    // the start of the recording if that only succeeds afterwards.
    let alive = true;
    const done = () => {
      if (!alive) return;
      setPlaying(false);
      setHeard(true);
    };

    // His mouth follows his voice: the recording is listened to as it plays, and the louder it is the wider he opens.
    // Where the browser will not let it be listened to, the mouth stays shut and the gesture alone moves.
    let ears: { ctx: AudioContext; node: AnalyserNode; wave: Uint8Array<ArrayBuffer> } | null = null;
    try {
      const ctx = new AudioContext();
      const node = ctx.createAnalyser();
      node.fftSize = 1024;
      ctx.createMediaElementSource(audio).connect(node);
      node.connect(ctx.destination);
      void ctx.resume();
      ears = { ctx, node, wave: new Uint8Array(node.fftSize) };
    } catch {
      ears = null;
    }
    let loud = 0;
    let loudest = 0.08;

    // The room: its murmur under everything, a few chuckles as a punchline comes, the big laugh when it lands.
    // All three players are made now, while the press on play still counts as the listener's say-so: a browser that
    // asks for that per sound (phones do) would refuse one made later. Each is started silent once, then held.
    const player = (url: string, loop = false) => {
      const a = new Audio(url);
      a.loop = loop;
      a.muted = true;
      void a.play().then(
        () => {
          if (loop) return;
          a.pause();
          a.currentTime = 0;
        },
        () => undefined,
      );
      return a;
    };
    const murmur = player(voice.crowd?.room ?? ROOM.room, true);
    const chuckle = player(voice.crowd?.chuckle ?? ROOM.chuckle);
    const laugh = player(voice.crowd?.laugh ?? ROOM.laugh);
    murmur.volume = 0.2;
    murmur.muted = false;
    // The room's sounds that were stopped along with him (he is waiting for more of the recording, or the listener
    // stopped him) and go on when he does.
    let held: HTMLAudioElement[] = [];
    const start = (a: HTMLAudioElement, volume: number) => {
      a.pause();
      a.currentTime = 0;
      a.volume = volume;
      a.muted = false;
      // A sound that falls due while he is stopped (the listener stepped to it) waits with him.
      if (audio.paused) {
        if (!held.includes(a)) held.push(a);
      } else void a.play().catch(() => undefined);
    };
    let laughFrom: number | null = null;
    let chuckledAt = -1;
    let laughedAt = -1;

    // Where he is, and what the room does about it. This goes by the recording's own clock and is asked both by the
    // recording as it plays (which goes on in a hidden tab) and by every drawn frame (which does not).
    const keepUp = () => {
      const t = audio.currentTime;
      if (!alive) return t;
      const part = audio.duration > 0 ? Math.min(1, t / audio.duration) : 0;
      setPlayed((was) => (Math.abs(was - part) > 0.004 ? part : was));
      const next = atTime(voice.beats, t);
      setAt((was) => (was.shown === next.shown && was.part === next.part ? was : next));
      const mark = next.shown > 0 ? voice.beats[next.shown - 1] : undefined;
      if (mark?.laughAt !== undefined) {
        if (chuckledAt !== next.shown) {
          chuckledAt = next.shown;
          start(chuckle, 0.4);
        }
        if (t >= mark.laughAt && laughedAt !== next.shown) {
          laughedAt = next.shown;
          chuckle.pause();
          // One laugh at a time: a new punchline starts it over rather than piling a second on the first.
          start(laugh, 0.8);
          laughFrom = t;
        }
      }
      // The laugh dies down under his next line instead of covering it.
      if (laughFrom !== null) {
        const left = Math.min(1, Math.max(0, 1 - (t - laughFrom - 2.2) / 3));
        laugh.volume = 0.8 * left;
        if (left === 0) {
          laugh.pause();
          laughFrom = null;
        }
      }
      return t;
    };

    const follow = () => {
      if (!alive) return;
      const t = keepUp();
      if (ears) {
        ears.node.getByteTimeDomainData(ears.wave);
        let sum = 0;
        for (const v of ears.wave) sum += ((v - 128) / 128) ** 2;
        const now = Math.sqrt(sum / ears.wave.length);
        loudest = Math.max(loudest * 0.9995, now);
        loud = loud * 0.5 + (now / loudest) * 0.5;
      }
      const open = loud < 0.1 ? 0 : loud < 0.28 ? 1 : loud < 0.52 ? 2 : 3;
      setMouth((Math.floor(t / 0.45) % 4) * 4 + open);
      frame = window.requestAnimationFrame(follow);
    };
    audio.addEventListener('timeupdate', keepUp);
    const room = [murmur, chuckle, laugh];
    // When the recording has to stop and wait for more of itself, the room waits with it, and goes on when it does:
    // otherwise a laugh would run out while he stands silent.
    const hold = () => {
      // Whatever was already waiting keeps waiting: being stopped twice (out of recording, then by the listener)
      // must not forget the murmur that the first stop put aside.
      for (const a of room) if (!a.paused && !a.muted && !held.includes(a)) held.push(a);
      for (const a of held) a.pause();
    };
    const resume = () => {
      for (const a of held) void a.play().catch(() => undefined);
      held = [];
    };
    audio.addEventListener('waiting', hold);
    // Stopped by the listener: the room stops with him, and "playing" (above) brings it back when he goes on.
    const stopped = () => {
      hold();
      if (alive && !audio.ended) setPaused(true);
    };
    const going = () => {
      resume();
      if (!alive) return;
      setPaused(false);
      // His mouth and the captions start following from the first moment he is really playing, however that came
      // about: straight away, or after the listener stopped him while the recording was still loading.
      if (!frame) frame = window.requestAnimationFrame(follow);
    };
    // Asked to go on: the button says so at once, even if he first has to wait for more of the recording. (Otherwise a
    // second press in that wait would read as "stop" and cancel the first.)
    const asked = () => {
      if (alive) setPaused(false);
    };
    audio.addEventListener('pause', stopped);
    audio.addEventListener('play', asked);
    audio.addEventListener('playing', going);
    deck.current = {
      toggle: () => {
        if (audio.paused)
          audio.play().catch((err: unknown) => {
            // He could not go on after all (and it was not the listener stopping him again): the button says stopped.
            if (alive && (err as { name?: string } | null)?.name !== 'AbortError') setPaused(true);
          });
        else audio.pause();
      },
      jump: (seconds) => {
        const end = Number.isFinite(audio.duration) ? audio.duration - 0.3 : Infinity;
        audio.currentTime = Math.max(0, Math.min(end, audio.currentTime + seconds));
        // Wherever he lands, the room starts clean: no laugh left over from where he was, and none set off for a
        // punchline he has landed after. The sentence he lands in keeps its own laugh if that is still to come.
        chuckle.pause();
        laugh.pause();
        laughFrom = null;
        held = held.filter((a) => a === murmur);
        const t = audio.currentTime;
        const shown = atTime(voice.beats, t).shown;
        const mark = shown > 0 ? voice.beats[shown - 1] : undefined;
        chuckledAt = shown;
        laughedAt = mark?.laughAt !== undefined && t > mark.laughAt + 0.4 ? shown : -1;
        keepUp();
      },
    };
    audio.addEventListener('ended', done);
    // A recording that cannot be played (gone, or the browser refuses) must not leave him standing there mute.
    audio.addEventListener('error', done);
    audio.play().catch((err: unknown) => {
      // Stopped by the listener before it had loaded: that is a pause, not a failure, and play brings it back.
      if ((err as { name?: string } | null)?.name === 'AbortError') return;
      done();
    });
    return () => {
      alive = false;
      window.cancelAnimationFrame(frame);
      audio.removeEventListener('waiting', hold);
      audio.removeEventListener('pause', stopped);
      audio.removeEventListener('play', asked);
      audio.removeEventListener('playing', going);
      deck.current = null;
      audio.removeEventListener('ended', done);
      audio.removeEventListener('timeupdate', keepUp);
      audio.removeEventListener('error', done);
      audio.pause();
      for (const a of room) a.pause();
      void ears?.ctx.close();
      sound.current = null;
    };
  }, [playing, voice]);

  useEffect(() => {
    if (!playing || voice || paused) return;
    let ms: number;
    let next: () => void;
    const on = () => {
      if (shown < total) setAt({ shown: shown + 1, part: 0 });
      else {
        setPlaying(false);
        setHeard(true);
      }
    };
    if (shown === 0) [ms, next] = [1100, on]; // the lights come up first
    else {
      const b = beats[shown - 1]!;
      const t = timing(b);
      if (part === 0) [ms, next] = [t.say, () => setAt({ shown, part: 1 })];
      else if (part === 1) [ms, next] = b.punch ? [t.hold, () => setAt({ shown, part: 2 })] : [t.rest, on];
      else [ms, next] = [t.laugh, on];
    }
    const timer = window.setTimeout(next, ms);
    return () => window.clearTimeout(timer);
  }, [beats, part, paused, playing, shown, total, voice]);

  const play = () => {
    // Someone who asked their system for no motion gets the roast as text, with nothing moving.
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setAsText(true);
      setHeard(true);
      return;
    }
    setAt({ shown: 0, part: 0 });
    setPaused(false);
    setPlayed(0);
    setPlaying(true);
  };
  // The listener's controls. With a recording they act on it (five seconds either way); without one they act on the
  // clock that says the roast, a sentence either way.
  const toggle = () => (voice ? deck.current?.toggle() : setPaused((p) => !p));
  const jump = (way: -1 | 1) =>
    voice ? deck.current?.jump(way * 5) : setAt((a) => ({ shown: Math.max(1, Math.min(total, a.shown + way)), part: 0 }));
  const start = () => {
    // From here on this is the roast on the stage, even if a newer one is written while he is saying it.
    onPlay();
    play();
  };

  const now = playing && shown > 0 ? beats[shown - 1]! : null;
  const pose: Pose = !now ? 'idle' : part === 2 ? 'laugh' : part === 1 && now.punch ? 'punch' : voice ? 'speak' : 'talk';
  const breath = !!now && ((part === 1 && !now.punch) || paused);
  const laughing = !!now && part === 2 && !paused;
  // What is on the caption: the sentence he is on, under the two before it from the same bit.
  const before = now ? beats.slice(0, shown - 1).filter((b) => b.bit === now.bit).slice(-2) : [];
  const bitsDone = now ? now.bit + (part > 0 && now.punch ? 1 : 0) : heard ? set.lines.length : 0;
  return (
    <div className="space-y-4">
      <div className={cn('hq-stage relative isolate overflow-hidden rounded-2xl', playing && 'hq-stage-live')}>
        <div className="hq-stage-wall absolute inset-0 -z-10" aria-hidden />
        <div className="hq-stage-floor absolute inset-x-0 bottom-0 -z-10 h-[26%]" aria-hidden />
        <div className="hq-stage-curtain absolute inset-y-0 left-0 w-[7%]" aria-hidden />
        <div className="hq-stage-curtain absolute inset-y-0 right-0 w-[7%] -scale-x-100" aria-hidden />
        <div className="hq-stage-spot absolute -top-[6%] bottom-[10%] left-1/2 w-[92%] -translate-x-1/2 sm:left-[27%] sm:w-[46%]" aria-hidden />

        <div className="absolute left-[10%] right-[10%] top-4 flex items-center justify-between gap-3 sm:top-5">
          <Bits total={set.lines.length} done={bitsDone} />
          <span className="hq-neon text-[13px] font-bold uppercase tracking-[0.22em]" aria-hidden>
            როასტი · {georgianDay(set.day)}
          </span>
        </div>

        <div className="relative grid min-h-[30rem] grid-rows-[15rem_1fr] px-[9%] pb-14 pt-12 sm:min-h-[27rem] sm:grid-cols-[minmax(0,36%)_1fr] sm:grid-rows-1 sm:gap-6 sm:pb-16 sm:pt-14">
          <div className="flex items-end justify-center">
            <div className="hq-avto-floor h-[15rem] sm:h-[21.5rem]">
              {/* A new pose lands with a small bounce, so the change of drawing reads as a move. */}
              <div key={pose === 'idle' ? 'idle' : pose === 'talk' || pose === 'speak' ? `talk-${now?.bit}` : `${pose}-${shown}`} className={cn('h-full', pose === 'idle' ? 'hq-avto-breathe' : 'hq-avto-land')}>
                <Figure pose={pose} still={breath} speak={voice ? mouth : null} />
              </div>
            </div>
          </div>

          <div lang="ka" aria-live="polite" className="flex min-w-0 flex-col justify-center pt-4 sm:pt-0">
            {now ? (
              <div key={now.bit} className="hq-caption space-y-2">
                {before.map((b, i) => (
                  <p key={`${now.bit}-${shown - before.length + i}`} className={cn('text-[15px] leading-snug transition-colors duration-500 sm:text-[17px]', i === before.length - 1 ? 'text-white/60' : 'text-white/40')}>
                    {b.text}
                  </p>
                ))}
                <p key={shown} className={cn('hq-say text-balance font-semibold leading-tight', now.punch ? 'hq-punch text-[26px] text-amber-300 sm:text-[34px]' : 'text-[22px] text-white sm:text-[28px]')}>
                  {now.text}
                </p>
              </div>
            ) : (
              !playing && (
                <div className="flex flex-col items-center gap-4 sm:items-start">
                  <p className="text-[13px] font-medium uppercase tracking-[0.2em] text-white/50" aria-hidden>
                    {heard ? 'მორჩა. ტაში არ არის საჭირო.' : 'სცენაზეა'}
                  </p>
                  {/* With nothing moving there is nothing to play again. */}
                  {!asText && (
                    <button type="button" onClick={start} className="hq-play group inline-flex items-center gap-3 rounded-full bg-amber-400 py-2.5 pl-2.5 pr-6 text-[16px] font-bold text-amber-950 transition hover:bg-amber-300">
                      <span className="grid size-11 place-items-center rounded-full bg-amber-950 text-amber-300 transition group-hover:scale-105">
                        <Play className="size-5 translate-x-px" aria-hidden fill="currentColor" />
                      </span>
                      {heard ? 'კიდევ ერთხელ' : 'მოუსმინე'}
                    </button>
                  )}
                </div>
              )
            )}
          </div>
        </div>

        {/* While he is on: stop and go, and a step back or forward. Under them, how far through he is. */}
        {playing && (
          <>
            <div className="absolute inset-x-0 bottom-3 z-[4] flex items-center justify-center gap-2">
              <button type="button" onClick={() => jump(-1)} aria-label={voice ? '5 წამით უკან' : 'წინა წინადადება'} className="hq-deck">
                <RotateCcw className="size-4" aria-hidden />
                {voice && <span aria-hidden>5</span>}
              </button>
              <button type="button" onClick={toggle} aria-label={paused ? 'გაგრძელება' : 'პაუზა'} aria-pressed={paused} className="hq-deck hq-deck-main">
                {paused ? <Play className="size-5 translate-x-px" aria-hidden fill="currentColor" /> : <Pause className="size-5" aria-hidden fill="currentColor" />}
              </button>
              <button type="button" onClick={() => jump(1)} aria-label={voice ? '5 წამით წინ' : 'შემდეგი წინადადება'} className="hq-deck">
                {voice && <span aria-hidden>5</span>}
                <RotateCw className="size-4" aria-hidden />
              </button>
            </div>
            <div className="absolute inset-x-0 bottom-0 z-[4] h-1 bg-white/10" aria-hidden>
              <div className="h-full bg-amber-400 transition-[width] duration-300" style={{ width: `${(voice ? played : total ? shown / total : 0) * 100}%` }} />
            </div>
          </>
        )}

        {/* The room: heads in the dark, and what they think of a punchline. */}
        <div className={cn('hq-crowd absolute inset-x-0 bottom-0 h-12', laughing && 'hq-crowd-laugh')} aria-hidden />
        {laughing && (
          <div key={shown} className="pointer-events-none absolute inset-x-0 bottom-6 h-40" aria-hidden>
            {LAUGHS.map((left, i) => (
              <span key={left} className="hq-ha absolute bottom-0 text-2xl" style={{ left: `${left}%`, animationDelay: `${(i * 137) % 600}ms` }}>
                {i % 3 === 1 ? 'ჰა ჰა' : '😂'}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* The marks are always there: someone who heard it this morning must not have to sit through it again to say so. */}
      <Marks set={set} />
      {/* After it is heard: what is true behind it and the words to read again. */}
      {heard && !playing && (
        <div className="space-y-3">
          <details open={asText || undefined} className="rounded-xl bg-slate-50 px-4 py-3 text-[13px] text-slate-700">
            <summary className="cursor-pointer select-none font-medium text-slate-900">როასტის ტექსტი</summary>
            <div lang="ka" className="mt-3 max-w-3xl space-y-3 text-[15px] leading-relaxed text-slate-900">
              {set.lines.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          </details>
          <Facts facts={set.facts} />
        </div>
      )}
    </div>
  );
}

export function Comedian() {
  const q = useHarnessComedian();
  const ask = useAskComedian();
  const [picked, setPicked] = useState<string | null>(null);
  const [past, setPast] = useState(false);
  const c = q.data;
  // Nothing while it loads, when it cannot be read, or where he is not set up: he is an extra, never a hole in the page.
  if (!c || c.status === null) return null;
  const [today, ...earlier] = c.sets;
  // The roast on the stage: the newest, unless an earlier one was picked (and is still there).
  const on = c.sets.find((s) => s.id === picked) ?? today;
  const name = c.name || 'სტენდაპი';
  return (
    <section aria-label={`${name}: stand-up`} className="hq-card relative overflow-hidden">
      <span className="absolute inset-x-0 top-0 h-1 bg-amber-400" aria-hidden />
      <div className="space-y-5 px-5 py-6 sm:px-8 sm:py-7">
        <header className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-semibold leading-tight text-slate-950">{on ? `როასტი, ${georgianDay(on.day)}` : name}</h2>
            <p className="text-[13px] text-slate-500">
              {c.writing ? (
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> {name} ახალ როასტს წერს…
                </span>
              ) : c.status === 'paused' ? (
                `${name} დასვენებაზეა (აგენტი გამორთულია)`
              ) : on ? (
                name
              ) : (
                'ჯერ სცენაზე არ გამოსულა'
              )}
            </p>
          </div>
          {!today && (
            <button
              type="button"
              disabled={ask.isPending || c.writing || c.status !== 'on'}
              onClick={() => ask.mutate()}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 text-[13px] font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60"
            >
              გამოვიდეს სცენაზე
            </button>
          )}
        </header>

        {ask.error && <p className="text-[13px] text-red-700">{errorMessage(ask.error, 'Could not ask him.')}</p>}
        {c.failed && !c.writing && <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-[13px] text-amber-900">ბოლო ცდა ჩაუვარდა: {c.failed}</p>}

        {/* Another roast (another id) starts from nothing: it waits for play. */}
        {on && <Delivery key={on.id} set={on} onPlay={() => setPicked(on.id)} />}

        {earlier.length > 0 && (
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <button type="button" aria-expanded={past} onClick={() => setPast(!past)} className="text-[13px] font-medium text-slate-700 underline-offset-2 hover:text-slate-950 hover:underline">
              {past ? 'დამალე წინა როასტები' : `წინა როასტები (${earlier.length})`}
            </button>
            {past && (
              <ul className="flex flex-wrap gap-2">
                {c.sets.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      aria-pressed={s.id === on?.id}
                      onClick={() => setPicked(s.id)}
                      className={cn(
                        'inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-[13px] font-medium transition',
                        s.id === on?.id ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                      )}
                    >
                      {georgianDay(s.day)}
                      <span className={cn('tabular-nums', s.id === on?.id ? 'text-slate-300' : 'text-slate-500')}>
                        😂 {s.laughed} · 🦗 {s.crickets}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
