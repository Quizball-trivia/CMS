'use client';

import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DESK_ONLY, EDITOR_PAGES, type EditorRight } from '@/lib/editor-pages';
import { harnessApi } from '@/lib/harness-api';
import { Panel } from '../hq-ui';
import type { LocalDeskEditorItem } from './local-desk.types';

const QUERY_KEY = ['hq', 'local-desk-editors'] as const;

function errorMessage(error: unknown, fallback: string): string {
  const err = error as { message?: string; response?: { data?: { message?: string; error?: string } } } | null;
  return err?.response?.data?.message || err?.response?.data?.error || err?.message || fallback;
}

export function LocalDeskEditorsBox() {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [adding, setAdding] = useState(false);
  const [disablingId, setDisablingId] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading, isSuccess, error, refetch } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => harnessApi.localDeskEditors(),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const items: LocalDeskEditorItem[] = data?.items ?? [];
  const busy = adding || changing || disablingId !== null;

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || busy) return;
    setAdding(true);
    setActionError(null);
    try {
      await harnessApi.localDeskEditorsAdd(trimmed);
      setEmail('');
      await queryClient.refetchQueries({ queryKey: QUERY_KEY, exact: true });
    } catch (err) {
      setActionError(errorMessage(err, 'Could not add this person.'));
    } finally {
      setAdding(false);
    }
  }

  async function handleRight(person: LocalDeskEditorItem, right: EditorRight, on: boolean) {
    if (busy) return;
    setChanging(true);
    setActionError(null);
    try {
      await harnessApi.localDeskEditorsRights(person.userId, { ...DESK_ONLY.rights, ...person.rights, [right]: on });
    } catch (err) {
      setActionError(errorMessage(err, 'Could not change what this person can open.'));
    } finally {
      await queryClient.refetchQueries({ queryKey: QUERY_KEY, exact: true });
      setChanging(false);
    }
  }

  async function handleSwitchOff(userId: string) {
    if (busy) return;
    setDisablingId(userId);
    setActionError(null);
    try {
      await harnessApi.localDeskEditorsDisable(userId);
      await queryClient.refetchQueries({ queryKey: QUERY_KEY, exact: true });
    } catch (err) {
      setActionError(errorMessage(err, 'Could not remove this person.'));
    } finally {
      setDisablingId(null);
    }
  }

  return (
    <Panel className="space-y-3 p-4">
      <h2 className="text-sm font-semibold text-slate-950">People who can work here</h2>
      <p className="text-xs text-slate-600">They see only the pages ticked here, and nothing else of HQ. A change counts from their next click. Only admins see this tab.</p>

      <form onSubmit={(e) => void handleAdd(e)} className="flex flex-col gap-2 sm:flex-row">
        <Input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          aria-label="Email"
          disabled={busy}
          className="h-9 bg-white text-sm sm:flex-1"
        />
        <Button
          type="submit"
          size="sm"
          disabled={busy || !email.trim()}
          className="h-9 shrink-0 bg-slate-950 px-4 text-white hover:bg-slate-800"
        >
          {adding ? 'Adding…' : 'Add'}
        </Button>
      </form>

      {actionError && (
        <p role="alert" className="text-xs text-red-700">
          {actionError}
        </p>
      )}

      {isLoading ? (
        <p className="text-xs text-slate-500">Loading…</p>
      ) : error ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-xs text-red-700">
          <span>{errorMessage(error, 'Could not load people.')}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void refetch()}
            className="h-7 text-xs"
          >
            Retry
          </Button>
        </div>
      ) : isSuccess && items.length === 0 ? (
        <p className="text-xs text-slate-500">None</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((person) => (
            <li
              key={person.userId}
              className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
            >
              <div className="min-w-0 flex-1">
                {person.name && (
                  <p className="truncate text-sm font-medium text-slate-900">{person.name}</p>
                )}
                <p className="truncate text-xs text-slate-600">{person.email ?? person.userId}</p>
                {person.rights && (
                  <fieldset disabled={busy} className="mt-1 flex flex-wrap gap-x-4">
                    <legend className="sr-only">Pages {person.name ?? person.email} can open</legend>
                    {EDITOR_PAGES.map((p) => (
                      <label key={p.right} className="flex min-h-9 items-center gap-1.5 text-[13px] text-slate-800">
                        <input type="checkbox" className="size-4 accent-slate-950" checked={person.rights![p.right]} onChange={(e) => void handleRight(person, p.right, e.target.checked)} />
                        {p.title}
                      </label>
                    ))}
                  </fieldset>
                )}
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void handleSwitchOff(person.userId)}
                className="h-8 shrink-0 text-xs"
              >
                {disablingId === person.userId ? 'Removing…' : 'Remove access'}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
