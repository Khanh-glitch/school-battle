/**
 * School Battle ships in English only (international PC release).
 * The legacy call sites pass [vi, en] pairs; we always resolve the English side.
 */
export type Lang = 'en';
export const getLang = (): Lang => 'en';
export function setLang(_l: Lang) {
  /* single language build */
}
export const L = (_vi: string, en: string) => en;
export type T2 = [vi: string, en: string];
export const tr = (t: T2) => t[1];
export function useLang(): Lang {
  return 'en';
}
if (typeof document !== 'undefined') document.documentElement.lang = 'en';
