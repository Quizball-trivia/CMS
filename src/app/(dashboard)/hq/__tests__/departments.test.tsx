import { expect, it } from 'vitest';
import { HQ_DEPARTMENTS } from '@/lib/hq-departments';

it('only ever links to a real web page', async () => {
  const { safeLink } = await import('../reports');
  expect(safeLink('https://fund.example/portfolio')).toBe('https://fund.example/portfolio');
  expect(safeLink('http://fund.example')).toBe('http://fund.example/');
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'their website', '', 'ftp://x.example']) expect(safeLink(bad)).toBeNull();
});

it('links to Refused answers instead of Content gaps in the HQ menu', () => {
  const content = HQ_DEPARTMENTS.find((d) => d.key === 'content')!;
  expect(content.tools.some((t) => t.href === '/hq/content-gaps')).toBe(false);
  expect(content.tools[0]).toMatchObject({ title: 'Refused answers', href: '/hq/content?tab=refused' });
});
