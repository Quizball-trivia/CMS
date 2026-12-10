import type { AuctionManagerStyle } from '@/types';

/** "park_the_bus" → "Park the bus". The styles are named by the game's rules; HQ only shows them. */
export function managerStyleName(style: string | null): string {
  if (!style) return 'Unknown style';
  const words = style.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const LINES = [['gk', 'goalkeeper'], ['def', 'defence'], ['mid', 'midfield'], ['att', 'attack']] as const;

/** What a style does to a side's lines, in rating points: "+5 defence, −2 attack". */
export function managerStyleEffect(style: AuctionManagerStyle | undefined): string {
  if (!style) return '';
  const parts = LINES.filter(([key]) => style[key] !== 0).map(([key, label]) => `${style[key] > 0 ? '+' : '−'}${Math.abs(style[key])} ${label}`);
  return parts.length > 0 ? parts.join(', ') : 'No change';
}
