import { describe, expect, it } from 'vitest';
import { ACTIVITY_ALLOWED_EMAIL } from '@/lib/constants';
import { agentsOf } from './hq-agents';
import { canSeeTool, HQ_ANALYTICS_TOOLS, HQ_DEPARTMENTS } from './hq-departments';

const dept = (key: string) => HQ_DEPARTMENTS.find((d) => d.key === key)!;

describe('departments', () => {
  it('keeps the consolidated analytics pages under Analytics, Editor activity only for the allowed account', () => {
    const seen = (email: string | null) => HQ_ANALYTICS_TOOLS.filter((t) => canSeeTool(t, email)).map((t) => t.href);
    expect(seen(ACTIVITY_ALLOWED_EMAIL)).toEqual(['/hq/analytics', '/analytics', '/analytics/persons', '/analytics/app-health', '/activity']);
    expect(seen('someone@quizball.com')).toEqual(['/hq/analytics', '/analytics', '/analytics/persons', '/analytics/app-health']);
    expect(seen(null)).toEqual(['/hq/analytics', '/analytics', '/analytics/persons', '/analytics/app-health']);
    expect(canSeeTool({}, null)).toBe(true);
    expect(dept('marketing').tools.map((t) => t.href)).toEqual(['/hq/marketing/shorts', '/hq/marketing/shorts/posts', '/retention', '/announcements', '/users', '/stats']);
  });
});

describe('agents by department', () => {
  const agent = (slug: string) => ({ slug }) as never;

  it('puts a running agent in its department and stops suggesting it', () => {
    const running = [agent('question-maker'), agent('fact-checker'), agent('game-planner'), agent('growth-analyst')];
    expect(agentsOf('content', running).running.map((a) => a.slug)).toEqual(['question-maker', 'fact-checker']);
    expect(agentsOf('games', running).running.map((a) => a.slug)).toEqual(['game-planner']);
    expect(agentsOf('marketing', running).running.map((a) => a.slug)).toEqual(['growth-analyst']);
    expect(agentsOf('marketing', running).suggested.map((s) => s.slug)).not.toContain('growth-analyst');
    expect(agentsOf('marketing', undefined).suggested.map((s) => s.slug)).toContain('growth-analyst');
  });
});
