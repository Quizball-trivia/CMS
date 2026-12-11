import { redirect } from 'next/navigation';

/** Retired legacy person journey page — redirects to unified Persons detail (`/analytics/persons/[kind]/[id]`). */
export default async function LegacyPersonDetailRedirectPage({
  params,
}: {
  params: Promise<{ kind: string; id: string }>;
}) {
  const { kind, id } = await params;
  const safeKind = kind === 'guest' ? 'guest' : 'registered';
  redirect(`/analytics/persons/${safeKind}/${encodeURIComponent(id)}`);
}
