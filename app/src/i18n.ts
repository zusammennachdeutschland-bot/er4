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

// إيموجي جوه نصوص الواجهة بيطلع مربع فاضي على أجهزة مفيهاش خط الإيموجي،
// فبنشيله من النص. الأيقونات بتيجي صور Fluent Emoji 3D من مجلد icons.
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{2190}-\u{21FF}]/gu;
export function stripEmoji(s: string): string {
    if (!EMOJI.test(s)) return s;
    EMOJI.lastIndex = 0;
    return s.replace(EMOJI, '').replace(/[ \t]{2,}/g, ' ').trim();
}

export function T(ar: string, ctx?: string): string {
    if (current === 'ar') return stripEmoji(ar);
    const hit = STR[ctx ? ar + '#' + ctx : ar] ?? STR[ar];
    if (!hit) return stripEmoji(ar);
    return stripEmoji(current === 'de' ? (hit.de ?? ar) : (hit.en ?? ar));
}

// نص فيه قيم متغيرة: Tf('حصة {name} اتدفعت', { name }) — الترجمة بتحافظ على الأماكن {key}.
export function Tf(arTemplate: string, vars: Record<string, string | number>): string {
    let s = T(arTemplate);
    for (const [k, v] of Object.entries(vars)) s = s.split('{' + k + '}').join(String(v));
    return s;
}

// الأرقام: عربي-هندي في العربي، أرقام لاتينية في Deutsch/English.
// الأرقام لاتينية في كل اللغات (قرار صاحب التطبيق): 4:30 و1300، زي نص التذكيرات.
export function digits(v: string | number): string {
    return String(v);
}

export const LANGS: { id: Lang; name: string }[] = [
    { id: 'ar', name: 'العربية' },
    { id: 'de', name: 'Deutsch' },
    { id: 'en', name: 'English' },
];
