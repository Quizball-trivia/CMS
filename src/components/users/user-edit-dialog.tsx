'use client';

import { useId, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { useAdjustWallet, useBanUser, useSetProgression, useUnbanUser } from '@/hooks';
import { ApiClientError } from '@/services';
import {
  ADMIN_RANK_GAMES,
  ADMIN_RANK_MAX,
  ADMIN_RANK_MIN,
  type AdminRankGame,
  type AdminSetProgressionBody,
  type AdminUserListItem,
} from '@/types/admin-users';

interface UserEditDialogProps {
  user: AdminUserListItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Parse a value into an integer, or null if blank. Returns NaN on invalid input. */
function parseValue(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  return Number(trimmed);
}

/**
 * Set-only field row. The admin types the exact new value; the current value is
 * shown for reference. (Grant/delta was removed — when you can see the current
 * value, "set 200" and "grant -100" are equivalent, so absolute-only is simpler.)
 */
function EditRow({
  label,
  current,
  value,
  onValue,
  disabled,
  note,
  hint,
  editableWhenEmpty,
}: {
  label: string;
  current: number | null;
  value: string;
  onValue: (next: string) => void;
  disabled?: boolean;
  note?: string;
  /** Shown under the field whatever its value (e.g. why a rank is not on the board yet). */
  hint?: string;
  /** A field that can be given a first value (a game the player has not played yet). */
  editableWhenEmpty?: boolean;
}) {
  // Ties the label to its input, so a screen reader names the field instead of reading only "new value".
  const id = useId();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-sm">
        {label}
        <span className="ml-2 text-xs text-gray-400">current: {current ?? '—'}</span>
      </Label>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        placeholder="new value"
        value={value}
        disabled={disabled || (current === null && !editableWhenEmpty)}
        onChange={(e) => onValue(e.target.value)}
      />
      {current === null && note && <p className="text-xs text-amber-600">{note}</p>}
      {hint && <p className="text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

export function UserEditDialog({ user, open, onOpenChange }: UserEditDialogProps) {
  const [xp, setXp] = useState('');
  const [rp, setRp] = useState('');
  const [coins, setCoins] = useState('');
  const [gameRanks, setGameRanks] = useState<Record<AdminRankGame, string>>({ kickoff: '', tic_tac_toe: '', auction: '' });
  const [reason, setReason] = useState('');
  const [notify, setNotify] = useState(true);

  const setProgression = useSetProgression();
  const adjustWallet = useAdjustWallet();
  const banUser = useBanUser();
  const unbanUser = useUnbanUser();
  const saving = setProgression.isPending || adjustWallet.isPending;
  const banPending = banUser.isPending || unbanUser.isPending;
  // Any in-flight mutation locks the whole dialog so save/ban can't overlap on
  // the same user.
  const busy = saving || banPending;

  const validation = useMemo(() => {
    const fields = [
      { v: xp, name: 'XP' },
      { v: rp, name: 'RP' },
      { v: coins, name: 'Coins' },
      ...ADMIN_RANK_GAMES.map(({ key, label }) => ({ v: gameRanks[key], name: `${label} rank` })),
    ];
    const touched = fields.filter(({ v }) => v.trim() !== '');
    const invalid = touched.find(({ v }) => !Number.isInteger(parseValue(v) ?? NaN));
    const outOfRange = ADMIN_RANK_GAMES.find(({ key }) => {
      const value = parseValue(gameRanks[key]);
      return value !== null && Number.isInteger(value) && (value < ADMIN_RANK_MIN || value > ADMIN_RANK_MAX);
    });
    return {
      hasChange: touched.length > 0,
      invalidField: invalid?.name ?? null,
      rankOutOfRange: outOfRange ? `${outOfRange.label} rank` : null,
    };
  }, [xp, rp, coins, gameRanks]);

  if (!user) return null;

  const handleSave = async () => {
    if (!validation.hasChange) {
      toast.error('Nothing to change — enter at least one value');
      return;
    }
    if (validation.invalidField) {
      toast.error(`${validation.invalidField} must be a whole number`);
      return;
    }
    if (validation.rankOutOfRange) {
      toast.error(`${validation.rankOutOfRange} must be between ${ADMIN_RANK_MIN} and ${ADMIN_RANK_MAX}`);
      return;
    }
    if (reason.trim().length < 3) {
      toast.error('A reason (min 3 characters) is required');
      return;
    }

    const reasonText = reason.trim();
    const idempotencyKey = `cms-${user.id}-${Date.now()}`;

    // XP/RP → absolute "set" mode.
    const xpValue = parseValue(xp);
    const rpValue = parseValue(rp);
    const progressionBody: AdminSetProgressionBody = { reason: reasonText, notify };
    if (xpValue !== null) progressionBody.xp = { mode: 'set', value: xpValue };
    if (rpValue !== null && user.rp !== null) progressionBody.rp = { mode: 'set', value: rpValue };
    // Each game's rank is its own number: only the ones typed in are sent.
    if (user.game_ranks) {
      for (const { key } of ADMIN_RANK_GAMES) {
        const value = parseValue(gameRanks[key]);
        if (value !== null) progressionBody.gameRanks = { ...progressionBody.gameRanks, [key]: { mode: 'set', value } };
      }
    }

    // Coins → the store endpoint is delta-based, so compute delta = target − current.
    const coinsValue = parseValue(coins);
    const coinsDelta = coinsValue === null ? 0 : coinsValue - user.coins;

    try {
      if (progressionBody.xp || progressionBody.rp || progressionBody.gameRanks) {
        await setProgression.mutateAsync({ userId: user.id, body: progressionBody });
      }
      if (coinsDelta !== 0) {
        await adjustWallet.mutateAsync({
          userId: user.id,
          coinsDelta,
          reason: reasonText,
          idempotencyKey,
          notify,
        });
      }
      toast.success(`Updated ${user.nickname ?? user.email ?? 'user'}`);
      onOpenChange(false);
    } catch (error) {
      const message =
        error instanceof ApiClientError ? error.message : 'Failed to apply changes';
      toast.error(message);
    }
  };

  const handleBan = async () => {
    const name = user.nickname ?? user.email ?? 'this user';
    if (reason.trim().length < 3) {
      toast.error('A reason (min 3 characters) is required to ban');
      return;
    }
    if (!window.confirm(`Ban ${name}? This blocks login and zeroes their RP (restored on unban).`)) {
      return;
    }
    try {
      await banUser.mutateAsync({ userId: user.id, reason: reason.trim(), zeroRp: true });
      toast.success(`Banned ${name}`);
      onOpenChange(false);
    } catch (error) {
      const message = error instanceof ApiClientError ? error.message : 'Failed to ban user';
      toast.error(message);
    }
  };

  const handleUnban = async () => {
    const name = user.nickname ?? user.email ?? 'this user';
    if (!window.confirm(`Unban ${name}? Login is restored and their pre-ban RP is reinstated.`)) {
      return;
    }
    try {
      await unbanUser.mutateAsync({ userId: user.id });
      toast.success(`Unbanned ${name}`);
      onOpenChange(false);
    } catch (error) {
      const message = error instanceof ApiClientError ? error.message : 'Failed to unban user';
      toast.error(message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>Edit {user.nickname ?? user.email ?? 'user'}</DialogTitle>
          <DialogDescription>
            Enter the exact new value for any field. Changes are logged with your admin identity.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-2">
          <div className="grid grid-cols-2 gap-4">
            <EditRow label="XP" current={user.total_xp} value={xp} onValue={setXp} disabled={busy} />
            <EditRow label="Coins" current={user.coins} value={coins} onValue={setCoins} disabled={busy} />
          </div>

          <div className="space-y-3">
            <div>
              <p className="text-sm font-medium text-slate-900">Rank points by game</p>
              <p className="text-xs text-gray-500">
                This season&apos;s rank in each game, set separately. It moves the player&apos;s leaderboard place and
                who they are matched with.
              </p>
            </div>
            {user.game_ranks ? (
              <div className="grid grid-cols-3 gap-3">
                {ADMIN_RANK_GAMES.map(({ key, label }) => {
                  const rank = user.game_ranks![key];
                  return (
                    <EditRow
                      key={key}
                      label={label}
                      current={rank.rp}
                      value={gameRanks[key]}
                      onValue={(next) => setGameRanks((prev) => ({ ...prev, [key]: next }))}
                      disabled={busy}
                      editableWhenEmpty
                      hint={
                        rank.placed
                          ? undefined
                          : `Not on the board yet: ${rank.placement_played} of 3 placement games played.`
                      }
                    />
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-amber-600">
                {user.game_ranks === null
                  ? 'No ranked season is open, so game ranks cannot be edited.'
                  : 'Game ranks are not available from this server yet.'}
              </p>
            )}
            <EditRow
              label="Old ladder RP (mobile app)"
              current={user.rp}
              value={rp}
              onValue={setRp}
              disabled={busy}
              note="No profile on the old ladder — it can't be edited until they play a ranked match there."
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-reason" className="text-sm">
              Reason <span className="text-red-500">*</span>
            </Label>
            <Textarea
              id="edit-reason"
              placeholder="e.g. event correction, support grant"
              value={reason}
              disabled={busy}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none">
            <Checkbox
              checked={notify}
              disabled={busy}
              onCheckedChange={(checked) => setNotify(checked === true)}
            />
            Notify user (sends an in-app notification about the change)
          </label>

          {/* Danger zone: ban / unban */}
          <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50/40 px-3 py-2.5">
            <div>
              <p className="text-sm font-medium text-red-700">
                {user.is_banned ? 'Account banned' : 'Ban account'}
              </p>
              <p className="text-xs text-gray-500">
                {user.is_banned
                  ? 'Login is blocked. Unban to restore access and pre-ban RP.'
                  : 'Blocks login, zeroes RP (restored on unban). A reason is required.'}
              </p>
            </div>
            {user.is_banned ? (
              <Button
                variant="outline"
                size="sm"
                onClick={handleUnban}
                disabled={busy}
              >
                {unbanUser.isPending ? 'Unbanning…' : 'Unban'}
              </Button>
            ) : (
              <Button
                variant="destructive"
                size="sm"
                onClick={handleBan}
                disabled={busy}
              >
                {banUser.isPending ? 'Banning…' : 'Ban'}
              </Button>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={busy}>
            {saving ? 'Saving…' : 'Save changes'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
