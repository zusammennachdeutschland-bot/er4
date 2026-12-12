// تلاوة المصحف: الملفات بتيجي من verses.quran.com، وبنحفظها على الموبايل أول مرة تتشغّل
// عشان تاني مرة تشتغل من غير نت. النص والصفحات والورد أصلًا جوّه التطبيق.
const CACHE = 'er4-quran-audio-v1';

/** مرجع آية: رقم السورة ورقم الآية، وممكن عناصر إضافية بعدهما (زي نص الآية). */
type AyahRef = readonly [number, number, ...unknown[]];

export const ayahUrl = (s: number, n: number): string =>
    `https://verses.quran.com/Alafasy/mp3/${String(s).padStart(3, '0')}${String(n).padStart(3, '0')}.mp3`;

const hasCache = (): boolean => typeof caches !== 'undefined';

/** رابط التشغيل: من الكاش لو موجود، وإلا بننزّله ونحفظه وبعدين نشغّله. */
export async function ayahSrc(s: number, n: number): Promise<string> {
    const url = ayahUrl(s, n);
    if (!hasCache()) return url;
    try {
        const c = await caches.open(CACHE);
        let r = await c.match(url);
        if (!r) {
            r = await fetch(url, { cache: 'no-store' });
            if (!r.ok) return url;
            await c.put(url, r.clone());
        }
        const blob = await r.blob();
        return URL.createObjectURL(blob);
    } catch {
        return url;
    }
}

/** كام آية من الصفحة دي متاحة أوفلاين. */
export async function pageOffline(list: readonly AyahRef[]): Promise<{ have: number; total: number }> {
    const total = list.length;
    if (!hasCache() || !total) return { have: 0, total };
    try {
        const c = await caches.open(CACHE);
        let have = 0;
        for (const [s, n] of list) if (await c.match(ayahUrl(s, n))) have++;
        return { have, total };
    } catch { return { have: 0, total }; }
}

/** مسح تلاوة سورة واحدة بس من الموبايل (النص والورد ما لهمش دعوة). */
export async function deleteList(list: readonly AyahRef[]): Promise<number> {
    if (!hasCache() || !list.length) return 0;
    try {
        const c = await caches.open(CACHE);
        let n = 0;
        for (const [s, a] of list) if (await c.delete(ayahUrl(s, a))) n++;
        return n;
    } catch { return 0; }
}

/** مسح التلاوة المحفوظة كلها (النص والورد مالهمش دعوة). */
export async function clearQuranAudio(): Promise<boolean> {
    if (!hasCache()) return false;
    try { return await caches.delete(CACHE); } catch { return false; }
}

/** كام آية من القائمة دي محفوظة بالفعل. */
export async function countCached(list: readonly AyahRef[]): Promise<number> {
    if (!hasCache() || !list.length) return 0;
    try {
        const c = await caches.open(CACHE);
        let have = 0;
        for (const [s, n] of list) if (await c.match(ayahUrl(s, n))) have++;
        return have;
    } catch { return 0; }
}

/** تنزيل سورة كاملة: بينزّل الناقص بس، وبيكمّل من غير ما يبدأ من الأول، وبيقبل الإيقاف. */
export async function cacheList(
    list: readonly AyahRef[],
    onProgress?: (have: number, total: number) => void,
    cancelled?: () => boolean,
): Promise<{ have: number; total: number }> {
    const total = list.length;
    if (!hasCache() || !total) return { have: 0, total };
    try {
        const c = await caches.open(CACHE);
        let have = 0;
        const missing: AyahRef[] = [];
        for (const it of list) {
            if (await c.match(ayahUrl(it[0], it[1]))) have++;
            else missing.push(it);
        }
        onProgress?.(have, total);
        let i = 0;
        const worker = async (): Promise<void> => {
            while (i < missing.length) {
                if (cancelled?.()) return;
                const [s, n] = missing[i++];
                try {
                    const r = await fetch(ayahUrl(s, n), { cache: 'no-store' });
                    if (r.ok) { await c.put(ayahUrl(s, n), r); have++; onProgress?.(have, total); }
                } catch { /* نكمّل الباقي */ }
            }
        };
        await Promise.all([worker(), worker(), worker()]);
        return { have, total };
    } catch { return { have: 0, total }; }
}
