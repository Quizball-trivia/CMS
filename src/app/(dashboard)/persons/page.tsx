import { redirect } from 'next/navigation';

/** Retired legacy journey list — superseded by unified Persons (`/analytics/persons`). */
export default function LegacyPersonsRedirectPage() {
  redirect('/analytics/persons');
}
