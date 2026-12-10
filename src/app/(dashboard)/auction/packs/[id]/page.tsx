'use client';

import { use } from 'react';
import { AuctionPackEditor } from '@/components/auction/auction-packs';
import { AuctionNav } from '../../auction-ui';

export default function AuctionPackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <div className="min-h-screen bg-[#f8f9fb] py-10 text-foreground">
      <div className="mx-auto max-w-[1500px] space-y-8 px-8">
        <AuctionNav />
        <AuctionPackEditor id={id} />
      </div>
    </div>
  );
}
