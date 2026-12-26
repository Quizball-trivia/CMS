import { redirect } from 'next/navigation';

/** Retired legacy journey list: players are looked up in Players (`/users`). */
export default function LegacyPersonsRedirectPage() {
  redirect('/users');
}
