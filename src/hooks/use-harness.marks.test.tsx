import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';

const marks = [{ mark: 'bad', reasons: ['wrong'], note: '', by: 'Tess', at: '2027-01-01T00:00:00.000Z', mine: true }];
vi.mock('@/lib/harness-api', async (original) => ({ ...(await original<object>()), harnessApi: { setMark: vi.fn(async (_g: string, _s: string, b: { itemId: string }) => ({ itemId: b.itemId, marks })) } }));
const { useSetHarnessMark } = await import('./use-harness');

// Invented questions.
it('shows a mark at once in the question’s own list and in the list of what the AI editor said', async () => {
  const client = new QueryClient();
  const page = (items: object[]) => ({ pages: [{ total: items.length, items }], pageParams: [0] });
  const key = (list: string) => ['harness', 'game-items', 'moon', list, '', ''];
  const all = client.getQueryCache();
  client.setQueryData(key('bank'), page([{ id: 'q1' }, { id: 'q2' }]));
  client.setQueryData(key('judged'), page([{ id: 'q1', shelf: 'bank' }, { id: 'q1', shelf: 'types' }]));
  const { result } = renderHook(() => useSetHarnessMark('moon', 'bank'), { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  act(() => result.current.mutate({ itemId: 'q1', mark: 'bad', reasons: [], note: '', title: '', lines: [], tags: [], madeBy: '' } as never));
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  const seen = (list: string) => (all.find({ queryKey: key(list) })!.state.data as { pages: Array<{ items: Array<{ marks?: unknown }> }> }).pages[0]!.items.map((i) => i.marks !== undefined);
  expect(seen('bank')).toEqual([true, false]);
  expect(seen('judged')).toEqual([true, false]);
});
