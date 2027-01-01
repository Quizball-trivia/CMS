'use client';

import { useState } from 'react';
import { AlertTriangle, ImageOff, Loader2, Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useAuctionManagers, useCreateAuctionManager, useUpdateAuctionManager } from '@/hooks';
import { getErrorFeedback } from '@/lib/error-feedback';
import { cn } from '@/lib/utils';
import type { AuctionManager, AuctionManagerPack, AuctionManagerStyle } from '@/types';
import { managerStyleEffect, managerStyleName } from './auction-manager-styles';

const selectClass = 'h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-800 disabled:opacity-50';

function showError(error: unknown, title: string) {
  const feedback = getErrorFeedback(error, title);
  toast.error(feedback.title, { description: feedback.description });
}

function ManagerFace({ manager, size = 40 }: { manager: Pick<AuctionManager, 'image_url' | 'name'>; size?: number }) {
  if (!manager.image_url) {
    return (
      <span className="flex shrink-0 items-center justify-center rounded-md border border-dashed border-slate-300 bg-slate-50 text-slate-400" style={{ width: size, height: size }} title="No picture">
        <ImageOff className="h-4 w-4" />
      </span>
    );
  }
  return (
    // A picture may sit on any host an editor chose, so this is a plain image, not an optimised one.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={manager.image_url} alt={manager.name} width={size} height={size} loading="lazy" className="shrink-0 rounded-md border border-slate-200 bg-slate-100 object-cover" style={{ width: size, height: size }} />
  );
}

const packName = (pack: AuctionManagerPack) => pack.title.en ?? pack.slug;

/** `packs` is absent on a server that still keeps one list of managers for every pack: the choice is then not offered. */
function ManagerDialog({ manager, styles, packs, onClose }: { manager: AuctionManager | null; styles: AuctionManagerStyle[]; packs: AuctionManagerPack[] | undefined; onClose: () => void }) {
  const create = useCreateAuctionManager();
  const update = useUpdateAuctionManager();
  const [name, setName] = useState(manager?.name ?? '');
  const [style, setStyle] = useState(manager ? manager.style ?? '' : styles[0]?.style ?? '');
  const [image, setImage] = useState(manager?.image_url ?? '');
  const [packIds, setPackIds] = useState<Set<string>>(() => new Set(manager?.pack_ids ?? []));
  const togglePack = (id: string) => setPackIds((before) => {
    const next = new Set(before);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const busy = create.isPending || update.isPending;
  const imageUrl = image.trim();
  const imageOk = imageUrl === '' || /^https:\/\/\S+$/i.test(imageUrl);
  const valid = name.trim().length >= 2 && style !== '' && imageOk;

  const save = () => {
    const data = { name: name.trim(), style, image_url: imageUrl === '' ? null : imageUrl, ...(packs ? { pack_ids: [...packIds] } : {}) };
    const done = { onSuccess: () => { toast.success(`${data.name} saved`); onClose(); }, onError: (error: unknown) => showError(error, 'Could not save the manager') };
    if (manager) update.mutate({ id: manager.id, data }, done);
    else create.mutate(data, done);
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{manager ? manager.name : 'New manager'}</DialogTitle>
          <DialogDescription>His style is the one tactic only his side can pick. He is put up only in matches played with a pack he is in. Matches see a change within a few minutes.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <label className="block space-y-1">
            <span className="font-medium text-slate-700">Name</span>
            <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="As shown on the lot" />
          </label>
          <label className="block space-y-1">
            <span className="font-medium text-slate-700">Style</span>
            <select className={selectClass} value={style} onChange={(event) => setStyle(event.target.value)}>
              {manager && manager.style === null ? <option value="">Choose a style</option> : null}
              {styles.map((entry) => <option key={entry.style} value={entry.style}>{managerStyleName(entry.style)} ({managerStyleEffect(entry)})</option>)}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="font-medium text-slate-700">Picture address <span className="font-normal text-slate-400">(optional)</span></span>
            <Input value={image} onChange={(event) => setImage(event.target.value)} maxLength={2000} placeholder="https://…" />
            {imageOk ? <span className="block text-xs text-slate-500">Only a picture we are free to show, of him alone: one with more than one face is refused. He can be put up without one.</span>
              : <span className="block text-xs text-red-600">The address must start with https://</span>}
          </label>
          {packs ? (
            <fieldset className="space-y-1">
              <legend className="font-medium text-slate-700">Packs he is in</legend>
              <div className="max-h-44 overflow-y-auto rounded-md border border-slate-200">
                {packs.map((pack) => (
                  <label key={pack.id} className="flex cursor-pointer items-center gap-2 border-b border-slate-100 px-2 py-1.5 last:border-0 hover:bg-slate-50">
                    <input type="checkbox" className="h-4 w-4" checked={packIds.has(pack.id)} onChange={() => togglePack(pack.id)} />
                    <span className="flex-1 truncate text-slate-800">{packName(pack)}</span>
                    {pack.status !== 'active' ? <span className="text-xs text-slate-400">{pack.status}</span> : null}
                  </label>
                ))}
                {packs.length === 0 ? <div className="px-2 py-2 text-xs text-slate-500">There are no packs yet.</div> : null}
              </div>
              {packIds.size === 0 ? <span className="block text-xs text-amber-700">In no pack he is never put up.</span> : null}
            </fieldset>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={!valid || busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ManagerRow({ manager, style, packs, onEdit }: { manager: AuctionManager; style: AuctionManagerStyle | undefined; packs: AuctionManagerPack[] | undefined; onEdit: () => void }) {
  const update = useUpdateAuctionManager();
  return (
    <tr className={cn('border-b border-slate-100 last:border-0', manager.active ? '' : 'opacity-60')}>
      <td className="px-4 py-2">
        <div className="flex items-center gap-3">
          <ManagerFace manager={manager} />
          <span className="font-medium text-slate-900">{manager.name}</span>
        </div>
      </td>
      <td className="px-4 py-2">
        {manager.style === null
          ? <span className="text-xs font-semibold text-red-600">Unknown style: he is not put up until one is chosen</span>
          : <><span className="font-medium text-slate-800">{managerStyleName(manager.style)}</span> <span className="text-xs text-slate-500">{managerStyleEffect(style)}</span></>}
      </td>
      {packs ? (
        <td className="px-4 py-2">
          {(manager.pack_ids ?? []).length === 0
            ? <span className="text-xs font-semibold text-amber-700">In no pack: never put up</span>
            : (
              <span className="flex flex-wrap gap-1">
                {packs.filter((pack) => manager.pack_ids?.includes(pack.id)).map((pack) => (
                  <Badge key={pack.id} variant="outline" className="border-slate-200 bg-slate-50 font-normal text-slate-700">{packName(pack)}</Badge>
                ))}
              </span>
            )}
        </td>
      ) : null}
      <td className="px-4 py-2">
        <Badge variant="outline" className={manager.active ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-white text-slate-500'}>
          {manager.active ? 'In matches' : 'Rested'}
        </Badge>
      </td>
      <td className="px-4 py-2 text-right">
        <span className="inline-flex gap-1">
          <Button variant="outline" size="sm" onClick={onEdit}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
          <Button
            variant="outline"
            size="sm"
            disabled={update.isPending}
            onClick={() => update.mutate(
              { id: manager.id, data: { active: !manager.active } },
              { onError: (error) => showError(error, 'Could not change him') }
            )}
          >
            {update.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {manager.active ? 'Rest' : 'Bring back'}
          </Button>
        </span>
      </td>
    </tr>
  );
}

export function AuctionManagerList() {
  const managers = useAuctionManagers();
  const [editing, setEditing] = useState<AuctionManager | 'new' | null>(null);

  if (managers.isLoading) return <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading the managers</div>;
  // A failed refresh in the background keeps the list, and an open editor, as they are.
  if (!managers.data) {
    return <div className="text-sm text-red-600">{getErrorFeedback(managers.error, 'Could not load the managers').description ?? 'Could not load the managers'}</div>;
  }
  const { data, styles, needed, packs, in_play: inPlay } = managers.data;
  const styleOf = (style: string | null) => styles.find((entry) => entry.style === style);
  // Packs players can meet whose matches would go without managers.
  const short = (packs ?? []).filter((pack) => pack.status === 'active' && pack.managers < needed);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          <strong className="text-slate-900">{data.length}</strong> managers · a match puts up the managers of its pack, and needs {needed} of them, one for every seat
        </p>
        <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> New manager</Button>
      </div>

      {managers.isError ? <p className="text-xs text-amber-700">Could not refresh the list just now; this is the last one loaded.</p> : null}

      {!packs && inPlay !== undefined && inPlay < needed ? (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Matches are played without managers until {needed} are in matches. There {inPlay === 1 ? 'is' : 'are'} {inPlay}.</span>
        </div>
      ) : null}

      {short.length > 0 ? (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Matches with these packs are played without managers until each has {needed}:{' '}
            {short.map((pack) => `${packName(pack)} (${pack.managers})`).join(', ')}.
          </span>
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="px-4 py-2 font-semibold">Manager</th>
              <th className="px-4 py-2 font-semibold">Style · what it does to his side</th>
              {packs ? <th className="px-4 py-2 font-semibold">Packs</th> : null}
              <th className="px-4 py-2 font-semibold">Status</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {data.map((manager) => <ManagerRow key={manager.id} manager={manager} style={styleOf(manager.style)} packs={packs} onEdit={() => setEditing(manager)} />)}
          </tbody>
        </table>
        {data.length === 0 ? <div className="px-4 py-8 text-sm text-slate-500">No managers yet.</div> : null}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-bold text-slate-900">The styles</h3>
        <p className="text-xs text-slate-500">Rating points a style adds to or takes from a side&apos;s lines. These are rules of the game and are changed in code, not here.</p>
        <div className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {styles.map((entry) => (
            <div key={entry.style} className="flex justify-between gap-3 border-b border-slate-100 py-1">
              <span className="font-medium text-slate-800">{managerStyleName(entry.style)}</span>
              <span className="text-right text-xs text-slate-500">{managerStyleEffect(entry)}</span>
            </div>
          ))}
        </div>
      </div>

      {editing ? <ManagerDialog key={editing === 'new' ? 'new' : editing.id} manager={editing === 'new' ? null : editing} styles={styles} packs={packs} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}
