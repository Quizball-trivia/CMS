// The agents of HQ by department. The harness says which agents exist; this file says who they work for.

import type { HarnessAgent, HqDepartmentKey } from '@/types';

/** Agents listed nowhere work for Content. */
const DEPARTMENT_OF: Record<string, HqDepartmentKey> = {
  'game-planner': 'games',
  'game-scout': 'games',
  // Reads what players write to us (the Feedback page).
  'feedback-reader': 'marketing',
  'growth-analyst': 'marketing',
  'investor-scout': 'investors',
  'investor-update-writer': 'investors',
};

/** The department an agent works for: where it is listed, else Content. */
export function departmentOfAgent(slug: string): HqDepartmentKey {
  return DEPARTMENT_OF[slug] ?? 'content';
}

/** A department's agents, from the harness. */
export function agentsOf(department: HqDepartmentKey, agents: HarnessAgent[] | undefined): HarnessAgent[] {
  return (agents ?? []).filter((a) => departmentOfAgent(a.slug) === department);
}

/** Of a department's agents, how many are working and how many are paused (their own switch, or the switch for all). */
export function atWork(running: HarnessAgent[], allPaused: boolean | undefined): { on: number; paused: number } {
  const on = allPaused ? 0 : running.filter((a) => a.status === 'active').length;
  return { on, paused: running.length - on };
}
