import type { HarnessEngTask } from '@/types';

/** Pure: the tasks in the three piles the page shows. Each pile keeps the order the server sent (newest first). */
export function pileTasks(tasks: HarnessEngTask[] | undefined) {
  const all = tasks ?? [];
  return {
    todo: all.filter((t) => t.status === 'open'),
    doing: all.filter((t) => t.status === 'doing'),
    finished: all.filter((t) => t.status === 'done' || t.status === 'dropped'),
    done: all.filter((t) => t.status === 'done').length,
  };
}

/** Pure: where a task came from, in a few words. */
export function taskOrigin(t: Pick<HarnessEngTask, 'ideaNumber' | 'createdBy'>): string {
  if (!t.ideaNumber) return t.createdBy ? `Added by ${t.createdBy}` : 'Added by hand';
  return t.createdBy ? `From idea #${t.ideaNumber}, accepted by ${t.createdBy}` : `From idea #${t.ideaNumber}`;
}
