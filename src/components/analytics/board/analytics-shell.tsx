'use client';

/** Analytics board page frame: warm grey canvas matching the dashboard cards. */
export function AnalyticsShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="-m-4 min-h-full bg-[#F3F4F0] px-4 pb-10 pt-4 md:-m-6 md:px-6 lg:-m-8 lg:px-8">
      {children}
    </div>
  );
}

const TAG_COLORS = ['#D4380D', '#C41D7F', '#531DAB', '#389E0D', '#D48806', '#0958D9', '#08979C', '#E8590C'];

export function TagPill({ tag }: { tag: string }) {
  let h = 0;
  for (const ch of tag) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const color = TAG_COLORS[h % TAG_COLORS.length];
  return (
    <span className="inline-flex rounded-md border px-1.5 py-0.5 text-[13px] font-medium leading-tight" style={{ color, borderColor: color }}>
      {tag}
    </span>
  );
}
