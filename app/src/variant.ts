/** Build variant. 'guest' = a copy for someone else: nothing of the owner is compiled in (no timetable, prices, name, logo text), and no owner worker routes are used. */
export const GUEST: boolean = import.meta.env.VITE_VARIANT === 'guest';
/** Forwardable copy: a guest build made to be sent to anyone. No owner name, phone, course or owner-race traffic. */
export const PUBLIC_SHARE: boolean = GUEST && import.meta.env.VITE_PUBLIC === '1';

// هل الجهاز ده عليه بيانات محفوظة أصلاً؟ (أي بيانات، مش شرط بتاعة صاحب البرنامج)
export const HAS_LOCAL_DATA: boolean = (() => {
    try {
        const raw = localStorage.getItem('er4-manager.v1');
        if (!raw) return false;
        const d = JSON.parse(raw) as { students?: unknown };
        return Array.isArray(d.students) && d.students.length > 0;
    } catch { return false; }
})();
// جهاز صاحب البرنامج بالظبط: هو الجهاز اللي اتزرعت فيه بياناته من APK قديم (مفتاح er4.seed.v1).
// التركيب الجديد مبيبقاش فيه المفتاح ده، فإعدادات صاحب البرنامج (جدوله وأسعاره) مبتظهرش لحد تاني
// حتى لو حط بياناته هو.
export const OWNER: boolean = !GUEST && (() => {
    try {
        const raw = localStorage.getItem('er4.seed.v1');
        if (!raw) return false;
        const d = JSON.parse(raw) as { students?: unknown };
        return Array.isArray(d.students) && d.students.length > 0;
    } catch { return false; }
})();
