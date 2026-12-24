'use client';

import { Gavel } from 'lucide-react';
import { AuctionAllPlayers } from '@/components/auction/auction-all-players';
import { AuctionNav } from '../../auction-ui';

export default function AuctionAllPlayersPage() {
  return (
    <div className="min-h-screen bg-[#f8f9fb] py-10 text-foreground">
      <div className="mx-auto max-w-[1500px] space-y-8 px-8">
        <header className="space-y-1">
          <div className="flex items-center gap-3">
            <Gavel className="h-8 w-8 text-gray-800" />
            <h1 className="text-4xl font-black tracking-tight text-gray-900">All Auction Players</h1>
          </div>
          <p className="text-base font-medium text-gray-500">Every footballer in the packs, once, with the packs he is in.</p>
        </header>
        <AuctionNav />
        <AuctionAllPlayers />
      </div>
    </div>
  );
}
