// اسم وصاحب البرنامج اللي بيظهر في الهيدر وفي تقارير الواتساب.
// نسخة عماد (الكاملة): الاسم والرقم ثابتين. نسخة الضيف (VITE_VARIANT=guest): الاسم والرقم بياخدوا من
// بروفايل أول تشغيل على الموبايل، ومفيش أي بيانات من نسخة عماد جواها.
const PHONE_KEY = 'er4.brand.phone';
const NAME_KEY = 'er4.brand.name';
const SUBJECT_KEY = 'er4.brand.subject';

export type BrandProfile = { name: string; phone: string; subject: string };

function read(key: string): string {
    try { return localStorage.getItem(key) ?? ''; } catch { return ''; }
}

function load(): BrandProfile {
    // النسخة الواحدة: الاسم والرقم بياخدوا من بروفايل الجهاز نفسه (أول تشغيل أو من الإعدادات).
    // مفيش اسم ولا رقم صاحب البرنامج متشحن جوه الملفات، فكل واحد بيشوف اسمه هو.
    return { name: read(NAME_KEY), phone: read(PHONE_KEY), subject: read(SUBJECT_KEY) };
}

let current: BrandProfile = load();

export const brandProfile = (): BrandProfile => current;
export const brandName = (): string => current.name;
export const brandPhone = (): string => current.phone;
export const brandSubject = (): string => current.subject;

export function setBrandProfile(name: string, phone: string, subject?: string): void {
    current = { name: name.trim(), phone: phone.trim(), subject: (subject ?? current.subject).trim() };
    try {
        localStorage.setItem(NAME_KEY, current.name);
        localStorage.setItem(PHONE_KEY, current.phone);
        localStorage.setItem(SUBJECT_KEY, current.subject);
    } catch { /* non-fatal */ }
}

export function setBrandSubject(subject: string): void {
    current = { ...current, subject: subject.trim() };
    try { localStorage.setItem(SUBJECT_KEY, current.subject); } catch { /* non-fatal */ }
}
