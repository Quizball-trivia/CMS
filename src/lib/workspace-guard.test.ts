import { describe, expect, it } from 'vitest';
import { decideWorkspaceRoute } from './workspace-guard';
import { resolveWorkspace } from './workspace';

describe('resolveWorkspace', () => {
  it('defaults to quizball and accepts table-derby', () => {
    expect(resolveWorkspace(undefined)).toBe('quizball');
    expect(resolveWorkspace('')).toBe('quizball');
    expect(resolveWorkspace('quizball')).toBe('quizball');
    expect(resolveWorkspace('table-derby')).toBe('table-derby');
  });

  it.each(['table-derby\n'])('refuses %j instead of silently building Quizball', (value) => {
    expect(() => resolveWorkspace(value)).toThrow(/NEXT_PUBLIC_CMS_WORKSPACE/);
  });
});

describe('decideWorkspaceRoute in quizball mode', () => {
  it.each([
    '/categories',
    '/tdx',
    '/td-archive',
    '/%E0%A4%A',
  ])('leaves %s to the Quizball CMS', (path) => {
    expect(decideWorkspaceRoute(path, 'quizball')).toEqual({ type: 'allow' });
  });

  it.each([
    '/td',
    '/td/login',
    '/%74d/team',
  ])(
    'returns 404 for Table Derby path %s',
    (path) => {
      expect(decideWorkspaceRoute(path, 'quizball')).toEqual({ type: 'not-found' });
    },
  );
});

describe('decideWorkspaceRoute in table-derby mode', () => {
  it('sends / to /td', () => {
    expect(decideWorkspaceRoute('/', 'table-derby')).toEqual({ type: 'redirect', location: '/td' });
  });

  it.each([
    '/td',
    '/td/login',
    '/_next/webpack-hmr',
    '/__nextjs_original-stack-frames',
  ])('serves %s', (path) => {
    expect(decideWorkspaceRoute(path, 'table-derby')).toEqual({ type: 'allow' });
  });

  it.each([
    '/categories',
    '/api/bot-tuning',
    '/tdx',
    '/td/%2E%2E/questions',
    '/_next/%2E%2E/questions',
    '/%E0%A4%A',
  ])('returns 404 for %s', (path) => {
    expect(decideWorkspaceRoute(path, 'table-derby')).toEqual({ type: 'not-found' });
  });
});

describe('data requests', () => {
  it.each(['table-derby'] as const)('answers every data URL 404 in %s mode, as the App Router does without a proxy', (workspace) => {
    for (const path of ['/_next/data/build-1/categories.json', '/_next/data/build-1/index.json', '/_next/data/build-1/td/settings.json']) {
      expect(decideWorkspaceRoute(path, workspace)).toEqual({ type: 'not-found' });
    }
    // The form the proxy actually sees: already rewritten to the page path, flagged as data.
    expect(decideWorkspaceRoute('/categories', workspace, { dataRequest: true })).toEqual({ type: 'not-found' });
    expect(decideWorkspaceRoute('/td/settings', workspace, { dataRequest: true })).toEqual({ type: 'not-found' });
  });
});
