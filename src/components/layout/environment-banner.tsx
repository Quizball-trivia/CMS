import { AlertTriangle, ShieldCheck } from 'lucide-react';

type CmsEnv = 'PROD' | 'STAGING';

const CONFIG: Record<
  CmsEnv,
  { label: string; className: string; Icon: typeof AlertTriangle }
> = {
  PROD: {
    label: 'PROD — live players',
    className: 'bg-red-600 text-white',
    Icon: AlertTriangle,
  },
  STAGING: {
    label: 'STAGING — safe sandbox',
    className: 'bg-emerald-600 text-white',
    Icon: ShieldCheck,
  },
};

function resolveEnv(): CmsEnv | null {
  const raw = process.env.NEXT_PUBLIC_CMS_ENV?.trim().toUpperCase();
  if (raw === 'PROD' || raw === 'STAGING') return raw;
  // Zero-config fallback now that the CMS lives on first-party subdomains:
  // cms.quizball.io is production, staging-cms.quizball.io is staging.
  // The env var (when set) still wins, e.g. for preview deploys.
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host === 'cms.quizball.io') return 'PROD';
    if (host === 'staging-cms.quizball.io') return 'STAGING';
  }
  return null;
}

export function EnvironmentBanner() {
  const env = resolveEnv();
  if (!env) return null;

  const { label, className, Icon } = CONFIG[env];

  return (
    <div
      role="status"
      aria-live="polite"
      className={`sticky top-0 z-[200] flex h-(--env-bar) items-center justify-center gap-2 px-4 text-xs font-semibold tracking-wide ${className}`}
    >
      {/* Drawers read this height and open below the bar, not under it. */}
      <style>{':root{--env-bar:1.75rem}'}</style>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{label}</span>
    </div>
  );
}
