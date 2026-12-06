import { expect, it } from 'vitest';

it('only ever links to a real web page', async () => {
  const { safeLink } = await import('../reports');
  expect(safeLink('https://fund.example/portfolio')).toBe('https://fund.example/portfolio');
  expect(safeLink('http://fund.example')).toBe('http://fund.example/');
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'their website', '', 'ftp://x.example']) expect(safeLink(bad)).toBeNull();
});
