import { describe, expect, it } from 'vitest';
import { resolveTdConfig, tdContentSecurityPolicy } from '../env';

const TD = { NEXT_PUBLIC_CMS_WORKSPACE: 'table-derby' };
const HOSTED = { ...TD, VERCEL: '1' };

describe('resolveTdConfig', () => {
  it('is inert in the Quizball workspace, whatever else is set', () => {
    expect(resolveTdConfig({ NEXT_PUBLIC_TD_API_MOCK: ' 1 ', NEXT_PUBLIC_CMS_ENV: 'PRODUCTION', VERCEL: '1' })).toEqual({
      deployEnv: 'local',
      apiUrl: '',
      apiOrigin: null,
      mock: false,
    });
  });

  it('refuses the mock API in every hosted build or named product environment, staging included', () => {
    // Its demo accounts sign in with a public password.
    for (const env of [
      { ...HOSTED, NEXT_PUBLIC_CMS_ENV: 'STAGING', VERCEL_ENV: 'production' },
      { ...HOSTED, NEXT_PUBLIC_CMS_ENV: 'STAGING', VERCEL_ENV: 'preview' },
      { ...HOSTED, NEXT_PUBLIC_CMS_ENV: 'PROD' },
      { ...TD, NEXT_PUBLIC_CMS_ENV: 'STAGING' },
      { ...TD, NEXT_PUBLIC_CMS_ENV: 'PROD' },
    ])
      expect(() => resolveTdConfig({ ...env, NEXT_PUBLIC_TD_API_MOCK: '1' }), JSON.stringify(env)).toThrow(/local development only/);
    // Hosted without a product environment is refused before the mock is looked at.
    expect(() => resolveTdConfig({ ...TD, VERCEL: 'true', NEXT_PUBLIC_TD_API_MOCK: '1' })).toThrow(/must set NEXT_PUBLIC_CMS_ENV/);
  });

  it('counts a deployment marker that is present but empty as set', () => {
    expect(() => resolveTdConfig({ ...TD, NEXT_PUBLIC_CMS_ENV: '', NEXT_PUBLIC_TD_API_MOCK: '1' })).toThrow(/local development only/);
    expect(() => resolveTdConfig({ ...TD, VERCEL: '', NEXT_PUBLIC_TD_API_MOCK: '1' })).toThrow(/must set NEXT_PUBLIC_CMS_ENV/);
    expect(() => resolveTdConfig({ ...TD, VERCEL: '', NEXT_PUBLIC_TD_API_URL: 'https://api.example.test' })).toThrow(/must set NEXT_PUBLIC_CMS_ENV/);
    expect(() => resolveTdConfig({ ...TD, RAILWAY_PROJECT_ID: 'p1', NEXT_PUBLIC_TD_API_MOCK: '1' })).toThrow(/must set NEXT_PUBLIC_CMS_ENV/);
    // Unset is still local.
    expect(resolveTdConfig({ ...TD, NEXT_PUBLIC_CMS_ENV: undefined, VERCEL: undefined, NEXT_PUBLIC_TD_API_MOCK: '1' })).toMatchObject({ mock: true });
  });

  it.each(['prod', 'local'])('refuses the unknown product environment %j', (value) => {
    expect(() => resolveTdConfig({ ...TD, NEXT_PUBLIC_CMS_ENV: value, NEXT_PUBLIC_TD_API_MOCK: '1' })).toThrow(/NEXT_PUBLIC_CMS_ENV/);
  });

  it.each([' 1 ', 'true'])('refuses the non-canonical mock flag %j', (value) => {
    expect(() => resolveTdConfig({ ...TD, NEXT_PUBLIC_TD_API_MOCK: value })).toThrow(/"1", "0" or unset/);
  });

  it('needs a valid API URL unless mocked, https outside local development', () => {
    expect(() => resolveTdConfig(TD)).toThrow(/NEXT_PUBLIC_TD_API_URL/);
    expect(() => resolveTdConfig({ ...TD, NEXT_PUBLIC_TD_API_URL: 'not a url' })).toThrow(/not a valid URL/);
    expect(() => resolveTdConfig({ ...HOSTED, NEXT_PUBLIC_CMS_ENV: 'PROD', NEXT_PUBLIC_TD_API_URL: 'http://api.example.test' })).toThrow(/https/);
    expect(() => resolveTdConfig({ ...HOSTED, NEXT_PUBLIC_CMS_ENV: 'STAGING', NEXT_PUBLIC_TD_API_URL: 'http://api.example.test' })).toThrow(/https/);
    expect(resolveTdConfig({ ...TD, NEXT_PUBLIC_TD_API_URL: 'http://localhost:8080/' })).toMatchObject({
      apiUrl: 'http://localhost:8080',
      apiOrigin: 'http://localhost:8080',
    });
    expect(resolveTdConfig({ ...HOSTED, NEXT_PUBLIC_CMS_ENV: 'PROD', NEXT_PUBLIC_TD_API_URL: 'https://api.example.test/v1/' })).toEqual({
      deployEnv: 'production',
      apiUrl: 'https://api.example.test/v1',
      apiOrigin: 'https://api.example.test',
      mock: false,
    });
  });
});

describe('tdContentSecurityPolicy', () => {
  const directive = (policy: string, name: string) =>
    policy.split('; ').find((d) => d.startsWith(`${name} `));

  it('lets the browser connect only to the CMS itself and the TD API', () => {
    const config = resolveTdConfig({ ...HOSTED, NEXT_PUBLIC_CMS_ENV: 'PROD', NEXT_PUBLIC_TD_API_URL: 'https://api.example.test/v1' });
    expect(directive(tdContentSecurityPolicy(config), 'connect-src')).toBe("connect-src 'self' https://api.example.test");
  });

  it('keeps foreign scripts, images and framing out, and no eval outside local development', () => {
    const config = resolveTdConfig({ ...HOSTED, NEXT_PUBLIC_CMS_ENV: 'PROD', NEXT_PUBLIC_TD_API_URL: 'https://api.example.test/v1' });
    const policy = tdContentSecurityPolicy(config);
    expect(directive(policy, 'default-src')).toBe("default-src 'self'");
    expect(directive(policy, 'img-src')).toBe("img-src 'self' data: blob:");
    expect(directive(policy, 'frame-ancestors')).toBe("frame-ancestors 'none'");
    expect(directive(policy, 'object-src')).toBe("object-src 'none'");
    expect(directive(policy, 'base-uri')).toBe("base-uri 'self'");
    expect(directive(policy, 'script-src')).not.toContain('unsafe-eval');
  });
});
