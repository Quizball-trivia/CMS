'use client';

import { Gavel } from 'lucide-react';
import { AuctionPackList } from '@/components/auction/auction-packs';
import { AuctionNav } from '../auction-ui';

export default function AuctionPacksPage() {
  return (
    <div className="min-h-screen bg-[#f8f9fb] py-10 text-foreground">
      <div className="mx-auto max-w-[1500px] space-y-8 px-8">
        <header className="space-y-1">
          <div className="flex items-center gap-3">
            <Gavel className="h-8 w-8 text-gray-800" />
            <h1 className="text-4xl font-black tracking-tight text-gray-900">Auction Packs</h1>
          </div>
          <p className="text-base font-medium text-gray-500">Which footballers a match can put up, and what each still needs to be a card.</p>
        </header>
        <AuctionNav />
        <AuctionPackList />
      </div>
    </div>
  );
}
