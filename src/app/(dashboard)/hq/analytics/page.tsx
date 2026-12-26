import { redirect } from 'next/navigation';

/** Retired analytics overview: the numbers live in Dashboards (`/analytics`). */
export default function HqAnalyticsRedirectPage() {
  redirect('/analytics');
}
