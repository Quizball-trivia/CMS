import { describe, expect, it } from 'vitest';
import { pivot } from '@/components/analytics/board/tile-chart';
import type { InsightTileDef, TileResult } from './types';

const base: InsightTileDef = { kind: 'insight', id: '1', name: 't', description: '', layout: null, display: 'line', needs: 'web' };
const result = (rows: TileResult['rows']): TileResult => ({ id: '1', columns: Object.keys(rows[0] ?? {}), rows, note: null, computedAt: '' });

describe('pivot', () => {
  it('uses the saved y columns, labels, colors and line-over-bar type', () => {
    const p = pivot({ ...base, display: 'stackedBar', x: 'day', y: [
      { column: 'quizball_signups', label: 'Quizball signups', color: '#1d4aff' },
      { column: 'new_accounts', label: 'Total', color: '#111111', type: 'line' },
    ] }, result([{ day: '2026-11-24', new_accounts: 3, quizball_signups: 2, freecroco: 1 }]));
    expect(p.x).toBe('day');
    expect(p.series).toEqual([
      { key: 'quizball_signups', label: 'Quizball signups', color: '#1d4aff', line: false },
      { key: 'new_accounts', label: 'Total', color: '#111111', line: true },
    ]);
  });

  it('pivots a breakdown column into one series per value and fills gaps with 0', () => {
    const p = pivot({ ...base, x: 'day', y: [{ column: 'players' }], breakdown: 'access' }, result([
      { day: 'd1', access: 'Guest', players: 5 },
      { day: 'd1', access: 'Member', players: 3 },
      { day: 'd2', access: 'Member', players: 4 },
    ]));
    expect(p.series.map((s) => s.key)).toEqual(['Guest', 'Member']);
    expect(p.data).toEqual([{ day: 'd1', Guest: 5, Member: 3 }, { day: 'd2', Member: 4, Guest: 0 }]);
  });

  it('falls back to every numeric column after the first', () => {
    const p = pivot(base, result([{ week_start: 'w1', including_guests: 9, members_only: 4 }]));
    expect(p.x).toBe('week_start');
    expect(p.series.map((s) => s.key)).toEqual(['including_guests', 'members_only']);
  });
});
