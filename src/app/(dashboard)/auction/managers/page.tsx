'use client';

import { Gavel } from 'lucide-react';
import { AuctionManagerList } from '@/components/auction/auction-managers';
import { AuctionNav } from '../auction-ui';

export default function AuctionManagersPage() {
  return (
    <div className="min-h-screen bg-[#f8f9fb] py-10 text-foreground">
      <div className="mx-auto max-w-[1500px] space-y-8 px-8">
        <header className="space-y-1">
          <div className="flex items-center gap-3">
            <Gavel className="h-8 w-8 text-gray-800" />
            <h1 className="text-4xl font-black tracking-tight text-gray-900">Auction Managers</h1>
          </div>
          <p className="text-base font-medium text-gray-500">The managers put up after the players, and the style of play each one brings.</p>
        </header>
        <AuctionNav />
        <AuctionManagerList />
      </div>
    </div>
  );
}
