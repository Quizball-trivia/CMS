import { redirect } from 'next/navigation';

/** Retired Persons list: players are looked up in Players (`/users`), which opens their page under `/analytics/persons/[kind]/[id]`. */
export default function PersonsRedirectPage() {
  redirect('/users');
}
