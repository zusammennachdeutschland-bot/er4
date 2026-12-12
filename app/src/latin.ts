// عرض أسماء الطلبة بحروف إنجليزي لما الواجهة تبقى ألماني/إنجليزي (زي الأول، من غير زرار في الإعدادات).
// الاسم المخزّن ما بيتغيرش أبدًا — التحويل للعرض بس، وبيتولد تلقائي من الاسم العربي اللي المستخدم كتبه.
// ولو المستخدم كتب الاسم الإنجليزي بنفسه (حقل en في بيانات الطالب) بنستخدمه زي ما هو.
import { getLang } from './i18n';

export const latinNamesOn = (): boolean => getLang() !== 'ar';

// كلمات تركيبية مش أسماء ناس: لافتات المجموعات وحروفها.
const STRUCT: Record<string, string> = {
    'طالب': 'Student', 'طالبة': 'Student', 'طالبه': 'Student', 'مجموعة': 'Group', 'مجموعه': 'Group',
    'أ': 'A', 'ب': 'B', 'ج': 'C', 'د': 'D', 'هـ': 'E',
};
const CH: Record<string, string> = {
    'ا': 'a', 'أ': 'a', 'إ': 'e', 'آ': 'a', 'ء': '', 'ؤ': 'o', 'ئ': 'e', 'ب': 'b', 'ت': 't', 'ث': 'th', 'ج': 'g', 'ح': 'h', 'خ': 'kh', 'د': 'd', 'ذ': 'z', 'ر': 'r', 'ز': 'z',
    'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'z', 'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'k', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h', 'ة': 'a', 'و': 'o',
    'ي': 'y', 'ى': 'a', 'ـ': '', 'ٱ': 'a',
};
const DIG: Record<string, string> = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' };
const AR = /[\u0600-\u06FF]/;
const VOW = /[aeiou]/;

/** كلمة واحدة: حروف لاتينية، وبعدها تنظيم بسيط يخلي الاسم يتقري (مفيش قاموس أسماء جوه البرنامج). */
function word(w: string): string {
    const bare = w.replace(/[\u064B-\u065F\u0670\u0640]/g, '');
    if (STRUCT[bare]) return STRUCT[bare];
    let out = [...bare].map((c) => CH[c] ?? DIG[c] ?? c).join('');
    out = out.replace(/aa+/g, 'a').replace(/ee+/g, 'e').replace(/ii+/g, 'i').replace(/oo+/g, 'o').replace(/uu+/g, 'u');
    if (!VOW.test(out)) {
        // اسم كله سواكن: حرف e بعد الأول يخليه يتقري (كنزي → Kenzy).
        if (out.length > 2) out = out[0] + 'e' + out.slice(1);
    } else {
        // تلات سواكن ورا بعض: e بين التانية والتالتة (يحيى → Yehya).
        out = out.replace(/([^aeiou])([^aeiou])([^aeiou])/g, '$1$2e$3');
    }
    return out ? out[0].toUpperCase() + out.slice(1) : out;
}

/** اسم بحروف إنجليزي للعرض فقط. لو الاسم أصلاً لاتيني بيرجع زي ما هو. */
export function dn(name: string): string {
    // الأرقام في الأسماء بتتحوّل لاتيني دايمًا (حتى لو الأسماء عربي) — نفس أرقام العدادات.
    const lat = (x: string) => x.replace(/[٠-٩]/g, (d) => DIG[d] ?? d);
    if (!name) return name;
    if (!AR.test(name) || !latinNamesOn()) return lat(name);
    return name.split(/\s+/).map((w) => (AR.test(w) ? word(w) : lat(w))).join(' ');
}

/** الاسم بالإنجليزي للطالب: اللي كتبه بإيده لو موجود، وإلا التحويل التلقائي من العربي. */
export const dnS = (s: { name: string; en?: string }): string => (s.en && s.en.trim() && latinNamesOn() ? s.en.trim() : dn(s.name));
