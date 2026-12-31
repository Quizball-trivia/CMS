// The pages of an editor who is no admin. Each is a right of its own (backend: harness.local_desk_editors); the server
// asks for it again on every request, so this only decides what is shown.

export type EditorRight = 'desk' | 'goals' | 'answers';
export type EditorRights = Record<EditorRight, boolean>;
export interface EditorAccess {
  rights: EditorRights;
  /** How much waits on each page; null: not theirs, or it could not be counted. */
  waiting: Record<EditorRight, number | null>;
}

export const EDITOR_PAGES: ReadonlyArray<{ right: EditorRight; href: string; title: string; georgian: string }> = [
  { right: 'desk', href: '/hq/local', title: 'Local questions', georgian: 'ადგილობრივი კითხვები' },
  { right: 'goals', href: '/hq/goals', title: 'Goals', georgian: 'გოლები' },
  { right: 'answers', href: '/hq/answers', title: 'Doubtful answers', georgian: 'საეჭვო პასუხები' },
];

/** An older server knows one page, and says nothing of rights. */
export const DESK_ONLY: EditorAccess = { rights: { desk: true, goals: false, answers: false }, waiting: { desk: null, goals: null, answers: null } };
export const accessOf = (me: { rights?: EditorRights; waiting?: EditorAccess['waiting'] }): EditorAccess => (me.rights ? { rights: me.rights, waiting: me.waiting ?? DESK_ONLY.waiting } : DESK_ONLY);

export const editorPages = (access: EditorAccess = DESK_ONLY) => EDITOR_PAGES.filter((p) => access.rights[p.right]);
/** Where an editor lands: the first of their pages on which something waits, else the first one. */
export function editorHome(access: EditorAccess = DESK_ONLY): string | null {
  const mine = editorPages(access);
  return (mine.find((p) => (access.waiting[p.right] ?? 0) > 0) ?? mine[0])?.href ?? null;
}
