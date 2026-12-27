import { redirect } from 'next/navigation';

/** Retired duplicate overview: the numbers live in Dashboards (`/analytics`). */
export default function AudienceRedirectPage() {
  redirect('/analytics');
}
