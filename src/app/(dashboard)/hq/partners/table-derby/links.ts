/** Table Derby's own CMS for this environment: production from cms.quizball.io, staging from staging-cms (NEXT_PUBLIC_CMS_ENV
 *  first when set, as the environment banner decides). Null elsewhere (a local or preview build). */
export function tableDerbyCmsUrl(): string | null {
  const env = process.env.NEXT_PUBLIC_CMS_ENV?.trim().toUpperCase();
  const host = typeof window === 'undefined' ? '' : window.location.hostname;
  const resolved = env === 'PROD' || env === 'STAGING' ? env : host === 'cms.quizball.io' ? 'PROD' : host === 'staging-cms.quizball.io' ? 'STAGING' : null;
  if (resolved === 'PROD') return 'https://cms.table-derby.quizball.io/td';
  if (resolved === 'STAGING') return 'https://staging-cms.table-derby.quizball.io/td';
  return null;
}
