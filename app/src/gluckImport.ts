// استيراد نسخة Glück: بيقرا ملف النسخة (JSON) ويطلّع منه الطلبة والمجموعات ومواعيد الحصص، ويرجع بيانات ER4.
// مش بيعمل أي حاجة لوحده — بيرجّع النتيجة والواجهة بتأكد قبل الإضافة.

export type GluckStudent = { name: string; phone?: string; parentPhone?: string; group?: string; female?: boolean; payMode?: 'lesson' | 'month' };
export type GluckGroup = { name: string; day?: string; time?: string; fee?: number; online?: boolean; slots?: { dow: number; time: string }[]; lessonFee?: number; monthlyFee?: number };
export type GluckSession = { date: string; name?: string; start?: number; end?: number };
export type GluckPayment = { student?: string; group?: string; month?: string; amount?: number; paid?: boolean };

export type GluckImport = {
    students: GluckStudent[];
    groups: GluckGroup[];
    sessions: GluckSession[];
    payments: GluckPayment[];
    /** عدد الحصص والدفعات اللي في الملف (بتتعدّ للعرض بس، مش بتتضاف). */
    skipped: { lessons: number; payments: number };
    /** true لو الملف اتقرا بصيغة Glück المعروفة، false لو حاولنا نفهمه بالتخمين. */
    recognized: boolean;
    notes: string[];
};

const DAY_DE: Record<string, string> = {
    montag: 'الاثنين', dienstag: 'الثلاثاء', mittwoch: 'الأربعاء', donnerstag: 'الخميس', freitag: 'الجمعة', samstag: 'السبت', sonntag: 'الأحد',
    mo: 'الاثنين', di: 'الثلاثاء', mi: 'الأربعاء', do: 'الخميس', fr: 'الجمعة', sa: 'السبت', so: 'الأحد',
};
const DAY_AR = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
/** أكواد أيام Glück (Mo, Di, …) → رقم اليوم زي getDay في جافاسكريبت (الأحد = 0). */
const DOW: Record<string, number> = { so: 0, mo: 1, di: 2, mi: 3, do: 4, fr: 5, sa: 6, sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const num = (v: unknown): number | undefined => {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string') {
        const n = Number(v.replace(/[^\d.,-]/g, '').replace(',', '.'));
        if (Number.isFinite(n)) return n;
    }
    return undefined;
};
const hm = (v: unknown): string | undefined => {
    if (typeof v === 'number' && v >= 0 && v < 24 * 60) return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(Math.round(v % 60)).padStart(2, '0')}`;
    const m = str(v).trim().match(/^(\d{1,2})[:.](\d{2})/);
    return m ? `${m[1].padStart(2, '0')}:${m[2]}` : undefined;
};

/** بيشوف أي مفتاح جوه الكائن فيه الاسم/الرقم/التاريخ مهما كانت التسمية. */
const pick = (o: Record<string, unknown>, keys: string[]): unknown => {
    for (const k of Object.keys(o)) {
        const lk = k.toLowerCase();
        if (keys.some((x) => lk === x || lk.includes(x))) return o[k];
    }
    return undefined;
};

const asObjects = (v: unknown): Record<string, unknown>[] =>
    Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)) : [];

/** بيدور في الشجرة كلها على مصفوفات كائنات، ويرجعها كلها. */
function allArrays(node: unknown, out: Record<string, unknown>[][] = [], depth = 0): Record<string, unknown>[][] {
    if (depth > 6 || node == null) return out;
    if (Array.isArray(node)) {
        const objs = asObjects(node);
        if (objs.length) out.push(objs);
        for (const item of node) allArrays(item, out, depth + 1);
        return out;
    }
    if (typeof node === 'object') {
        for (const v of Object.values(node as Record<string, unknown>)) allArrays(v, out, depth + 1);
    }
    return out;
}

const dayName = (v: unknown): string | undefined => {
    const s = str(v).trim().toLowerCase();
    if (!s) return undefined;
    if (DAY_AR.includes(str(v).trim())) return str(v).trim();
    for (const [k, ar] of Object.entries(DAY_DE)) if (s === k || s.startsWith(k)) return ar;
    const n = Number(s);
    if (Number.isInteger(n) && n >= 0 && n <= 6) return DAY_AR[(n + 1) % 7];
    return undefined;
};

const timeStr = (v: unknown): string | undefined => {
    if (typeof v === 'number' && v >= 0 && v < 24 * 60) return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(Math.round(v % 60)).padStart(2, '0')}`;
    const m = str(v).trim().match(/(\d{1,2})[:.](\d{2})/);
    if (m) return `${m[1].padStart(2, '0')}:${m[2]}`;
    return undefined;
};

const dateStr = (v: unknown): string | undefined => {
    const s = str(v).trim();
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
    const de = s.match(/^(\d{1,2})[.\/](\d{1,2})[.\/](\d{2,4})/);
    if (de) {
        const y = de[3].length === 2 ? `20${de[3]}` : de[3];
        return `${y}-${de[2].padStart(2, '0')}-${de[1].padStart(2, '0')}`;
    }
    return undefined;
};

/** بيدور على أول كائن JSON جوه نص (الملف ممكن يكون JSON أو نص فيه JSON). */
export function extractJson(text: string): unknown {
    const t = text.trim();
    try {
        return JSON.parse(t);
    } catch {
        /* try to find a JSON object inside */
    }
    const start = t.indexOf('{');
    const end = t.lastIndexOf('}');
    if (start >= 0 && end > start) {
        try {
            return JSON.parse(t.slice(start, end + 1));
        } catch {
            return null;
        }
    }
    return null;
}

/** نسخة Glück الحقيقية: {app, version, data:{students, groups, lessons, payments, …}}. */
export function isGluckBackup(root: unknown): boolean {
    const r = root as { data?: { students?: unknown; groups?: unknown } } | null;
    return !!r && typeof r === 'object' && !!r.data && typeof r.data === 'object'
        && (Array.isArray(r.data.students) || Array.isArray(r.data.groups));
}

/** مواعيد المجموعة: schedules [{day,time}] أو scheduleDays + scheduleDayTimes. */
function groupSlots(g: Record<string, unknown>): { dow: number; time: string }[] {
    const slots: { dow: number; time: string }[] = [];
    const add = (day: unknown, time: unknown) => {
        const code = str(day).trim().toLowerCase().slice(0, 3);
        const dow = DOW[code] ?? DOW[code.slice(0, 2)];
        const t = hm(time);
        if (dow === undefined || !t) return;
        if (!slots.some((x) => x.dow === dow && x.time === t)) slots.push({ dow, time: t });
    };
    const sched = asObjects(g.schedules);
    if (sched.length) {
        for (const s of sched) add(s.day, s.time);
        return slots;
    }
    const dayTimes = (g.scheduleDayTimes ?? {}) as Record<string, unknown>;
    const days = Array.isArray(g.scheduleDays) ? g.scheduleDays : Object.keys(dayTimes);
    for (const d of days) add(d, dayTimes[str(d)] ?? g.scheduleTime);
    return slots;
}

function mapBackup(root: unknown): GluckImport {
    const r = root as { data: Record<string, unknown>; metadata?: Record<string, unknown> };
    const data = r.data;
    const groups: GluckGroup[] = [];
    const byId = new Map<string, string>();
    for (const g of asObjects(data.groups)) {
        const name = str(g.name).trim();
        if (!name) continue;
        const id = str(g.id).trim();
        if (id) byId.set(id, name);
        const slots = groupSlots(g);
        groups.push({
            name,
            slots,
            lessonFee: num(g.pricePerSession) ?? num(g.price) ?? undefined,
            monthlyFee: num(g.monthlyPackagePrice) ?? undefined,
            online: str(g.type).toLowerCase() === 'online' || !!(str(g.zoomLink).trim() || str(g.meetLink).trim()) || undefined,
        });
    }
    const students: GluckStudent[] = [];
    const seen = new Set<string>();
    for (const s of asObjects(data.students)) {
        const name = str(s.name).trim();
        if (!name) continue;
        const key = name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        const plan = str(s.paymentPlan).toLowerCase();
        students.push({
            name,
            phone: str(s.studentPhone).trim() || undefined,
            parentPhone: str(s.parentPhone).trim() || undefined,
            group: byId.get(str(s.groupId).trim()),
            female: str(s.gender).toLowerCase() === 'female' ? true : undefined,
            payMode: plan === 'per_lesson' ? 'lesson' : plan === 'monthly' || plan === 'per_month' ? 'month' : undefined,
        });
    }
    const notes: string[] = [];
    if (!students.length && !groups.length) notes.push('no-recognisable-data');
    return {
        students,
        groups,
        sessions: [],
        payments: [],
        skipped: { lessons: asObjects(data.lessons).length, payments: asObjects(data.payments).length },
        recognized: true,
        notes,
    };
}

/** لو الملف مش بصيغة Glück المعروفة: بندور على أي مصفوفة كائنات فيها اسم/تليفون/يوم/تاريخ. */
function mapLoose(root: unknown): GluckImport {
    const notes: string[] = [];
    const students: GluckStudent[] = [];
    const groups: GluckGroup[] = [];
    const sessions: GluckSession[] = [];
    const payments: GluckPayment[] = [];
    const seenS = new Set<string>();
    const seenG = new Set<string>();

    for (const arr of allArrays(root)) {
        for (const o of arr) {
            const name = str(pick(o, ['name', 'studentname', 'fullname', 'schueler', 'schüler', 'vorname'])).trim();
            const phone = str(pick(o, ['phone', 'telefon', 'handy', 'mobil', 'whatsapp'])).trim();
            const parentPhone = str(pick(o, ['parentphone', 'elternteil', 'eltern', 'guardian', 'mutternummer', 'vaternummer'])).trim();
            const date = dateStr(pick(o, ['date', 'datum', 'tag_datum']));
            const start = timeStr(pick(o, ['start', 'von', 'beginn', 'uhrzeit', 'time', 'zeit']));
            const end = timeStr(pick(o, ['end', 'bis', 'ende']));
            const amount = num(pick(o, ['amount', 'betrag', 'preis', 'price', 'fee', 'honorar', 'summe', 'kosten']));
            const month = str(pick(o, ['month', 'monat'])).trim();
            const paidRaw = pick(o, ['paid', 'bezahlt', 'istbezahlt']);
            const day = dayName(pick(o, ['day', 'tag', 'wochentag', 'weekday']));

            if (date && start) {
                sessions.push({ date, name: name || undefined, start: Number(start.slice(0, 2)) * 60 + Number(start.slice(3)), end: end ? Number(end.slice(0, 2)) * 60 + Number(end.slice(3)) : undefined });
                continue;
            }
            if (amount !== undefined && (month || paidRaw !== undefined)) {
                payments.push({ student: name || undefined, month: month || undefined, amount, paid: paidRaw === undefined ? undefined : Boolean(paidRaw) });
                continue;
            }
            if (name && (day || start) && !phone) {
                const key = `${name}|${day ?? ''}|${start ?? ''}`;
                if (!seenG.has(key)) {
                    seenG.add(key);
                    groups.push({ name, day, time: start, fee: amount, online: Boolean(pick(o, ['online', 'zoom'])) });
                }
                continue;
            }
            if (name && (phone || parentPhone || name.length > 1)) {
                const key = `${name}|${phone}`;
                if (!seenS.has(key)) {
                    seenS.add(key);
                    students.push({ name, phone: phone || undefined, parentPhone: parentPhone || undefined, group: str(pick(o, ['group', 'gruppe', 'klasse'])).trim() || undefined });
                }
            }
        }
    }
    if (!students.length && !groups.length) notes.push('no-recognisable-data');
    return { students, groups, sessions, payments, skipped: { lessons: 0, payments: payments.length }, recognized: false, notes };
}

export function mapGluck(root: unknown): GluckImport {
    return isGluckBackup(root) ? mapBackup(root) : mapLoose(root);
}
