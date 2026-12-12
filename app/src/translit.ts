// اسم عربي → كتابة لاتينية للاسم الإنجليزي. بيشتغل على الجهاز من غير نت ولا أي خدمة مدفوعة،
// والنتيجة بتتحط في الخانة وبيفضل يقدر يعدّلها بيده (وبعدها مبنلمسهاش).
const NAMES: Record<string, string> = {
    'محمد': 'Mohamed', 'أحمد': 'Ahmed', 'احمد': 'Ahmed', 'محمود': 'Mahmoud', 'مصطفى': 'Mostafa', 'يوسف': 'Youssef',
    'عمر': 'Omar', 'علي': 'Ali', 'حسن': 'Hassan', 'حسين': 'Hussein', 'إبراهيم': 'Ibrahim', 'ابراهيم': 'Ibrahim',
    'خالد': 'Khaled', 'طارق': 'Tarek', 'كريم': 'Karim', 'عمرو': 'Amr', 'عماد': 'Emad', 'رشاد': 'Rashad',
    'مازن': 'Mazen', 'ياسين': 'Yassin', 'آدم': 'Adam', 'ادم': 'Adam', 'إياد': 'Iyad', 'زياد': 'Ziad',
    'مروان': 'Marwan', 'أنس': 'Anas', 'انس': 'Anas', 'أيمن': 'Ayman', 'وليد': 'Walid', 'سامي': 'Samy',
    'هاني': 'Hany', 'شريف': 'Sherif', 'تامر': 'Tamer', 'رامي': 'Ramy', 'باسم': 'Bassem', 'جمال': 'Gamal',
    'صلاح': 'Salah', 'سعيد': 'Saeed', 'علاء': 'Alaa', 'هشام': 'Hesham', 'إسلام': 'Islam', 'اسلام': 'Islam',
    'رمضان': 'Ramadan', 'سيف': 'Seif', 'فؤاد': 'Fouad', 'مجدي': 'Magdy', 'نبيل': 'Nabil', 'عادل': 'Adel',
    'عصام': 'Essam', 'حاتم': 'Hatem', 'بلال': 'Belal', 'جابر': 'Gaber', 'يحيى': 'Yahia', 'زكريا': 'Zakaria',
    'عثمان': 'Osman', 'عبد': 'Abdel', 'الرحمن': 'Rahman', 'الرحمن.': 'Rahman', 'الله': 'Allah', 'العزيز': 'Aziz',
    'الحميد': 'Hamid', 'الدين': 'Eldin', 'الناصر': 'Elnaser', 'الفتاح': 'Fattah', 'الستار': 'Sattar',
    'مريم': 'Mariam', 'ملك': 'Malak', 'رضوى': 'Radwa', 'سلمى': 'Salma', 'نور': 'Nour', 'ليلى': 'Laila',
    'هاجر': 'Hagar', 'فاطمة': 'Fatma', 'فاطمه': 'Fatma', 'رقية': 'Rokaya', 'جنى': 'Jana', 'جني': 'Jana',
    'حبيبة': 'Habiba', 'ميار': 'Mayar', 'ياسمين': 'Yasmine', 'إسراء': 'Israa', 'اسراء': 'Israa',
    'أمنية': 'Omnia', 'امنية': 'Omnia', 'شروق': 'Shorouk', 'دينا': 'Dina', 'مي': 'Mai', 'سارة': 'Sara',
    'ساره': 'Sara', 'نهى': 'Noha', 'هبة': 'Heba', 'هبه': 'Heba', 'رنا': 'Rana', 'منة': 'Menna', 'منه': 'Menna',
    'فرح': 'Farah', 'بسنت': 'Basant', 'جومانا': 'Jomana', 'دعاء': 'Doaa', 'آية': 'Aya', 'اية': 'Aya',
    'إيمان': 'Eman', 'ايمان': 'Eman', 'أميرة': 'Amira', 'اميرة': 'Amira', 'هند': 'Hend', 'سعاد': 'Soaad',
    'عبير': 'Abeer', 'نادية': 'Nadia', 'سامية': 'Samia', 'وفاء': 'Wafaa', 'سناء': 'Sanaa', 'شيماء': 'Shaimaa',
    'رحمة': 'Rahma', 'تسنيم': 'Tasneem', 'جنة': 'Janna', 'جنه': 'Janna', 'لمار': 'Lamar', 'لين': 'Lin',
    'مايا': 'Maya', 'ميلا': 'Mila', 'جود': 'Joud', 'ريم': 'Reem', 'دانة': 'Dana', 'حلا': 'Hala',
    'لجين': 'Lujain', 'رزان': 'Razan', 'غالية': 'Ghalia', 'نجود': 'Najoud', 'مروة': 'Marwa', 'مروه': 'Marwa',
    'أسماء': 'Asmaa', 'اسماء': 'Asmaa', 'بسمة': 'Basma', 'صفاء': 'Safaa', 'نرمين': 'Nermin', 'سوزان': 'Suzan',
    'يارا': 'Yara', 'ريتاج': 'Retaj', 'سلمي': 'Salma', 'تالية': 'Talia', 'مادلين': 'Madleen', 'مينا': 'Mina',
    'هدى': 'Huda', 'هدي': 'Huda', 'حسام': 'Hossam', 'سمير': 'Samir', 'هالة': 'Hala', 'هاله': 'Hala',
    'بدر': 'Badr', 'ماهر': 'Maher', 'شادي': 'Shady', 'نادر': 'Nader', 'وائل': 'Wael', 'رأفت': 'Raafat',
    'طلعت': 'Talaat', 'صابر': 'Saber', 'فتحي': 'Fathy', 'منصور': 'Mansour', 'فارس': 'Fares', 'أنور': 'Anwar',
    'كمال': 'Kamal', 'راضي': 'Rady', 'عاطف': 'Atef', 'عبدالله': 'Abdullah', 'أشرف': 'Ashraf', 'شعبان': 'Shaban',
    'إسماعيل': 'Ismail', 'مصطفي': 'Mostafa', 'وسام': 'Wessam', 'أمجد': 'Amgad', 'مؤمن': 'Momen',
    'سيد': 'Sayed', 'سيد.': 'Sayed', 'عبدالرحمن': 'Abdelrahman', 'عبدالرحيم': 'Abdelrahim', 'عبدالعزيز': 'Abdelaziz',
    'إنجي': 'Engy', 'انجي': 'Engy', 'ميادة': 'Mayada', 'نرمين.': 'Nermin', 'سمية': 'Somaya', 'سومية': 'Somaya',
    'إسراء.': 'Israa', 'سهام': 'Soham', 'سماح': 'Samah', 'بسمة.': 'Basma', 'نسرين': 'Nesreen', 'شهد': 'Shahd',
    'زينة': 'Zeina', 'زينب': 'Zeinab', 'حنان': 'Hanan', 'إلهام': 'Elham', 'أمل': 'Amal', 'أمال': 'Amal',
    'بيتر': 'Peter', 'ماريو': 'Mario', 'مارينا': 'Marina', 'كيرلس': 'Kirollos', 'أبانوب': 'Abanoub',
};
const MAP: [string, string][] = [
    ['لا', 'la'], ['ال', 'el'],
    ['ا', 'a'], ['أ', 'a'], ['إ', 'e'], ['آ', 'a'], ['ٱ', 'a'],
    ['ب', 'b'], ['ت', 't'], ['ث', 'th'], ['ج', 'g'], ['ح', 'h'], ['خ', 'kh'], ['د', 'd'], ['ذ', 'z'],
    ['ر', 'r'], ['ز', 'z'], ['س', 's'], ['ش', 'sh'], ['ص', 's'], ['ض', 'd'], ['ط', 't'], ['ظ', 'z'],
    ['ع', 'a'], ['غ', 'gh'], ['ف', 'f'], ['ق', 'k'], ['ك', 'k'], ['ل', 'l'], ['م', 'm'], ['ن', 'n'],
    ['ه', 'h'], ['و', 'o'], ['ي', 'i'], ['ى', 'a'], ['ة', 'a'], ['ء', ''], ['ئ', ''], ['ؤ', ''],
    ['َ', 'a'], ['ُ', 'o'], ['ِ', 'i'], ['ّ', ''], ['ْ', ''], ['ً', 'an'], ['ٌ', 'on'], ['ٍ', 'en'],
];
const VOWELS = /[aeiou]/i;

/** اسم عربي → لاتيني. الكلمات المعروفة من القايمة، وأي اسم تاني بالحروف + حروف متحركة بسيطة. */
export function arToEn(input: string): string {
    const src = (input || '').trim();
    if (!src) return '';
    return src.split(/\s+/).map((word) => {
        const known = NAMES[word] ?? NAMES[word.replace(/[.،,]/g, '')];
        if (known) return known;
        let out = '';
        for (let i = 0; i < word.length; i++) {
            const two = word.slice(i, i + 2);
            const pair = MAP.find(([k]) => k === two);
            if (pair) { out += pair[1]; i++; continue; }
            const one = MAP.find(([k]) => k === word[i]);
            if (one) { out += one[1]; continue; }
            if (/[A-Za-z0-9]/.test(word[i])) out += word[i];
        }
        if (!out) return '';
        // اسم من غير حروف متحركة (زي «ملك» → mlk) بنحط حرف متحرك بعد كل ساكن عشان يتقرا.
        // مفيش حروف متحركة (العربي مش بيكتبها): بنحط «a» جوه كل تقل حروف ساكنة عشان الاسم يتقرا.
        if (!VOWELS.test(out)) {
            let res = '';
            for (let i = 0; i < out.length; i++) {
                res += out[i];
                if (VOWELS.test(out[i]) || !/[a-z]/i.test(out[i])) continue;
                let j = i + 1;
                while (j < out.length && !VOWELS.test(out[j]) && /[a-z]/i.test(out[j])) j++;
                if (j - i >= 2) res += 'a';
            }
            out = res;
        }
        return out.charAt(0).toUpperCase() + out.slice(1).toLowerCase();
    }).filter(Boolean).join(' ');
}
