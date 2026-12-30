/** The language a local editor chose on their page. The menu beside the page speaks it too. */
export const DESK_LANG_STORAGE_KEY = 'quizball_local_desk_lang';
const CHANGED = 'quizball:local-desk-lang';

export function readDeskLang(): 'en' | 'ka' {
  try {
    return window.localStorage.getItem(DESK_LANG_STORAGE_KEY) === 'ka' ? 'ka' : 'en';
  } catch {
    return 'en';
  }
}
export function saveDeskLang(lang: 'en' | 'ka'): void {
  try {
    window.localStorage.setItem(DESK_LANG_STORAGE_KEY, lang);
  } catch {
    // No storage here: it holds until the page is left.
  }
  window.dispatchEvent(new Event(CHANGED));
}
export function onDeskLang(changed: () => void): () => void {
  window.addEventListener(CHANGED, changed);
  return () => window.removeEventListener(CHANGED, changed);
}
