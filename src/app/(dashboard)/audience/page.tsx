import { redirect } from 'next/navigation';

/** Retired duplicate overview — consolidated into HQ Analytics Overview (`/hq/analytics`). */
export default function AudienceRedirectPage() {
  redirect('/hq/analytics');
}
