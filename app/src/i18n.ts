// لغة الواجهة: عربي (افتراضي) / Deutsch / English. الاختيار بيتحفظ في er4.lang.
// الأسماء وبيانات الطلبة والمجموعات بتفضل زي ما هي — الترجمة على نصوص الواجهة بس.
// أي نص مش في القاموس بيظهر عربي زي ما هو (fallback آمن).
// رسايل أولياء الأمور والتقارير اللي بتتبعت بره التطبيق بتفضل عربي دايمًا.

export type Lang = 'ar' | 'de' | 'en';

let current: Lang = 'ar';
export const setLang = (l: Lang) => { current = l; };
export const getLang = (): Lang => current;
export const isRtl = (): boolean => current === 'ar';

// القاموس: المفتاح هو النص العربي زي ما هو في الكود.
// de/en translations live in i18n.dict.ts (generated + hand-reviewed).
import { STR } from './i18n.dict';

export function T(ar: string, ctx?: string): string {
    if (current === 'ar') return ar;
    const hit = STR[ctx ? ar + '#' + ctx : ar] ?? STR[ar];
    if (!hit) return ar;
    return current === 'de' ? (hit.de ?? ar) : (hit.en ?? ar);
}

// نص فيه قيم متغيرة: Tf('حصة {name} اتدفعت', { name }) — الترجمة بتحافظ على الأماكن {key}.
export function Tf(arTemplate: string, vars: Record<string, string | number>): string {
    let s = T(arTemplate);
    for (const [k, v] of Object.entries(vars)) s = s.split('{' + k + '}').join(String(v));
    return s;
}

// الأرقام: عربي-هندي في العربي، أرقام لاتينية في Deutsch/English.
export function digits(v: string | number): string {
    const s = String(v);
    if (current === 'ar') return s.replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
    return s;
}

export const LANGS: { id: Lang; name: string }[] = [
    { id: 'ar', name: 'العربية' },
    { id: 'de', name: 'Deutsch' },
    { id: 'en', name: 'English' },
];
