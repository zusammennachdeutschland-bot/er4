// حصن المسلم: كل الأبواب في مكان واحد، جاية من HISN_FULL (134 باب، 291 ذكر).
// الصباح والمساء محتفظين بنفس الـ id بتاعهم عشان العدّادات القديمة والودجت والسباق يفضلوا شغالين.
import { HISN_FULL } from './hisn.data';
import { DUAS } from './native';

export type HisnItem = { id: string; t: string; n: number; a?: string; r?: string; s?: string };
export type HisnChapter = {
    id: string;
    title: string;
    titleDe: string;
    titleEn: string;
    kind: 'adhkar' | 'dua';
    window?: 'morning' | 'evening' | 'any';
    items: HisnItem[];
};

const pad = (n: number) => String(n).padStart(2, '0');

/** الأبواب اللي بتتصدّر القايمة: الصباح، المساء، وبعدهم الأدعية. الباقي بترتيبه. */
export const HISN_PINNED = ['morning', 'evening', 'duas'];

const ALL_CHAPTERS: HisnChapter[] = [
    ...HISN_FULL.map((c) => ({
        id: c.id,
        title: c.title,
        titleDe: c.title,
        titleEn: c.title,
        kind: 'adhkar' as const,
        window: c.window,
        items: c.items,
    })),
    {
        id: 'duas', title: 'الأدعية', titleDe: 'Bittgebete', titleEn: 'Duas', kind: 'dua' as const, window: 'any',
        items: DUAS.map((d, i) => ({ id: 'duas-' + pad(i + 1), t: d.t, n: 1, s: d.s, a: d.v })),
    },
];

/** الترتيب اللي بيظهر في القايمة: الصباح والمساء والأدعية الأول، وبعدهم باقي الـ134 باب بترتيبهم. */
export const HISN_CHAPTERS: HisnChapter[] = [
    ...HISN_PINNED.map((id) => ALL_CHAPTERS.find((c) => c.id === id)).filter((c): c is HisnChapter => !!c),
    ...ALL_CHAPTERS.filter((c) => !HISN_PINNED.includes(c.id)),
];

export const hisnChapter = (id: string): HisnChapter | undefined => HISN_CHAPTERS.find((c) => c.id === id);

/** الأبواب اللي بتقرا من المخزن القديم (أذكار الصباح/المساء) — عشان العدّادات والودجت ما يتغيّروش. */
export const hisnLegacy = (id: string): boolean => id === 'morning' || id === 'evening' || id === 'leaving';
