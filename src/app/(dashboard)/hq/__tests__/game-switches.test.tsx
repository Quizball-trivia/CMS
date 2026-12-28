import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HarnessPolicy } from '@/types';

const [set, said] = [vi.fn(), { error: vi.fn(), success: vi.fn() }];
let policies: HarnessPolicy[] = [];
vi.mock('@/hooks', () => ({ useHarnessOverview: () => ({ data: { policies } }), useSetHarnessPolicy: () => ({ mutateAsync: set }) }));
vi.mock('sonner', () => ({ toast: said }));
const { GameSwitches, switchesOf } = await import('../content/game-switches');

const KEY = 'closest_wins.kick_off';
const policy = (value: unknown, over: Partial<HarnessPolicy> = {}): HarnessPolicy => ({ key: KEY, value, note: '', editable: true, updatedAt: null, ...over });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('the switches of a game', () => {
  it('shows only what the server has a setting for', () => {
    expect(switchesOf('aproximado', [])).toEqual([]);
    expect(switchesOf('aproximado', [policy(false, { editable: false })])).toEqual([]);
    expect(switchesOf('aproximado', [policy(true)])).toMatchObject([{ key: KEY, isOn: true }]);
    expect(switchesOf('pistas', [policy(true)])).toEqual([]);
  });

  it('each game shows its own switch, never another one', () => {
    const all = [policy(true), policy(false, { key: 'types.on' }), policy(true, { key: 'types.partner' }), policy(40, { key: 'types.per_day' }), policy(false, { key: 'types.missing_xi' }), policy(false, { key: 'types.pass_chain' })];
    const shown = (game: string) => switchesOf(game, all).map((s) => [s.key, s.isOn]);
    expect(shown('daily-challenges')).toEqual([['types.on', false], ['types.missing_xi', false], ['types.pass_chain', false]]);
    expect(shown('partner-games')).toEqual([['types.partner', true]]);
    expect(shown('aproximado')).toEqual([[KEY, true]]);
  });

  it('turns it on, and says why when it may not', async () => {
    policies = [policy(false)];
    set.mockResolvedValueOnce({});
    render(<GameSwitches game="aproximado" />);
    const button = screen.getByRole('switch', { name: /: off$/ });
    fireEvent.click(button);
    expect(set).toHaveBeenCalledWith({ key: KEY, value: true });
    await waitFor(() => expect(said.success).toHaveBeenCalled());
    set.mockRejectedValueOnce(new Error('no'));
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(button);
    await waitFor(() => expect(said.error).toHaveBeenCalled());
  });
});
