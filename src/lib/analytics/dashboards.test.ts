import { describe, expect, it } from 'vitest';
import { DASHBOARDS, LEGACY_DASHBOARD_REDIRECTS } from './dashboards';

describe('consolidated analytics dashboards', () => {
  it('defines 8 clean dashboards with unique slugs and zero broken accuracy tiles', () => {
    expect(DASHBOARDS).toHaveLength(8);
    const slugs = new Set(DASHBOARDS.map((d) => d.slug));
    expect(slugs.size).toBe(DASHBOARDS.length);

    for (const d of DASHBOARDS) {
      const insightIds = d.tiles.filter((t) => t.kind === 'insight').map((t) => t.id);
      expect(insightIds.length).toBeGreaterThan(0);
      expect(new Set(insightIds).size).toBe(insightIds.length);
      expect(insightIds).not.toContain('8967844');
      expect(insightIds).not.toContain('8967845');
    }
  });

  it('maps every legacy dashboard slug to an active consolidated dashboard', () => {
    const activeSlugs = new Set(DASHBOARDS.map((d) => d.slug));
    for (const [legacy, target] of Object.entries(LEGACY_DASHBOARD_REDIRECTS)) {
      expect(activeSlugs.has(legacy)).toBe(false);
      expect(activeSlugs.has(target)).toBe(true);
    }
  });
});
