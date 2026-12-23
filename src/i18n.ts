import { useSyncExternalStore } from 'react';

export type Lang = 'vi' | 'en';
const KEY = 'bos-lang';
let lang: Lang = 'vi';
try {
  const s = localStorage.getItem(KEY);
  if (s === 'en' || s === 'vi') lang = s;
} catch {
  /* chế độ riêng tư: dùng mặc định */
}
const subs = new Set<() => void>();
export const getLang = () => lang;
export function setLang(l: Lang) {
  lang = l;
  document.documentElement.lang = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* bỏ qua */
  }
  subs.forEach((f) => f());
}
export const L = (vi: string, en: string) => (lang === 'vi' ? vi : en);
export type T2 = [vi: string, en: string];
export const tr = (t: T2) => (lang === 'vi' ? t[0] : t[1]);
export function useLang() {
  return useSyncExternalStore((cb) => {
    subs.add(cb);
    return () => subs.delete(cb);
  }, getLang);
}
