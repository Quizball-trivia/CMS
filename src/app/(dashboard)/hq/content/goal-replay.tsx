'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { boardSecond, clipSecond, replayOf, sceneAt, type Replay } from '@/lib/goal-replay';
import { cn } from '@/lib/utils';
import type { DrawnGoal, GoalPoint } from '@/types';

// A goal's clip and the board drawn from it, side by side on one clock.

const RING = { attack: '#e23c34', defense: '#1d3461', keeper: '#f2a900' } as const;
const TRAIL = { shot: ['#FFE500', 0.95], pass: ['#ffffff', 0.55], carry: ['rgba(15,26,20,0.82)', 1.05], run: ['rgba(15,26,20,0.82)', 0.55] } as const;
// The pitch lies on its side: the goal they attack is on the right.
const line = (points: readonly GoalPoint[]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${y.toFixed(1)} ${x.toFixed(1)}`).join(' ');

export function GoalBoard({ board, replay, t, names }: { board: DrawnGoal; replay: Replay; t: number; names: boolean }) {
  const s = sceneAt(board, replay, t);
  return (
    <svg viewBox="-3 -3 113.6 74" className="block w-full" role="img" aria-label="The goal as players see it">
      <rect x="-3" y="-3" width="113.6" height="74" fill="#5da95b" />
      <g fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="0.45">
        <rect width="105" height="68" /><path d="M52.5 0V68" /><circle cx="52.5" cy="34" r="9.15" />
        <rect x="88.5" y="13.84" width="16.5" height="40.32" /><rect x="99.5" y="24.84" width="5.5" height="18.32" />
        <rect y="13.84" width="16.5" height="40.32" /><rect y="24.84" width="5.5" height="18.32" />
      </g>
      <rect x="105" y="30.34" width="2.4" height="7.32" fill="rgba(255,255,255,0.25)" stroke="#fff" strokeWidth="0.5" />
      {s.trails.map((tr, i) => <path key={i} d={line(tr.points)} fill="none" stroke={TRAIL[tr.kind][0]} strokeWidth={TRAIL[tr.kind][1]} strokeDasharray={tr.kind === 'run' ? '0.9 1.5' : undefined} strokeLinecap="round" />)}
      {board.players.map((p) => {
        const [x, y] = s.players[p.id]!;
        return (
          <g key={p.id}>
            <circle cx={y} cy={x} r="2.1" fill="#fff" stroke={RING[p.team]} strokeWidth="0.9" />
            {names && <text x={y} y={x + 5.2} textAnchor="middle" fontSize="2.6" fill="#0b1a10">{p.id}</text>}
          </g>
        );
      })}
      <circle cx={s.ball[1]} cy={s.ball[0]} r={1 + s.height * 0.9} fill="#fff" stroke="#111" strokeWidth="0.35" />
    </svg>
  );
}

/** Seconds the last picture stays before it starts again. */
const REST = 0.8;
/** Browsers refuse to play slower than this. The clip is the clock, so the board keeps step with it all the same. */
const SLOWEST = 0.0625;
const play = (v: HTMLVideoElement, rate: number) => {
  v.playbackRate = Math.max(SLOWEST, rate);
  return v.play();
};

/** `onSeen`: whether the clip is on the screen. */
export function GoalReplay({ clip, board, onSeen }: { clip: string; board: DrawnGoal; onSeen?: (seen: boolean) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const replay = useMemo(() => replayOf(board), [board]);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [slow, setSlow] = useState(false);
  const [names, setNames] = useState(true);
  const [noClip, setNoClip] = useState(false);
  const speed = slow ? 0.5 : 1;

  const seek = useCallback((to: number) => {
    setT(to);
    if (video.current) video.current.currentTime = clipSecond(board, to);
  }, [board]);

  // The clip is the clock: the board shows the moment the clip is at. Without a clip the board runs by itself.
  useEffect(() => {
    if (!playing) return undefined;
    const v = noClip ? null : video.current;
    let frame = 0;
    let over = false;
    const stop = () => { if (!over) setPlaying(false); };
    let last = performance.now();
    if (v) play(v, speed / board.pace).catch(stop);
    const step = (now: number) => {
      const passed = ((now - last) / 1000) * speed;
      last = now;
      if (v) {
        if (v.ended || boardSecond(board, v.currentTime) > replay.duration + REST) {
          v.currentTime = board.start;
          if (v.paused) v.play().catch(stop);
        }
        setT(boardSecond(board, v.currentTime));
      } else setT((was) => (was > replay.duration + REST ? 0 : was + passed));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => { over = true; cancelAnimationFrame(frame); v?.pause(); };
  }, [playing, speed, noClip, board, replay]);

  const at = Math.min(t, replay.duration);
  const choice = (on: boolean, text: string, flip: () => void) => (
    <button type="button" aria-pressed={on} onClick={flip} className={cn('h-8 rounded-md px-2.5 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-brand', on ? 'bg-slate-200 text-slate-950' : 'text-slate-600 hover:text-slate-950')}>{text}</button>
  );
  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        <figure className="flex items-center overflow-hidden rounded-lg bg-slate-950">
          {noClip
            ? <p className="flex aspect-video w-full items-center justify-center px-6 text-center text-sm text-white/80">The clip did not load. Open this page again before you decide.</p>
            // The first picture is the moment the board begins.
            : <video ref={video} src={`${clip}#t=${board.start.toFixed(2)}`} muted playsInline preload="auto" aria-label="The clip" className="block aspect-video w-full object-contain" onLoadedData={() => onSeen?.(true)} onError={() => { setNoClip(true); onSeen?.(false); }} />}
        </figure>
        <figure className="flex items-center overflow-hidden rounded-lg bg-[#5da95b]"><GoalBoard board={board} replay={replay} t={at} names={names} /></figure>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => setPlaying(!playing)}>{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{playing ? 'Stop' : 'Play both'}</Button>
        <input type="range" min={0} max={replay.duration} step={0.02} value={at} aria-label="Moment of the goal" onChange={(e) => { setPlaying(false); seek(Number(e.target.value)); }} className="h-8 min-w-40 flex-1 accent-slate-950" />
        <span className="w-24 text-right text-[13px] tabular-nums text-slate-600">{at.toFixed(1)} of {replay.duration.toFixed(1)} s</span>
        {choice(slow, 'Half speed', () => setSlow(!slow))}
        {choice(names, 'Names', () => setNames(!names))}
      </div>
    </div>
  );
}
