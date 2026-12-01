import { useQueries, useQuery } from '@tanstack/react-query';
import { adminPersonsService, type ActivityEntry } from '@/services/admin-persons.service';

export function usePersons(kind: 'registered' | 'guest', search: string, offset: number) {
  return useQuery({
    queryKey: ['admin-persons', kind, search, offset],
    queryFn: ({ signal }) => adminPersonsService.list({ kind, search: search || undefined, offset }, signal),
    // Keep the previous page only while paging the same list, never across Registered/Guests or a new search.
    placeholderData: (prev, prevQuery) =>
      prevQuery?.queryKey[1] === kind && prevQuery?.queryKey[2] === search ? prev : undefined,
  });
}

/** How many linked guest journeys the feed reads besides the person's own. */
export const FEED_GUEST_JOURNEYS = 5;
/** The feed keeps this many newest database entries across all journeys (each endpoint returns up to 200). */
export const FEED_DB_ENTRIES = 200;

export interface JourneyActivity {
  entries: (ActivityEntry & { asGuest?: boolean })[];
  isLoading: boolean;
  /** Some journeys failed to load (the rest are shown). */
  isError: boolean;
  /** Every journey failed: there is no history to show. */
  allFailed: boolean;
  /** Linked guest journeys still loading (entries already shown stay). */
  pendingGuests: boolean;
  /** Linked guest journeys left out of the feed. */
  skippedGuests: number;
}

/** The database journey of a person plus the guest journeys that became them (pre-signup play), merged. */
export function usePersonJourney(kind: 'registered' | 'guest', id: string, linkedGuests: string[]): JourneyActivity {
  const guests = linkedGuests.slice(0, FEED_GUEST_JOURNEYS);
  const sources = [{ kind, id, asGuest: false }, ...guests.map((g) => ({ kind: 'guest' as const, id: g, asGuest: true }))];
  const results = useQueries({
    queries: sources.map((s) => ({
      queryKey: ['admin-person-activity', s.kind, s.id],
      queryFn: ({ signal }: { signal: AbortSignal }) => adminPersonsService.activity(s.kind, s.id, signal),
    })),
  });
  const entries = results
    .flatMap((r, i) => (r.data?.activity ?? []).map((a) => ({ ...a, asGuest: sources[i]!.asGuest })))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, FEED_DB_ENTRIES);
  return {
    entries,
    // The person's own journey gates the spinner; linked guest journeys stream in when they arrive.
    isLoading: results[0]!.isLoading,
    isError: results.some((r) => r.isError),
    // Failed with nothing cached: a refetch error over loaded entries still shows them.
    allFailed: results.every((r) => r.isError && !r.data),
    pendingGuests: results.slice(1).some((r) => r.isLoading),
    skippedGuests: linkedGuests.length - guests.length,
  };
}

export function usePersonActivity(kind: 'registered' | 'guest', id: string) {
  return useQuery({
    queryKey: ['admin-person-activity', kind, id],
    queryFn: ({ signal }) => adminPersonsService.activity(kind, id, signal),
  });
}
