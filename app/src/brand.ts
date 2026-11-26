// رقم البراند (رقم عماد) بيتخزن على الموبايل أول ما تتفتح نسخة الـAPK الكاملة. نسخ التحديث الأونلاين (VITE_OTA=1)
// مبتشيلهوش من الملفات المرفوعة، وبتقراه من الموبايل.
const KEY = 'er4.brand.phone';
const FULL = '01005192530';
function load(): string {
    if (import.meta.env.VITE_OTA !== '1') {
        try { localStorage.setItem(KEY, FULL); } catch { /* non-fatal */ }
        return FULL;
    }
    try { return localStorage.getItem(KEY) || ''; } catch { return ''; }
}
export const BRAND_PHONE: string = load();
