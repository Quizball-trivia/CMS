'use client';

import { useState } from 'react';
import { ExternalLink, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { StudioClient } from '@/lib/studio-api';
import { complain } from './chat';

/** Once: the games lead signs in at Claude and brings back a code, so that the Studio works on their account. */
export function ConnectClaude({ client, person, mine }: { client: StudioClient; person: string; /** Everybody sees where the chat gets its Claude from; only the person can connect their own. */ mine: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const during = async (work: () => Promise<void>) => {
    setBusy(true);
    await work().catch(complain);
    setBusy(false);
  };
  const begin = () => during(async () => { setCode(''); setUrl((await client.connectBegin()).url); });
  const finish = (e: React.FormEvent) => {
    e.preventDefault();
    // Claude's code works once: after a refusal the sign-in starts over.
    void during(() => client.connectFinish(code.trim()).then(() => undefined, (err: unknown) => { setUrl(null); throw err; }));
  };
  return (
    <section aria-label="Connect Claude" className="m-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-[14px] leading-relaxed text-slate-700">
      <h3 className="text-[15px] font-semibold text-slate-950">{mine ? 'Connect your Claude account' : 'Claude is not connected yet'}</h3>
      {!mine ? (
        <p>{person} connects their own Claude account here, with their HQ login. After that the chat works on their subscription, and everybody can read along.</p>
      ) : !url ? (
        <>
          <p>The Studio works with your own Claude subscription. You sign in at Claude once; your password never comes here.</p>
          <Button size="sm" onClick={() => void begin()} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}{busy ? 'One moment…' : 'Connect'}</Button>
        </>
      ) : (
        <>
          <p>1. Open Claude, sign in and allow it. Claude then shows a code.</p>
          <Button asChild size="sm" variant="outline"><a href={url} target="_blank" rel="noreferrer"><ExternalLink className="size-3.5" />Open Claude</a></Button>
          <form onSubmit={finish} className="space-y-3">
            <label className="block space-y-1.5"><span>2. Paste the code here.</span><Input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" spellCheck={false} required maxLength={2000} /></label>
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={busy || !code.trim()}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}{busy ? 'Checking…' : 'Finish'}</Button>
              <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setUrl(null)}>Start again</Button>
            </div>
          </form>
        </>
      )}
    </section>
  );
}
