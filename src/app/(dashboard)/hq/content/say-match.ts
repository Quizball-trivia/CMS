// A match as our football records write it, in the words of a person. Pure.

const CUP: Readonly<Record<string, string>> = { CL: 'Champions League', FIWC: 'World Cup', EURO: 'Euro', COPA: 'Copa América', KLUB: 'Club World Cup' };
const ROUND: Readonly<Record<string, string>> = { group: 'group stage', r32: 'round of 32', r16: 'round of 16', quarter: 'quarter-final', semi: 'semi-final', final: 'final' };

/** Pure: "CL 2026 semi, 2026-04-28: …" as "Champions League 2026, semi-final, 28 Apr 2026: …". */
export const sayMatch = (text: string): string => text
  .replace(new RegExp(`\\b(${Object.keys(CUP).join('|')}) (\\d{4}) (${Object.keys(ROUND).join('|')})\\b`, 'g'), (_, cup: string, year: string, round: string) => `${CUP[cup]} ${year}, ${ROUND[round]}`)
  .replace(/\b\d{4}-\d{2}-\d{2}\b/g, (day) => {
    const at = new Date(`${day}T12:00:00Z`);
    return Number.isNaN(at.getTime()) ? day : at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  });
