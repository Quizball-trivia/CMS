'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, Check, Globe, ImageOff, Loader2, Pencil, Plus, Search, Trash2, Upload, UserPlus, X } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  useAddAuctionPackCards,
  useAuctionManagers,
  useAuctionPack,
  useAuctionPackPlayers,
  useAuctionPacks,
  useCreateAuctionPack,
  useCreateAuctionPackPlayer,
  useDebouncedValue,
  useRemoveAuctionPackCard,
  useSetAuctionPackManagers,
  useUpdateAuctionPack,
  useUpdateAuctionPackCard,
  useUpdateAuctionPackPlayer,
  useUploadAuctionPlayerPhoto,
} from '@/hooks';
import { getErrorFeedback } from '@/lib/error-feedback';
import { ApiClientError } from '@/services/api-client';
import { cn } from '@/lib/utils';
import { PackDealPanel } from './auction-pack-deal';
import { managerStyleName } from './auction-manager-styles';
import {
  AUCTION_LINE_POSITIONS,
  AUCTION_PACK_BANDS,
  AUCTION_PACK_LINES,
  AUCTION_PACK_POSITIONS,
  type AuctionPackBand,
  type AuctionPackCard,
  type AuctionPackCardProblem,
  type AuctionPackDetail,
  type AuctionPackLine,
  type AuctionPackPlayer,
  type AuctionPackPosition,
  type AuctionPackRatingBasis,
  type AuctionPackSameName,
  type AuctionPackStats,
  type AuctionPackStatus,
  type AuctionPackSummary,
  type UpdateAuctionPackPlayerRequest,
} from '@/types';

const PROBLEM_LABEL: Record<AuctionPackCardProblem, string> = {
  no_photo: 'No photo',
  no_position: 'No exact position',
  position_off_line: 'Position not in his line',
  no_rating: 'No rating for this pack',
  no_line: 'No line',
};
const BAND_LABEL: Record<AuctionPackBand, string> = { superstar: 'Superstar', star: 'Star', good: 'Good', squad: 'Squad' };
const BAND_STYLE: Record<AuctionPackBand, string> = {
  superstar: 'border-amber-300 bg-amber-50 text-amber-800',
  star: 'border-violet-200 bg-violet-50 text-violet-700',
  good: 'border-blue-200 bg-blue-50 text-blue-700',
  squad: 'border-slate-200 bg-slate-50 text-slate-600',
};
const BASIS_LABEL: Record<AuctionPackRatingBasis, string> = {
  mixed: 'Mixed: current form, prime for retired players',
  prime: 'Prime: everyone at his best',
  today: 'Today: only players still playing',
};
const STATUS_STYLE: Record<AuctionPackStatus, string> = {
  active: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  draft: 'border-slate-200 bg-slate-50 text-slate-600',
  archived: 'border-slate-200 bg-white text-slate-400',
};
const selectClass = 'h-9 rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-800 disabled:opacity-50';

function showError(error: unknown, title: string) {
  const feedback = getErrorFeedback(error, title);
  toast.error(feedback.title, { description: feedback.description });
}

function PlayerPhoto({ player, size = 36 }: { player: Pick<AuctionPackPlayer, 'photo' | 'name'>; size?: number }) {
  if (!player.photo) {
    return (
      <span
        className="flex shrink-0 items-center justify-center rounded-md border border-dashed border-red-300 bg-red-50 text-red-400"
        style={{ width: size, height: size }}
        title="No photo"
      >
        <ImageOff className="h-4 w-4" />
      </span>
    );
  }
  return (
    // An editor may point a card at a picture on any host, so this is a plain image, not an optimised one.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={player.photo.image_url}
      alt={player.name}
      width={size}
      height={size}
      loading="lazy"
      className="shrink-0 rounded-md border border-slate-200 bg-slate-100 object-cover"
      style={{ width: size, height: size }}
    />
  );
}

function ReadyBar({ stats }: { stats: AuctionPackStats }) {
  const share = stats.total === 0 ? 0 : stats.ready / stats.total;
  return (
    <div className="min-w-[140px]">
      <div className="flex items-baseline justify-between text-xs">
        <span className="font-semibold text-slate-800">{stats.ready} ready</span>
        <span className="text-slate-400">of {stats.total}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div className={cn('h-full rounded-full', share === 1 ? 'bg-emerald-500' : 'bg-amber-400')} style={{ width: `${share * 100}%` }} />
      </div>
    </div>
  );
}

// ── Pack list ────────────────────────────────────────────────────────────────

function CreatePackDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const create = useCreateAuctionPack();
  const [slug, setSlug] = useState('');
  const [en, setEn] = useState('');
  const [ka, setKa] = useState('');
  const [basis, setBasis] = useState<AuctionPackRatingBasis>('mixed');
  const slugOk = /^[a-z0-9][a-z0-9-]{1,62}$/.test(slug);

  const submit = () => {
    create.mutate(
      { slug, title: { en: en.trim(), ...(ka.trim() ? { ka: ka.trim() } : {}) }, rating_basis: basis },
      {
        onSuccess: () => {
          toast.success('Pack created as a draft');
          setSlug(''); setEn(''); setKa('');
          onOpenChange(false);
        },
        onError: (error) => showError(error, 'Could not create the pack'),
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New pack</DialogTitle>
          <DialogDescription>A new pack starts as a draft with no players. Matches only use a pack that is active and in the ranked rotation.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-slate-700">Name (English)</span>
            <Input value={en} onChange={(event) => setEn(event.target.value)} placeholder="Champions League" />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-slate-700">Name (Georgian)</span>
            <Input value={ka} onChange={(event) => setKa(event.target.value)} placeholder="ჩემპიონთა ლიგა" />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-slate-700">Slug</span>
            <Input value={slug} onChange={(event) => setSlug(event.target.value.toLowerCase())} placeholder="champions-league" />
            <span className="text-xs text-slate-500">Lowercase letters, numbers and dashes. It cannot be changed later.</span>
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-slate-700">Ratings</span>
            <select className={cn(selectClass, 'w-full')} value={basis} onChange={(event) => setBasis(event.target.value as AuctionPackRatingBasis)}>
              {(Object.keys(BASIS_LABEL) as AuctionPackRatingBasis[]).map((value) => <option key={value} value={value}>{BASIS_LABEL[value]}</option>)}
            </select>
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={!slugOk || en.trim().length === 0 || create.isPending}>
            {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Create pack
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PackRow({ pack }: { pack: AuctionPackSummary }) {
  const missing = Object.entries(pack.stats.problems) as [AuctionPackCardProblem, number][];
  return (
    <Link href={`/auction/packs/${pack.id}`} className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50">
      <div className="min-w-[220px] flex-1">
        <div className="font-semibold text-slate-900">{pack.title.en ?? pack.slug}</div>
        <div className="text-xs text-slate-500">{pack.slug} · {pack.rating_basis}</div>
      </div>
      <div className="flex items-center gap-1.5">
        <Badge variant="outline" className={STATUS_STYLE[pack.status]}>{pack.status}</Badge>
        {pack.in_ranked_rotation ? <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-700">In ranked</Badge> : null}
        {audienceLabel(pack)
          ? <Badge variant="outline" className="border-sky-300 bg-sky-50 text-sky-800"><Globe className="mr-1 h-3 w-3" />Region pack: {audienceLabel(pack)}</Badge>
          : <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-600">Everyone</Badge>}
        {!pack.stats.playable ? <Badge variant="outline" className="border-red-200 bg-red-50 text-red-700">Too few ready cards</Badge> : null}
        {pack.manager_stats && !pack.manager_stats.in_play
          ? <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800">{pack.manager_stats.ready === 0 ? 'No managers' : `Only ${pack.manager_stats.ready} of ${pack.manager_stats.needed} managers`}</Badge>
          : null}
      </div>
      <ReadyBar stats={pack.stats} />
      <div className="min-w-[200px] text-xs text-slate-500">
        {missing.length === 0 ? 'Every card can be dealt' : missing.map(([problem, count]) => `${count} ${PROBLEM_LABEL[problem].toLowerCase()}`).join(' · ')}
      </div>
    </Link>
  );
}

export function AuctionPackList() {
  const packs = useAuctionPacks();
  const [creating, setCreating] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <p className="max-w-3xl text-sm text-slate-600">
          A pack is the list of footballers a match can put up. A footballer is only dealt when he has a photo we are free to show and an exact position;
          the rest stay in the pack but out of every match until they are completed.
        </p>
        <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> New pack</Button>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white">
        {packs.isLoading ? (
          <div className="flex items-center gap-2 px-4 py-8 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading packs</div>
        ) : packs.isError ? (
          <div className="px-4 py-8 text-sm text-red-600">{getErrorFeedback(packs.error, 'Could not load the packs').description ?? 'Could not load the packs'}</div>
        ) : packs.data && packs.data.data.length > 0 ? (
          packs.data.data.map((pack) => <PackRow key={pack.id} pack={pack} />)
        ) : (
          <div className="px-4 py-8 text-sm text-slate-500">No packs yet. Create the first one.</div>
        )}
      </div>
      <CreatePackDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}

// ── One footballer: position, ratings, photo ─────────────────────────────────

function ratingFrom(text: string): number | null | undefined {
  if (text.trim() === '') return null;
  const value = Number(text);
  return Number.isInteger(value) ? value : undefined;
}

/** The longest side a picture is sent at. The server frames it as a 512 pixel square, so more is wasted. */
const UPLOAD_MAX_SIDE = 1024;
/** The most base64 characters the API takes for one picture, with room to spare. */
const UPLOAD_MAX_CHARS = 900_000;

/** A picture from the editor's computer, made small enough to send: base64 of a JPEG, without the data: prefix. */
async function pictureForUpload(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser cannot prepare the picture');
    // A very detailed picture can still be too heavy at full size: it is made smaller until it fits.
    for (const [side, quality] of [[UPLOAD_MAX_SIDE, 0.88], [UPLOAD_MAX_SIDE, 0.75], [768, 0.8], [640, 0.7], [512, 0.6]] as const) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      // A see-through background would turn black as a JPEG.
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const encoded = canvas.toDataURL('image/jpeg', quality).split(',')[1] ?? '';
      if (encoded.length > 0 && encoded.length <= UPLOAD_MAX_CHARS) return encoded;
    }
    throw new Error('This picture is too heavy to send');
  } finally {
    bitmap.close();
  }
}

function PlayerEditor({ player, line, onClose }: { player: AuctionPackPlayer; line: AuctionPackLine | null; onClose: () => void }) {
  const update = useUpdateAuctionPackPlayer();
  const [position, setPosition] = useState<AuctionPackPosition | ''>(player.position ?? '');
  const [alternates, setAlternates] = useState<AuctionPackPosition[]>(player.alt_positions);
  const [prime, setPrime] = useState(player.prime_rating?.toString() ?? '');
  const [today, setToday] = useState(player.today_rating?.toString() ?? '');
  const [photo, setPhoto] = useState({
    image_url: player.photo?.image_url ?? '',
    source_url: player.photo?.source_url ?? '',
    author: player.photo?.author ?? '',
    licence: player.photo?.licence ?? '',
    licence_url: player.photo?.licence_url ?? '',
  });

  const upload = useUploadAuctionPlayerPhoto();
  const fileInput = useRef<HTMLInputElement>(null);
  /** The credit fields typed in since the picture on screen arrived. */
  const creditTyped = useRef(new Set<'source_url' | 'author' | 'licence' | 'licence_url'>());
  const typeCredit = (field: 'source_url' | 'author' | 'licence' | 'licence_url', value: string) => {
    creditTyped.current.add(field);
    setPhoto((current) => ({ ...current, [field]: value }));
  };
  const [preparing, setPreparing] = useState(false);
  const uploading = preparing || upload.isPending;
  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    setPreparing(true);
    let imageBase64 = '';
    try {
      imageBase64 = await pictureForUpload(file);
    } catch {
      toast.error('This file is not a picture that can be read');
    } finally {
      setPreparing(false);
    }
    if (!imageBase64) return;
    // The credit on screen belongs to the picture being replaced. When the new one arrives, every credit
    // field the editor has not typed in since the last picture arrived is cleared; what he typed, for this
    // upload or for a try before it that failed, is the new picture's and stays. A failed upload touches nothing.
    upload.mutate({ id: player.id, imageBase64 }, {
      onSuccess: ({ image_url }) => {
        const typed = creditTyped.current;
        creditTyped.current = new Set();
        setPhoto((current) => ({
          image_url,
          source_url: typed.has('source_url') ? current.source_url : '',
          author: typed.has('author') ? current.author : '',
          licence: typed.has('licence') ? current.licence : '',
          licence_url: typed.has('licence_url') ? current.licence_url : '',
        }));
      },
      onError: (error) => showError(error, 'Could not upload the picture'),
    });
  };

  const own = line ? AUCTION_LINE_POSITIONS[line] : AUCTION_PACK_POSITIONS;
  const offLine = position !== '' && line !== null && !AUCTION_LINE_POSITIONS[line].includes(position);
  const primeValue = ratingFrom(prime);
  const todayValue = ratingFrom(today);
  const photoStarted = Object.values(photo).some((value) => value.trim() !== '');
  const photoComplete = photo.image_url.trim() !== '' && photo.source_url.trim() !== '' && photo.licence.trim() !== '';
  const valid = primeValue !== undefined && todayValue !== undefined && (!photoStarted || photoComplete);

  const toggleAlternate = (value: AuctionPackPosition) => {
    setAlternates((current) => (current.includes(value) ? current.filter((entry) => entry !== value) : [...current, value]));
  };

  const save = () => {
    // Only what the editor changed is sent: a rating that is sent is recorded as an editor's own number.
    const data: UpdateAuctionPackPlayerRequest = {};
    const nextPosition = position === '' ? null : position;
    const nextAlternates = nextPosition === null ? [] : alternates.filter((entry) => entry !== nextPosition);
    if (nextPosition !== player.position) data.position = nextPosition;
    if (nextAlternates.join() !== player.alt_positions.join()) data.alt_positions = nextAlternates;
    if (primeValue !== undefined && primeValue !== player.prime_rating) data.prime_rating = primeValue;
    if (todayValue !== undefined && todayValue !== player.today_rating) data.today_rating = todayValue;
    const nextPhoto = photoStarted
      ? {
        image_url: photo.image_url.trim(),
        source_url: photo.source_url.trim(),
        author: photo.author.trim() || null,
        licence: photo.licence.trim(),
        licence_url: photo.licence_url.trim() || null,
      }
      : null;
    if (JSON.stringify(nextPhoto) !== JSON.stringify(player.photo && {
      image_url: player.photo.image_url, source_url: player.photo.source_url, author: player.photo.author,
      licence: player.photo.licence, licence_url: player.photo.licence_url,
    })) data.photo = nextPhoto;
    if (Object.keys(data).length === 0) { onClose(); return; }
    update.mutate({ id: player.id, data }, {
      onSuccess: () => { toast.success(`${player.name} saved`); onClose(); },
      onError: (error) => showError(error, 'Could not save the player'),
    });
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{player.name}</DialogTitle>
          <DialogDescription>
            {[line, player.current_club, player.nationality, player.birth_year].filter(Boolean).join(' · ')}. These belong to the player, so a change shows in every pack that holds him.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">Exact position</h3>
            <div className="flex flex-wrap gap-1.5">
              {AUCTION_PACK_POSITIONS.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setPosition(position === value ? '' : value)}
                  className={cn(
                    'rounded-md border px-2.5 py-1 text-xs font-semibold',
                    position === value ? 'border-slate-900 bg-slate-900 text-white'
                      : own.includes(value) ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                        : 'border-slate-200 bg-slate-50 text-slate-400'
                  )}
                >
                  {value}
                </button>
              ))}
            </div>
            {position === '' ? <p className="text-xs text-red-600">Without an exact position he is not dealt in any match.</p> : null}
            {offLine ? <p className="text-xs text-red-600">{position} is not a {line} position, so his card would stay out of this pack. Pick one of {own.join(', ')} or file him in another line.</p> : null}
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">Also plays</h3>
            <div className="flex flex-wrap gap-1.5">
              {AUCTION_PACK_POSITIONS.filter((value) => value !== position && value !== 'GK').map((value) => (
                <button
                  key={value}
                  type="button"
                  disabled={position === ''}
                  onClick={() => toggleAlternate(value)}
                  className={cn(
                    'rounded-md border px-2.5 py-1 text-xs font-semibold disabled:opacity-40',
                    alternates.includes(value) ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  )}
                >
                  {value}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500">Other positions he has really played. In one of these he keeps his full rating; anywhere else in the line he plays a point lower.</p>
          </section>

          <section className="grid grid-cols-2 gap-3">
            <label className="block space-y-1 text-sm">
              <span className="font-medium text-slate-700">Prime rating</span>
              <Input inputMode="numeric" value={prime} onChange={(event) => setPrime(event.target.value)} aria-invalid={primeValue === undefined} />
            </label>
            <label className="block space-y-1 text-sm">
              <span className="font-medium text-slate-700">Rating today</span>
              <Input inputMode="numeric" value={today} onChange={(event) => setToday(event.target.value)} aria-invalid={todayValue === undefined} placeholder="Empty if retired" />
            </label>
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">Photo</h3>
            <div className="flex gap-3">
              <PlayerPhoto player={{ name: player.name, photo: photo.image_url.trim() ? { ...photo, author: null, licence_url: null } : null }} size={88} />
              <div className="flex-1 space-y-2">
                <div className="flex gap-2">
                  <Input value={photo.image_url} onChange={(event) => setPhoto({ ...photo, image_url: event.target.value })} placeholder="Image address (https://…)" />
                  <input
                    ref={fileInput}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(event) => { void pickFile(event.target.files?.[0]); event.target.value = ''; }}
                  />
                  <Button type="button" variant="outline" className="shrink-0" disabled={uploading} onClick={() => fileInput.current?.click()}>
                    {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    Upload
                  </Button>
                </div>
                <Input value={photo.source_url} onChange={(event) => typeCredit('source_url', event.target.value)} placeholder="Where it comes from (page address)" />
                <div className="grid grid-cols-2 gap-2">
                  <Input value={photo.licence} onChange={(event) => typeCredit('licence', event.target.value)} placeholder="Licence, e.g. CC BY-SA 4.0" />
                  <Input value={photo.author} onChange={(event) => typeCredit('author', event.target.value)} placeholder="Author" />
                </div>
                <Input value={photo.licence_url} onChange={(event) => typeCredit('licence_url', event.target.value)} placeholder="Licence address (optional)" />
              </div>
            </div>
            {!photoStarted ? <p className="text-xs text-red-600">Without a photo he is not dealt in any match.</p> : null}
            {photoStarted && !photoComplete ? <p className="text-xs text-red-600">A photo needs its image address, where it comes from, and its licence.</p> : null}
            <p className="text-xs text-slate-500">Only pictures we are free to use: the source and licence are shown on the credits page. An uploaded picture is cut to a square from its top, so the face should be in the upper part.</p>
          </section>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={!valid || update.isPending || uploading}>
            {update.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Save player
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── A new footballer ─────────────────────────────────────────────────────────

/** A footballer the database does not have: he is created, put in this pack, and opened to be given a card's details. */
function NewPlayerDialog({ pack, onClose, onCreated }: { pack: AuctionPackDetail; onClose: () => void; onCreated: (id: string) => void }) {
  const create = useCreateAuctionPackPlayer();
  const add = useAddAuctionPackCards(pack.id);
  const [name, setName] = useState('');
  const [line, setLine] = useState<AuctionPackLine | ''>('');
  const [nationality, setNationality] = useState('');
  const [club, setClub] = useState('');
  const [born, setBorn] = useState('');
  const [retired, setRetired] = useState(false);
  const [sameName, setSameName] = useState<AuctionPackSameName[] | null>(null);
  const busy = create.isPending || add.isPending;
  const valid = name.trim().length >= 2 && line !== '';

  const submit = (allowSameName: boolean) => {
    if (line === '') return;
    create.mutate({
      name: name.trim(),
      position_group: line,
      nationality: nationality.trim() || null,
      current_club: retired ? null : club.trim() || null,
      date_of_birth: born || null,
      retired,
      allow_same_name: allowSameName,
    }, {
      onSuccess: (player) => {
        add.mutate([player.id], {
          onSuccess: () => { toast.success(`${player.name} created. Give him a rating, a position and a photo.`); onCreated(player.id); },
          onError: (error) => { showError(error, `${player.name} was created but could not be added to the pack. Find him with Add players.`); onClose(); },
        });
      },
      onError: (error) => {
        const list = error instanceof ApiClientError && error.status === 409
          ? (error.details as { same_name?: AuctionPackSameName[] } | null)?.same_name
          : undefined;
        if (list && list.length > 0) setSameName(list);
        else showError(error, 'Could not create the footballer');
      },
    });
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New footballer</DialogTitle>
          <DialogDescription>Only for someone the database does not have. Search with Add players first: about 50,000 footballers are already there.</DialogDescription>
        </DialogHeader>
        <fieldset disabled={busy} className="space-y-3 disabled:opacity-70">
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-slate-700">Name</span>
            <Input value={name} onChange={(event) => { setName(event.target.value); setSameName(null); }} placeholder="As it should read on the card" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1 text-sm">
              <span className="font-medium text-slate-700">Line</span>
              <select className={cn(selectClass, 'w-full')} value={line} onChange={(event) => setLine(event.target.value as AuctionPackLine | '')}>
                <option value="">Choose</option>
                {AUCTION_PACK_LINES.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label className="block space-y-1 text-sm">
              <span className="font-medium text-slate-700">Date of birth (optional)</span>
              <Input type="date" value={born} onChange={(event) => setBorn(event.target.value)} />
            </label>
            <label className="block space-y-1 text-sm">
              <span className="font-medium text-slate-700">Nationality (optional)</span>
              <Input value={nationality} onChange={(event) => setNationality(event.target.value)} />
            </label>
            <label className="block space-y-1 text-sm">
              <span className="font-medium text-slate-700">Club today (optional)</span>
              <Input value={retired ? '' : club} disabled={retired} onChange={(event) => setClub(event.target.value)} />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={retired} onChange={(event) => setRetired(event.target.checked)} />
            Retired: he only ever has a prime card
          </label>
          {sameName ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <p className="font-medium">The database already has {sameName.length === 1 ? 'a footballer' : 'footballers'} of this name:</p>
              <ul className="mt-1 list-disc pl-5">
                {sameName.map((entry) => (
                  <li key={entry.id}>{[entry.name, entry.position_group, entry.current_club, entry.birth_year ? `born ${entry.birth_year}` : null].filter(Boolean).join(' · ')}</li>
                ))}
              </ul>
              <p className="mt-1">If he is one of these, cancel and use Add players. If he is someone else, create him anyway.</p>
            </div>
          ) : null}
        </fieldset>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={() => submit(sameName !== null)} disabled={!valid || busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {sameName ? 'Create anyway' : 'Create and add to pack'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Add players ──────────────────────────────────────────────────────────────

/** The most footballers the API takes in one request. */
const MAX_ADD_AT_ONCE = 200;

function AddPlayersDialog({ pack, onClose }: { pack: AuctionPackDetail; onClose: () => void }) {
  const add = useAddAuctionPackCards(pack.id);
  const [search, setSearch] = useState('');
  const [line, setLine] = useState<AuctionPackLine | ''>('');
  const [readyOnly, setReadyOnly] = useState(false);
  const [unrated, setUnrated] = useState(false);
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const debounced = useDebouncedValue(search, 300);
  const players = useAuctionPackPlayers({
    page, limit: 25, not_in_pack: pack.id,
    ...(debounced.trim() ? { search: debounced.trim() } : {}),
    ...(line ? { position_group: line } : {}),
    ...(readyOnly ? { ready: 'true' as const } : {}),
    // Unrated footballers are everyone else in the database: only a search may bring them up.
    ...(unrated && debounced.trim() ? { unrated: 'true' as const } : {}),
  });
  const lastPage = players.data?.total_pages ?? 1;
  if (!players.isPlaceholderData && players.data && page > lastPage) setPage(lastPage);
  const ids = Object.keys(picked);
  const full = ids.length >= MAX_ADD_AT_ONCE;
  // While a new search is on its way the list and its page count are still the old ones.
  const stale = players.isPlaceholderData;

  const submit = () => {
    add.mutate(ids, {
      onSuccess: () => { toast.success(`${ids.length} ${ids.length === 1 ? 'player' : 'players'} added`); onClose(); },
      onError: (error) => showError(error, 'Could not add the players'),
    });
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Add players to {pack.title.en ?? pack.slug}</DialogTitle>
          <DialogDescription>Every footballer with an auction rating. One without a photo or an exact position can be added, but is not dealt until he has both.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input className="pl-8" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search by name" />
          </div>
          <select className={selectClass} value={line} onChange={(event) => { setLine(event.target.value as AuctionPackLine | ''); setPage(1); }}>
            <option value="">All lines</option>
            {AUCTION_PACK_LINES.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          <label className="flex items-center gap-1.5 text-sm text-slate-700">
            <input type="checkbox" checked={readyOnly} onChange={(event) => { setReadyOnly(event.target.checked); setPage(1); }} />
            Ready to deal only
          </label>
          <label className="flex items-center gap-1.5 text-sm text-slate-700" title="Search by name to find a footballer nobody has rated yet. Add him, then give him a rating, a position and a photo with Edit.">
            <input type="checkbox" checked={unrated} onChange={(event) => { setUnrated(event.target.checked); setPage(1); }} />
            Include unrated (with a search)
          </label>
        </div>
        <div className="rounded-lg border border-slate-200">
          {players.isLoading ? (
            <div className="flex items-center gap-2 px-3 py-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Searching</div>
          ) : players.isError ? (
            <div className="px-3 py-6 text-sm text-red-600">Could not load the players.</div>
          ) : players.data && players.data.data.length > 0 ? players.data.data.map((player) => {
            const chosen = player.id in picked;
            return (
              <button
                key={player.id}
                type="button"
                disabled={!chosen && full}
                onClick={() => setPicked((current) => {
                  const next = { ...current };
                  if (chosen) delete next[player.id];
                  else if (Object.keys(next).length < MAX_ADD_AT_ONCE) next[player.id] = player.name;
                  return next;
                })}
                className={cn('flex w-full items-center gap-3 border-b border-slate-100 px-3 py-2 text-left last:border-0 disabled:opacity-50', chosen ? 'bg-emerald-50' : 'hover:bg-slate-50')}
              >
                <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded border', chosen ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 bg-white')}>
                  {chosen ? <Check className="h-3.5 w-3.5" /> : null}
                </span>
                <PlayerPhoto player={player} size={32} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">{player.name}</span>
                  <span className="block truncate text-xs text-slate-500">
                    {[player.position_group, player.position ?? 'no exact position', player.current_club, player.packs.length ? `in ${player.packs.join(', ')}` : null].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="shrink-0 text-right text-xs text-slate-600">
                  {player.prime_rating !== null ? <span className="block">Prime {player.prime_rating}</span> : null}
                  {player.today_rating !== null ? <span className="block">Today {player.today_rating}</span> : null}
                  {player.prime_rating === null && player.today_rating === null ? <span className="block font-semibold text-amber-700">No rating yet</span> : null}
                </span>
              </button>
            );
          }) : <div className="px-3 py-6 text-sm text-slate-500">Nobody matches.</div>}
        </div>
        {players.data && players.data.total_pages > 1 ? (
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{players.data.total} players · page {players.data.page} of {players.data.total_pages}</span>
            <span className="flex gap-1">
              <Button variant="outline" size="sm" disabled={stale || page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <Button variant="outline" size="sm" disabled={stale || page >= players.data.total_pages} onClick={() => setPage(page + 1)}>Next</Button>
            </span>
          </div>
        ) : null}
        {full ? <p className="text-xs text-amber-700">{MAX_ADD_AT_ONCE} players is the most that can be added at once. Add these, then pick the rest.</p> : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={ids.length === 0 || add.isPending}>
            {add.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Add {ids.length || ''} {ids.length === 1 ? 'player' : 'players'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── One pack ─────────────────────────────────────────────────────────────────

/** "GE, ka" → ["GE", "KA"]: codes typed with commas or spaces, tidied and de-duplicated. */
export function parseAudienceCodes(text: string, form: 'upper' | 'lower'): string[] {
  const codes = text.split(/[\s,;]+/).map((code) => code.trim()).filter(Boolean);
  return [...new Set(codes.map((code) => (form === 'upper' ? code.toUpperCase() : code.toLowerCase())))];
}

const nameOf = (type: 'region' | 'language', code: string): string => {
  try {
    return new Intl.DisplayNames(['en'], { type }).of(code) ?? code;
  } catch {
    return code;
  }
};

/** Who a pack is kept for, in words ("Georgia, or Georgian language"); empty when it is for everyone. */
export function audienceLabel(pack: Pick<AuctionPackSummary, 'audience_countries' | 'audience_languages'>): string {
  const countries = (pack.audience_countries ?? []).map((code) => nameOf('region', code)).join(', ');
  const languages = (pack.audience_languages ?? []).map((code) => `${nameOf('language', code)} language`).join(', ');
  return [countries, languages].filter(Boolean).join(', or ');
}

function PackSettings({ pack }: { pack: AuctionPackDetail }) {
  const update = useUpdateAuctionPack(pack.id);
  const [en, setEn] = useState(pack.title.en ?? '');
  const [ka, setKa] = useState(pack.title.ka ?? '');
  const [basis, setBasis] = useState(pack.rating_basis);
  const [status, setStatus] = useState(pack.status);
  const [ranked, setRanked] = useState(pack.in_ranked_rotation);
  const savedCountries = (pack.audience_countries ?? []).join(', ');
  const savedLanguages = (pack.audience_languages ?? []).join(', ');
  const [countries, setCountries] = useState(savedCountries);
  const [languages, setLanguages] = useState(savedLanguages);
  const countryCodes = parseAudienceCodes(countries, 'upper');
  const languageCodes = parseAudienceCodes(languages, 'lower');
  const audienceDirty = countryCodes.join(', ') !== savedCountries || languageCodes.join(', ') !== savedLanguages;
  const audienceValid = countryCodes.every((code) => /^[A-Z]{2}$/.test(code)) && languageCodes.every((code) => /^[a-z]{2,3}$/.test(code));
  const dirty = en !== (pack.title.en ?? '') || ka !== (pack.title.ka ?? '') || basis !== pack.rating_basis || status !== pack.status || ranked !== pack.in_ranked_rotation || audienceDirty;

  const save = () => {
    // Other locales are kept as they are; clearing the Georgian name removes it.
    const title = Object.fromEntries(Object.entries(pack.title).filter(([locale]) => locale !== 'en' && locale !== 'ka'));
    update.mutate(
      {
        title: { ...title, en: en.trim(), ...(ka.trim() ? { ka: ka.trim() } : {}) }, rating_basis: basis, status, in_ranked_rotation: ranked,
        // Sent only when changed, so a pack is never given an audience by an unrelated save.
        ...(audienceDirty ? { audience_countries: countryCodes, audience_languages: languageCodes } : {}),
      },
      {
        onSuccess: () => toast.success('Pack saved'),
        onError: (error) => showError(error, 'Could not save the pack'),
      }
    );
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-700">Name (English)</span>
          <Input value={en} onChange={(event) => setEn(event.target.value)} />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-700">Name (Georgian)</span>
          <Input value={ka} onChange={(event) => setKa(event.target.value)} />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-700">Ratings</span>
          <select className={cn(selectClass, 'w-full')} value={basis} onChange={(event) => setBasis(event.target.value as AuctionPackRatingBasis)}>
            {(Object.keys(BASIS_LABEL) as AuctionPackRatingBasis[]).map((value) => <option key={value} value={value}>{BASIS_LABEL[value]}</option>)}
          </select>
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-700">Status</span>
          <select className={cn(selectClass, 'w-full')} value={status} onChange={(event) => setStatus(event.target.value as AuctionPackStatus)}>
            <option value="draft">Draft</option>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </select>
        </label>
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-700">Only for countries</span>
          <Input value={countries} onChange={(event) => setCountries(event.target.value)} placeholder="Everyone" disabled={update.isPending} />
          <span className="block text-xs text-slate-500">Two-letter country codes, separated by commas: GE, TR. Leave empty for everyone.</span>
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-700">Only for languages</span>
          <Input value={languages} onChange={(event) => setLanguages(event.target.value)} placeholder="Everyone" disabled={update.isPending} />
          <span className="block text-xs text-slate-500">Language codes: ka, tr. A ranked match draws this pack only when every player at the table is from one of the countries or uses one of the languages.</span>
        </label>
      </div>
      {!audienceValid ? <p className="mt-2 text-xs font-medium text-red-600">Use two-letter country codes (GE) and two- or three-letter language codes (ka).</p> : null}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={ranked} onChange={(event) => setRanked(event.target.checked)} />
          In the ranked rotation
          <span className="text-xs text-slate-500">Ranked matches draw one pack at random from those that are active and in the rotation.</span>
        </label>
        <Button onClick={save} disabled={!dirty || !audienceValid || en.trim().length === 0 || update.isPending}>
          {update.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Save pack
        </Button>
      </div>
    </div>
  );
}

function DeckTable({ stats }: { stats: AuctionPackStats }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
            <th className="px-4 py-2 font-semibold">Line</th>
            <th className="px-4 py-2 font-semibold">Ready cards</th>
            {AUCTION_PACK_BANDS.map((band) => <th key={band} className="px-4 py-2 font-semibold">{BAND_LABEL[band]}</th>)}
          </tr>
        </thead>
        <tbody>
          {AUCTION_PACK_LINES.map((line) => {
            const short = stats.counts[line] < stats.minimum[line];
            return (
              <tr key={line} className="border-b border-slate-100 last:border-0">
                <td className="px-4 py-2 font-semibold text-slate-900">{line}</td>
                <td className={cn('px-4 py-2', short ? 'font-semibold text-red-600' : 'text-slate-700')}>
                  {stats.counts[line]} <span className="text-xs text-slate-400">needs {stats.minimum[line]}</span>
                </td>
                {AUCTION_PACK_BANDS.map((band) => {
                  const have = stats.bands[line][band];
                  const need = stats.deck[line][band];
                  return (
                    <td key={band} className={cn('px-4 py-2', have < need ? 'font-semibold text-amber-700' : 'text-slate-700')}>
                      {have} <span className="text-xs text-slate-400">a match takes {need}</span>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function CardRow({ card, pack, onEdit }: { card: AuctionPackCard; pack: AuctionPackDetail; onEdit: () => void }) {
  const updateCard = useUpdateAuctionPackCard(pack.id);
  const remove = useRemoveAuctionPackCard(pack.id);
  const busy = updateCard.isPending || remove.isPending;

  return (
    <tr className={cn('border-b border-slate-100 last:border-0', card.problems.length > 0 ? 'bg-red-50/40' : '')}>
      <td className="px-3 py-2">
        <div className="flex items-center gap-3">
          <PlayerPhoto player={card} />
          <div className="min-w-0">
            <div className="truncate font-medium text-slate-900">{card.name}</div>
            <div className="truncate text-xs text-slate-500">{[card.current_club, card.nationality, card.birth_year].filter(Boolean).join(' · ')}</div>
          </div>
        </div>
      </td>
      <td className="px-3 py-2">
        <select
          className={cn(selectClass, 'h-8')}
          value={card.position_group ?? ''}
          disabled={busy}
          title="The line this pack files him in"
          onChange={(event) => updateCard.mutate(
            { playerId: card.id, data: { position_group: event.target.value as AuctionPackLine } },
            { onError: (error) => showError(error, 'Could not move him to that line') }
          )}
        >
          {card.position_group === null ? <option value="">—</option> : null}
          {AUCTION_PACK_LINES.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </td>
      <td className="px-3 py-2">
        {card.position ? (
          <span className="flex flex-wrap items-center gap-1">
            <span className="rounded bg-slate-900 px-1.5 py-0.5 text-xs font-semibold text-white">{card.position}</span>
            {card.alt_positions.map((value) => <span key={value} className="rounded border border-slate-300 px-1.5 py-0.5 text-xs font-medium text-slate-600">{value}</span>)}
          </span>
        ) : <span className="text-xs font-semibold text-red-600">Missing</span>}
      </td>
      <td className="px-3 py-2">
        <span className="flex flex-wrap gap-1">
          {card.cards.length === 0 ? <span className="text-xs font-semibold text-red-600">None</span> : card.cards.map((entry) => (
            <Badge key={entry.version} variant="outline" className={BAND_STYLE[entry.band]} title={BAND_LABEL[entry.band]}>
              {entry.rating} {entry.version === 'prime' ? 'prime' : 'today'}
            </Badge>
          ))}
        </span>
      </td>
      <td className="px-3 py-2">
        {card.problems.length === 0 ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700"><Check className="h-3.5 w-3.5" /> Ready</span>
        ) : (
          <span className="flex flex-wrap gap-1">
            {card.problems.map((problem) => <Badge key={problem} variant="outline" className="border-red-200 bg-red-50 text-red-700">{PROBLEM_LABEL[problem]}</Badge>)}
          </span>
        )}
      </td>
      <td className="px-3 py-2 text-right">
        <span className="inline-flex gap-1">
          <Button variant="outline" size="sm" onClick={onEdit}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            title="Remove from this pack"
            onClick={() => remove.mutate(card.id, {
              onSuccess: () => toast.success(`${card.name} removed from the pack`),
              onError: (error) => showError(error, 'Could not remove him'),
            })}
          >
            {remove.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
          </Button>
        </span>
      </td>
    </tr>
  );
}

const PAGE_SIZE = 50;

type PackManager = NonNullable<AuctionPackDetail['managers']>[number];

function ManagerFace({ manager, size = 32 }: { manager: Pick<PackManager, 'image_url' | 'name'>; size?: number }) {
  if (!manager.image_url) {
    return (
      <span className="flex shrink-0 items-center justify-center rounded-md border border-dashed border-slate-300 bg-slate-50 text-slate-400" style={{ width: size, height: size }} title="No picture">
        <ImageOff className="h-3.5 w-3.5" />
      </span>
    );
  }
  return (
    // A picture may sit on any host an editor chose, so this is a plain image, not an optimised one.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={manager.image_url} alt={manager.name} width={size} height={size} loading="lazy" className="shrink-0 rounded-md border border-slate-200 bg-slate-100 object-cover" style={{ width: size, height: size }} />
  );
}

/** Every manager there is, ticked when he is in this pack. Saving makes the ticked ones the pack's managers. */
/** `save` is the pack section's own write: one write at a time across the chooser and the remove buttons, since each sends the whole list. */
function ChoosePackManagersDialog({ pack, current, save, onClose }: { pack: AuctionPackDetail; current: PackManager[]; save: ReturnType<typeof useSetAuctionPackManagers>; onClose: () => void }) {
  const all = useAuctionManagers();
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(current.map((manager) => manager.id)));
  const [search, setSearch] = useState('');
  const needle = search.trim().toLowerCase();
  const list = (all.data?.data ?? []).filter((manager) => needle === '' || manager.name.toLowerCase().includes(needle));
  const toggle = (id: string) => setChosen((before) => {
    const next = new Set(before);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !save.isPending) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Managers of {pack.title.en ?? pack.slug}</DialogTitle>
          <DialogDescription>Tick the managers a match with this pack may put up. A manager can be in several packs. New managers are made on the Managers page.</DialogDescription>
        </DialogHeader>
        <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search managers" />
        <div className="max-h-[40vh] overflow-y-auto rounded-lg border border-slate-200">
          {all.isLoading ? <div className="flex items-center gap-2 px-3 py-4 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading the managers</div> : null}
          {all.isError && !all.data ? <div className="px-3 py-4 text-sm text-red-600">Could not load the managers.</div> : null}
          {list.map((manager) => (
            <label key={manager.id} className={cn('flex cursor-pointer items-center gap-3 border-b border-slate-100 px-3 py-2 text-sm last:border-0 hover:bg-slate-50', manager.active ? '' : 'opacity-60')}>
              <input type="checkbox" className="h-4 w-4" checked={chosen.has(manager.id)} onChange={() => toggle(manager.id)} />
              <ManagerFace manager={manager} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-slate-900">{manager.name}</span>
                <span className="block truncate text-xs text-slate-500">{manager.style ? managerStyleName(manager.style) : 'Unknown style'}{manager.active ? '' : ' · rested'}</span>
              </span>
            </label>
          ))}
          {all.data && list.length === 0 ? <div className="px-3 py-4 text-sm text-slate-500">No manager matches.</div> : null}
        </div>
        <DialogFooter>
          <span className="mr-auto self-center text-xs text-slate-500">{chosen.size} chosen</span>
          <Button variant="outline" disabled={save.isPending} onClick={onClose}>Cancel</Button>
          <Button
            disabled={save.isPending || !all.data}
            onClick={() => save.mutate([...chosen], {
              onSuccess: () => { toast.success('Managers saved'); onClose(); },
              onError: (error) => showError(error, 'Could not save the managers'),
            })}
          >
            {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The pack's own managers. A match played with the pack puts them up after the players, when there is one for every seat. */
function PackManagers({ pack }: { pack: AuctionPackDetail }) {
  const save = useSetAuctionPackManagers(pack.id);
  const [choosing, setChoosing] = useState(false);
  // A server that still keeps one list of managers for every pack sends none of this.
  if (!pack.managers || !pack.manager_stats) return null;
  const managers = pack.managers;
  const stats = pack.manager_stats;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Managers</h3>
          <p className="text-xs text-slate-500">
            Put up after the players, in a new order every match. {stats.ready} can be put up · a match needs {stats.needed}, one for every seat.
          </p>
        </div>
        {/* The chooser starts from the list as it is: not while a removal is still on its way. */}
        <Button variant="outline" size="sm" disabled={save.isPending} onClick={() => setChoosing(true)}><Pencil className="h-3.5 w-3.5" /> Choose managers</Button>
      </div>
      {!stats.in_play ? (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Matches with this pack are played without managers until it has {stats.needed}. It has {stats.ready}.</span>
        </div>
      ) : null}
      {managers.length > 0 ? (
        <div className="mt-3 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {managers.map((manager) => (
            <div key={manager.id} className={cn('flex items-center gap-2 rounded-lg border border-slate-200 px-2 py-1.5', manager.active && manager.style ? '' : 'opacity-60')}>
              <ManagerFace manager={manager} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-slate-900">{manager.name}</span>
                <span className="block truncate text-[11px] text-slate-600">
                  {manager.style ? managerStyleName(manager.style) : 'Unknown style'}{manager.active ? '' : ' · rested'}
                </span>
              </span>
              <button
                type="button"
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600 disabled:opacity-40"
                title={`Take ${manager.name} out of this pack`}
                aria-label={`Take ${manager.name} out of this pack`}
                disabled={save.isPending}
                onClick={() => save.mutate(
                  managers.filter((entry) => entry.id !== manager.id).map((entry) => entry.id),
                  { onError: (error) => showError(error, 'Could not take him out') }
                )}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
      {choosing ? <ChoosePackManagersDialog pack={pack} current={managers} save={save} onClose={() => setChoosing(false)} /> : null}
    </div>
  );
}

export function AuctionPackEditor({ id }: { id: string }) {
  const pack = useAuctionPack(id);
  const [search, setSearch] = useState('');
  const [line, setLine] = useState<AuctionPackLine | ''>('');
  const [show, setShow] = useState<'all' | 'ready' | AuctionPackCardProblem>('all');
  const [band, setBand] = useState<AuctionPackBand | ''>('');
  const [shown, setShown] = useState(PAGE_SIZE);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [creating, setCreating] = useState(false);

  const cards = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (pack.data?.cards ?? []).filter((card) => (
      (needle === '' || card.name.toLowerCase().includes(needle))
      && (line === '' || card.position_group === line)
      && (show === 'all' || (show === 'ready' ? card.problems.length === 0 : card.problems.includes(show)))
      && (band === '' || card.cards.some((entry) => entry.band === band))
    ));
  }, [pack.data, search, line, show, band]);

  if (pack.isLoading) return <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading the pack</div>;
  if (pack.isError || !pack.data) {
    return <div className="text-sm text-red-600">{getErrorFeedback(pack.error, 'Could not load the pack').description ?? 'Could not load the pack'}</div>;
  }
  const data = pack.data;
  const editingCard = editing ? data.cards.find((card) => card.id === editing) ?? null : null;
  const problems = Object.entries(data.stats.problems) as [AuctionPackCardProblem, number][];
  const resetShown = () => setShown(PAGE_SIZE);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/auction/packs" className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"><ArrowLeft className="h-3.5 w-3.5" /> All packs</Link>
          <h2 className="mt-1 text-2xl font-bold text-slate-900">{data.title.en ?? data.slug}</h2>
          <div className="text-xs text-slate-500">{data.slug}</div>
        </div>
        <div className="flex items-center gap-4">
          <ReadyBar stats={data.stats} />
          <Button variant="outline" onClick={() => setCreating(true)}><UserPlus className="h-4 w-4" /> New footballer</Button>
          <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add players</Button>
        </div>
      </div>

      {audienceLabel(data) ? (
        <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
          <Globe className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong>Region pack.</strong> Only players from {audienceLabel(data)} get this pack in ranked matches, and only when everyone at the table qualifies. Everybody else never sees it.
          </span>
        </div>
      ) : null}

      {!data.stats.playable ? (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            This pack cannot be played yet: it is short of ready cards at {Object.entries(data.stats.shortfall).map(([key, count]) => `${key} (${count} more)`).join(', ')}.
          </span>
        </div>
      ) : null}

      <PackSettings key={`${data.id}:${JSON.stringify(data.title)}:${data.rating_basis}:${data.status}:${data.in_ranked_rotation}:${audienceLabel(data)}`} pack={data} />
      <DeckTable stats={data.stats} />
      <PackManagers pack={data} />
      <PackDealPanel packId={data.id} />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input className="pl-8" value={search} onChange={(event) => { setSearch(event.target.value); resetShown(); }} placeholder="Search this pack" />
        </div>
        <select className={selectClass} value={line} onChange={(event) => { setLine(event.target.value as AuctionPackLine | ''); resetShown(); }}>
          <option value="">All lines</option>
          {AUCTION_PACK_LINES.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
        <select className={selectClass} value={band} onChange={(event) => { setBand(event.target.value as AuctionPackBand | ''); resetShown(); }}>
          <option value="">All tiers</option>
          {AUCTION_PACK_BANDS.map((value) => <option key={value} value={value}>{BAND_LABEL[value]}</option>)}
        </select>
        <select className={selectClass} value={show} onChange={(event) => { setShow(event.target.value as typeof show); resetShown(); }}>
          <option value="all">All {data.stats.total} players</option>
          <option value="ready">Ready ({data.stats.ready})</option>
          {problems.map(([problem, count]) => <option key={problem} value={problem}>{PROBLEM_LABEL[problem]} ({count})</option>)}
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="px-3 py-2 font-semibold">Player</th>
              <th className="px-3 py-2 font-semibold">Line</th>
              <th className="px-3 py-2 font-semibold">Position · also plays</th>
              <th className="px-3 py-2 font-semibold">Cards</th>
              <th className="px-3 py-2 font-semibold">In matches</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {cards.slice(0, shown).map((card) => <CardRow key={card.id} card={card} pack={data} onEdit={() => setEditing(card.id)} />)}
          </tbody>
        </table>
        {cards.length === 0 ? <div className="px-4 py-8 text-sm text-slate-500">{data.stats.total === 0 ? 'This pack has no players yet.' : 'No player matches these filters.'}</div> : null}
      </div>
      {cards.length > shown ? (
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>Showing {shown} of {cards.length}</span>
          <Button variant="outline" size="sm" onClick={() => setShown(shown + PAGE_SIZE)}>Show more</Button>
        </div>
      ) : null}

      {editingCard ? <PlayerEditor key={editingCard.id} player={editingCard} line={editingCard.position_group} onClose={() => setEditing(null)} /> : null}
      {adding ? <AddPlayersDialog pack={data} onClose={() => setAdding(false)} /> : null}
      {creating ? <NewPlayerDialog pack={data} onClose={() => setCreating(false)} onCreated={(playerId) => { setCreating(false); setEditing(playerId); }} /> : null}
    </div>
  );
}
