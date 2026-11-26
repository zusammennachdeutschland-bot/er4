import { BRAND_PHONE } from './brand';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Callout, Caption, Closing, CopyButton, FileButton, FileCard, Group, Header, Ic, Link, NavLink, Route, Routes, useLocalState } from './kit';
import { useLocation, useNavigate } from 'react-router-dom';
import { T, Tf, digits, getLang, setLang, LANGS } from './i18n';
import type { Lang } from './i18n';
import { GamesPage } from './games/GamesPage';
import { BUILD_ID, OTA_BASE, checkForUpdate, lastCheck, markReady, resetToBuiltIn, describeOta, applyStaged } from './updater';
import type { OtaStatus, OtaInfo } from './updater';
import logo from './logo.png';
import bundledScheduleJson from './assets/schedule.json';
import { isNative, syncLocalReminders, cancelLocalReminders, syncSessionChecks, cancelSessionChecks, syncPaymentChases, sessionKey } from './native';
import type { ReminderMap, SessionStateMap } from './native';

type Student = { id: string; name: string; phone: string; parentPhone?: string; groupId: string; female?: boolean };
type GroupT = { id: string; name: string; day: string; time: string; fee: number; online?: boolean; lessonFee?: number; lessonFeeFrom?: string; priceHistory?: { from: string; price: number; scope?: 'each' | 'group' }[]; feeScope?: 'each' | 'group'; slots?: { dow: number; time: string }[]; remMin?: number };
type Session = { id: string; groupId: string; date: string; records: Record<string, boolean>; mode?: 'online' | 'offline' };
type Homework = { id: string; groupId: string; title: string; due: string; done: Record<string, boolean> };
type Grade = { id: string; studentId: string; exam: string; score: number; outOf: number };
type Payment = { id: string; studentId: string; month: string; amount: number; paid: boolean; paidDue?: number; reconDone?: boolean; reconPrevPaid?: boolean };
type GroupPayment = { id: string; groupId: string; month: string; paid: boolean; amount?: number };
type Data = { students: Student[]; groups: GroupT[]; sessions: Session[]; homework: Homework[]; grades: Grade[]; payments: Payment[]; groupPayments?: GroupPayment[] };

// بيانات إيماد الحقيقية: الأسماء والأيام والمعاد من تسجيل صوتي ٢١ نوفمبر ٢٠٢٦ (انظر جدول الدروس الخصوصية).
// غير مسجل عندنا: الشهرية (fee=0), أرقام الموبايلات, وطالب/طالبة لكل اسم — بيتسأل عنها جوه البرنامج عند الحاجة.
// الحضور والواجبات والدرجات والمدفوعات بتبدأ فاضية — مفيش سجلات حقيقية متسجلة ليها لسه.
const REAL_FULL: Data = {
    groups: [
        { id: 'g1', name: 'مجموعة أ', day: 'الحد', time: '٥ مساءً', fee: 0 },
        { id: 'g2', name: 'مجموعة د', day: 'الحد', time: '٨ مساءً', fee: 0 },
        { id: 'g3', name: 'طالب ٦', day: 'الاتنين', time: '٣ عصرًا', fee: 0 },
        { id: 'g4', name: 'مجموعة هـ', day: 'الاتنين والأربع', time: '٦ مساءً · أونلاين', fee: 0 },
        { id: 'g5', name: 'طالب ١٠', day: 'التلات', time: '٣:٣٠ عصرًا', fee: 0 },
        { id: 'g6', name: 'طالب ٧', day: 'التلات', time: '٥ عصرًا', fee: 0 },
        { id: 'g7', name: 'طالب ٨', day: 'الأربع', time: '٣ عصرًا', fee: 0 },
        { id: 'g8', name: 'مجموعة ب', day: 'الأربع', time: '٧ مساءً', fee: 0 },
        { id: 'g9', name: 'مجموعة ج', day: 'الخميس', time: '٣ عصرًا', fee: 0 },
        { id: 'g10', name: 'طالب ٩', day: 'الجمعة', time: '١٢:٣٠ ظهرًا', fee: 0 },
    ],
    students: [
        { id: 's1', name: 'طالبة ١', phone: '', parentPhone: '', groupId: 'g1' },
        { id: 's2', name: 'طالب ١', phone: '', parentPhone: '', groupId: 'g1' },
        { id: 's3', name: 'طالبة ١', phone: '', groupId: 'g2' },
        { id: 's4', name: 'طالبة ٢', phone: '', groupId: 'g2' },
        { id: 's5', name: 'طالب ٦', phone: '', parentPhone: '', groupId: 'g3' },
        { id: 's6', name: 'طالبة ٥', phone: '', parentPhone: '', groupId: 'g4' },
        { id: 's7', name: 'طالبة ٤', phone: '', parentPhone: '', groupId: 'g4' },
        { id: 's8', name: 'طالب ١٠', phone: '', groupId: 'g5' },
        { id: 's9', name: 'طالب ٧', phone: '', parentPhone: '', groupId: 'g6' },
        { id: 's10', name: 'طالب ٨', phone: '', groupId: 'g7' },
        { id: 's11', name: 'طالب ٢', phone: '', groupId: 'g8' },
        { id: 's12', name: 'طالب ٣', phone: '', groupId: 'g8' },
        { id: 's13', name: 'طالب ٤', phone: '', parentPhone: '', groupId: 'g9' },
        { id: 's14', name: 'طالبة ٣', phone: '', groupId: 'g9' },
        { id: 's15', name: 'طالب ٩', phone: '', parentPhone: '', groupId: 'g10' },
    ],
    sessions: [],
    homework: [],
    grades: [],
    payments: [],
};

// البيانات الأساسية (أسماء وأرقام الطلبة) موجودة جوه الـAPK بس. نسخ التحديث الأونلاين (VITE_OTA=1) مبتشيلهاش خالص
// عشان مفيش أرقام أو أسماء طلبة تترفع على أي استضافة؛ بتقراها من الموبايل نفسه (اتخزنت أول مرة اتفتح فيها APK).
const OTA_BUILD = import.meta.env.VITE_OTA === '1';
const SEED_KEY = 'er4.seed.v1';
const EMPTY_DATA: Data = { groups: [], students: [], sessions: [], homework: [], grades: [], payments: [] };
function loadSeed(): Data {
    if (!OTA_BUILD) {
        try { if (!localStorage.getItem(SEED_KEY)) localStorage.setItem(SEED_KEY, JSON.stringify(REAL_FULL)); } catch { /* storage full — non-fatal */ }
        return REAL_FULL;
    }
    try { const v = JSON.parse(localStorage.getItem(SEED_KEY) || 'null') as Data | null; if (v && Array.isArray(v.students) && Array.isArray(v.groups)) return v; } catch { /* fall through */ }
    return EMPTY_DATA;
}
const REAL: Data = loadSeed();

const MONTHS_L: Record<Lang, string[]> = {
    ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
};
const MONTHS = () => MONTHS_L[getLang()];

const uid = () => Math.random().toString(36).slice(2, 10);
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const monthStr = () => todayStr().slice(0, 7);
const monthName = (m: string) => { const [y, mm] = m.split('-'); return `${MONTHS()[Number(mm) - 1] ?? m} ${digits(y)}`; };
const dayName = (d: string) => { const [y, m, dd] = d.split('-'); return `${digits(Number(dd))} ${MONTHS()[Number(m) - 1] ?? ''} ${digits(y)}`; };
const pounds = (n: number) => (getLang() === 'ar' ? Tf('{v0} جنيه', { v0: digits(n) }) : `${n} EGP`);
// تاريخ السعر: كل سعر ليه تاريخ بداية. الحصة بتتحسب بالسعر اللي كان ساري يوم الحصة، وتغيير السعر مبيغيرش الحصص اللي قبله. الحصص قبل أول تاريخ مش بتتحسب بالحصة.
type PriceEntry = { from: string; price: number; scope?: 'each' | 'group' };
const priceEntries = (g: GroupT): PriceEntry[] => (g.priceHistory ?? ((g.lessonFee ?? 0) > 0 ? [{ from: g.lessonFeeFrom ? `${g.lessonFeeFrom}-01` : '0000-00-00', price: g.lessonFee as number, scope: g.feeScope }] : [])).slice().sort((a, b) => a.from.localeCompare(b.from));
const priceAt = (g: GroupT, date: string): number | null => { let r: number | null = null; priceEntries(g).forEach((e) => { if (e.from <= date && e.price > 0) r = e.price; }); return r; };
const withPrice = (g: GroupT, price: number, scope: 'each' | 'group' | undefined, from: string): GroupT => ({ ...g, lessonFee: price, feeScope: scope, priceHistory: [...priceEntries(g).filter((e) => e.from !== from), { from, price, scope }] });
// الأسعار اللي قالها بتاعت 25 نوفمبر: بتتطبق بضغطة زر واحدة وبعد تأكيد، وعلى المجموعات اللي لسه ملهاش سعر حصة بس (مفيش كتابة فوق أي سعر اتحط).
const PRICE_PLAN_BUNDLED: { name: string; price: number; scope?: 'each' | 'group' }[] = [];

// الخطة الحقيقية بتيجي من السيرفر بعد فتح التطبيق (auth) وبتتخزن محلي — النسخة المنشورة مفيهاش أسامي.
let PRICE_PLAN_LIVE: { name: string; price: number; scope?: 'each' | 'group' }[] = PRICE_PLAN_BUNDLED;
type MigrCfg = { targets: string[]; rename: Record<string, string>; removed: { name: string; group: string } };
let MIGR_LIVE: MigrCfg = { targets: ['مجموعة أ', 'مجموعة ب', 'مجموعة ج'], rename: { 'مجموعة ب': 'طالب ٢' }, removed: { name: 'طالب ٣', group: 'مجموعة ب' } };
try {
    const cached = JSON.parse(localStorage.getItem('er4.plan.remote') ?? 'null');
    if (cached && Array.isArray(cached.plan)) {
        PRICE_PLAN_LIVE = cached.plan;
        CARD_ALIAS_LIVE = cached.alias ?? CARD_ALIAS_BUNDLED;
        if (cached.migr) MIGR_LIVE = cached.migr;
    }
} catch { /* بدون كاش */ }
const feeLine = (g: GroupT, count: number): React.ReactNode => {
    const scope = g.feeScope === 'group' ? T('للمجموعة كلها') : g.feeScope === 'each' ? T('لكل طالب') : null;
    if ((g.lessonFee ?? 0) > 0) return <> · <bdi>{pounds(g.lessonFee as number)}</bdi>{T(' للحصة')}{count >= 2 ? (scope ? <> · {scope}</> : <>{T('· (حدد: لكل طالب ولا للمجموعة)')}</>) : null}</>;
    if (g.fee > 0) return <>{T('· مبلغ قديم متسجل')}<bdi>{pounds(g.fee)}</bdi>{T('(محفوظ، مش بيتحسب — السعر دلوقتي بالحصة)')}</>;
    return null;
};
const normAr = (v: string) => v.replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
const pct = (a: number, b: number) => (b === 0 ? '—' : `${Math.round((a / b) * 100)}٪`);

function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return <label className="em-field"><span className="em-field-label">{label}</span>{children}</label>;
}

function Seg({ options, value, onChange, disabled }: { options: { value: string; label: React.ReactNode }[]; value: string; onChange: (v: string) => void; disabled?: boolean }) {
    return <div className="em-seg" role="group">
        {options.map((o) => <button key={o.value} type="button" disabled={disabled}
            className={'em-seg-btn' + (o.value === value ? ' is-on' : '')}
            onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>;
}

// واتساب: بيفتح محادثة الرقم المسجّل ومعاه الرسالة جاهزة لو متبعوتة — إيماد بيراجع ويبعت
// بنفسه، البرنامج مبيبعتش لحد لوحده. لو فيه أكتر من رقم مسجّل (طالب + ولي أمر، أو رقمين
// في نفس الخانة) بيظهر اختيار بالأرقام، مفيش توجيه صامت لأول رقم.
type WaTarget = { num: string; who: string };
function splitNums(raw?: string): string[] {
    if (!raw) return [];
    return raw.split('/').map((p) => p.replace(/[^0-9]/g, '')).filter((n) => n.length > 0);
}
function waTargets(s: Student): WaTarget[] {
    const out: WaTarget[] = [];
    for (const n of splitNums(s.phone)) out.push({ num: n, who: T('الطالب') });
    for (const n of splitNums(s.parentPhone)) out.push({ num: n, who: T('ولي الأمر') });
    return out;
}
function waLink(num: string, text?: string): string {
    return `https://wa.me/${num}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
function WaPicker({ targets, text, label }: { targets: WaTarget[]; text?: string; label: React.ReactNode }) {
    const [open, setOpen] = useState(false);
    if (targets.length === 0) return null;
    if (targets.length === 1) return <a className="em-ghost em-wa" href={waLink(targets[0].num, text)} target="_blank" rel="noopener noreferrer">{label}</a>;
    return <span className="em-wa-wrap">
        <button type="button" className="em-ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{label}</button>
        {open ? <span className="em-wa-list" role="menu">
            {targets.map((t) => <a key={t.num} className="em-ghost em-wa" role="menuitem" href={waLink(t.num, text)} target="_blank" rel="noopener noreferrer">{t.who} <bdi dir="ltr">{t.num}</bdi></a>)}
        </span> : null}
    </span>;
}

function Item({ title, sub, children }: { title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
    return <div className="em-item">
        <div className="em-item-main"><strong>{title}</strong>{sub ? <span className="em-item-sub">{sub}</span> : null}</div>
        {children}
    </div>;
}

function Stat({ num, label }: { num: React.ReactNode; label: React.ReactNode }) {
    return <div className="em-stat"><span className="em-stat-num">{num}</span><span className="em-stat-label">{label}</span></div>;
}

const groupOf = (data: Data, id: string) => data.groups.find((g) => g.id === id);
const studentOf = (data: Data, id: string) => data.students.find((s) => s.id === id);

// الحصة اللي اتسجلت «بدأت» من كارت الرئيسية هي اللي بتتحسب (الحصة كلها، من غير حضور لكل طالب). الحالة في er4.sessionstate.v1.
let HELD_STATE: SessionStateMap = {};
// اسم كارت الحصة في الجدول مش دايمًا نفس اسم المجموعة. المطابقة: الاسم نفسه، بعدين نفس الأسماء بترتيب تاني، بعدين اسم طالب واحد في مجموعة واحدة، بعدين الأسماء البديلة من السيرفر.
// الأسماء البديلة الحقيقية بتيجي من السيرفر بعد فتح التطبيق، مش من الكود.
const CARD_ALIAS_BUNDLED: Record<string, string> = { 'بطاقة د': 'مجموعة د' };
let CARD_ALIAS_LIVE: Record<string, string> = CARD_ALIAS_BUNDLED;
const nameTokens = (v: string) => normAr(v).split(' ').map((t) => (t.length > 2 && t.startsWith('و') ? t.slice(1) : t)).filter(Boolean).sort().join(' ');
function groupForCard(name: string, groups: GroupT[], students: Student[]): GroupT | undefined {
    const n = normAr(name);
    const exact = groups.find((g) => normAr(g.name) === n);
    if (exact) return exact;
    const tk = nameTokens(name);
    const byTok = groups.filter((g) => nameTokens(g.name) === tk);
    if (byTok.length === 1) return byTok[0];
    const alias = CARD_ALIAS_LIVE[name.trim()];
    if (alias) { const a = groups.find((g) => normAr(g.name) === normAr(alias)); if (a) return a; }
    const gids = [...new Set(students.filter((st) => normAr(st.name) === n).map((st) => st.groupId))];
    return gids.length === 1 ? groups.find((g) => g.id === gids[0]) : undefined;
}
let HELD_CTX: { groups: GroupT[]; students: Student[] } = { groups: [], students: [] };
// حصص اتسجلت «اتدفعت» من كارت الحصة مش بتفضل مطلوبة في المدفوعات.
function heldUnpaidDates(g: GroupT, month?: string): string[] {
    return Object.entries(HELD_STATE).filter(([, v]) => v?.st === 'done' && v?.paid !== true).map(([k]) => k.split('|')).filter(([d, n]) => groupForCard(n ?? '', HELD_CTX.groups, HELD_CTX.students)?.id === g.id && (!month || d.startsWith(month))).map(([d]) => d).sort();
}
function heldDates(g: GroupT, month?: string): string[] {
    return Object.entries(HELD_STATE).filter(([, v]) => v?.st === 'done').map(([k]) => k.split('|')).filter(([d, n]) => groupForCard(n ?? '', HELD_CTX.groups, HELD_CTX.students)?.id === g.id && (!month || d.startsWith(month))).map(([d]) => d).sort();
}

// قفل الحصص: بعد نهاية كل حصة إيماد بيسجّل بدأت ولا اتلغت، ولو بدأت بيسجّل التحصيل.
// الحالة بتتحفظ على الموبايل (er4.sessionstate.v1) وإشعار نهاية الحصة بيفتكره بيها.
// ألعاب اتعملت مع بعض قبل كده على Files (لينكات ثابتة، أي حد معاه اللينك يفتحها).
const LEGACY_GAMES: { title: string; url: string }[] = [
    { title: 'ماتش ضربات الجزاء (تصريف الأفعال)', url: 'https://files.instinct.com/z7s641j19u50' },
    { title: 'ماتش كلمات Lektion 7', url: 'https://files.instinct.com/c7qzmdt6tq60' },
    { title: 'سباق الصاروخ (الأفعال)', url: 'https://files.instinct.com/debwopd65wkn-konjugations-rakete-verben-a1' },
    { title: 'الضفدع (الأرقام والترتيبية)', url: 'https://files.instinct.com/nq1slorw1nac-zahlen-frosch-1-100-und-ordnungszahlen' },
    { title: 'البرايد (الضمائر)', url: 'https://files.instinct.com/syf3rmq05yn8-pronomen-parade-wer-ist-wer' },
    { title: 'Notaufnahme-Rennen (الوحدة 10)', url: 'https://files.instinct.com/xo9kzqdzllr7-notaufnahme-rennen-gesundheit-l10' },
    { title: 'Stadt-Rallye (الوحدة 11)', url: 'https://files.instinct.com/ue2thn3ffxeu-stadt-rallye-verkehr-l11' },
    { title: 'Werkstatt-Chaos (الوحدة 12)', url: 'https://files.instinct.com/smpiyax16li9-werkstatt-chaos-alltag-l12' },
    { title: 'Shopping-Sprint (الوحدة 13)', url: 'https://files.instinct.com/wggt9ygueecq-shopping-sprint-kleidung-l13' },
    { title: 'Party-Countdown (الوحدة 14)', url: 'https://files.instinct.com/3nhpdyxeujwg-party-countdown-feste-l14' },
    { title: 'Verb-Duell (فرق على البورد)', url: 'https://files.instinct.com/r0d6fwm51kmo-verb-duell-teams-am-brett' },
    { title: 'Zahlen-Duell (فرق على البورد)', url: 'https://files.instinct.com/9b0aowz1aftn-zahlen-duell-teams-am-brett' },
    { title: 'Pronomen-Duell (فرق على البورد)', url: 'https://files.instinct.com/6kfjoi4rhxjg-pronomen-duell-teams-am-brett' },
    { title: 'سباق بالونات (دروس ١–٥)', url: 'https://files.instinct.com/9ftr5g9pe5h6-sonnenschein-3-ballonrennen-lektion-1-5' },
    { title: 'حديقة Lena (Lektion 7)', url: 'https://files.instinct.com/wgsxrxfzv543-lektion-7-game-lenas-dream-house' },
    { title: 'ألعاب إعدادي (١٢ لعبة)', url: 'https://files.instinct.com/ip8qnz1ekntw-er4' },
    { title: 'ألعاب ألماني للمبتدئين (مجموعة)', url: 'https://files.instinct.com/v12hchh5sfm0-german-games-for-beginners' },
];


// شيت الحصة: بيفتح لما تدوس على أي حصة في جدول الأسبوع — تفاصيلها، مؤقّت، بدء/إنهاء/إلغاء، تنبيه، تقرير، وتعديل المجموعة. كل إجراء على الحصة دي بس.
function LessonSheet({ s, groups, students, state, setState, reminders, setReminders, onEditGroup, onClose }: { s: RealSession; groups: GroupT[]; students: Student[]; state: SessionStateMap; setState: (v: SessionStateMap | ((p: SessionStateMap) => SessionStateMap)) => void; reminders: ReminderMap; setReminders: (v: ReminderMap | ((p: ReminderMap) => ReminderMap)) => void; onEditGroup: (id: string) => void; onClose: () => void }) {
    const key = sessionKey(s);
    const st = state[key];
    const g = groupForCard(s.name, groups, students);
    const onl = g?.online ?? s.online;
    const [secs, setSecs] = useState(0);
    const [running, setRunning] = useState(() => state[key]?.st === 'running');
    useEffect(() => {
        if (!running) return;
        const t = setInterval(() => setSecs((x) => x + 1), 1000);
        return () => clearInterval(t);
    }, [running]);
    const setSt = (patch: { st?: 'done' | 'cancelled' | 'running'; paid?: boolean }) => setState((p) => ({ ...p, [key]: { ...p[key], ...patch } }));
    const minutes = reminders[key];
    const remOn = minutes !== undefined;
    const setFor = (m: number | null) => setReminders((p) => { const next = { ...p }; if (m === null) delete next[key]; else next[key] = m; return next; });
    const dur = s.end - s.start;
    const wd = AR_DAYS()[new Date(`${s.d}T12:00:00`).getDay()];
    const fmtClock = (v: number) => `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
    const goReport = () => { try { localStorage.setItem(REPORT_LAST_KEY, JSON.stringify({ groupId: g?.id ?? '', studentId: '', date: s.d, time: fmtTime(s.start), cardName: s.name, needGroup: !g })); } catch { /* non-fatal */ } };
    return <div className="em-sheet-overlay" role="dialog" aria-modal="true" aria-label={Tf('تفاصيل حصة {v0}', { v0: s.name })} onClick={onClose}>
        <div className="em-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="em-sheet-grip" />
            <div className="em-sheet-head">
                <div>
                    <span className="em-chip">{onl ? T('أونلاين') : T('حضوري')}</span>
                    <div className="em-sheet-title">{s.name}</div>
                    <div className="em-sheet-sub">{wd} {dayName(s.d)} · <bdi>{`${fmtTime(s.start)} - ${fmtTime(s.end)}`}</bdi></div>
                </div>
                <button type="button" className="em-ghost" aria-label={T('قفل')} onClick={onClose}>✕</button>
            </div>
            <div className="em-sheet-timer">
                <span className="em-chip">{Tf('المدة {v0} دقيقة', { v0: digits(dur) })}</span>
                <span className="em-sheet-clock" dir="ltr">{fmtClock(secs)}</span>
            </div>
            {st?.st !== undefined ? <div className="em-sheet-status">{st.st === 'cancelled' ? <>{T('اتلغت')}{E('274c')}</> : st.st === 'running' ? T('الحصة شغالة دلوقتي') : st.paid ? <>{T('اتاخدت')} {E('2705')} · {T('اتدفعت')}</> : <>{T('اتاخدت')} {E('2705')}</>}</div> : null}
            <div className="em-sheet-actions">
                <Link className="em-sheet-report" to="/session-report" onClick={goReport}><Ic n="doc" s={16} />{T('ابعت تقرير الحصة')}{g && Object.keys(loadReports()).some((k) => k.startsWith(`${g.id}|${s.d}|`)) ? ' ✓' : ''}</Link>
                {st?.st === undefined ? <FileButton variant="primary" onClick={() => { setRunning(true); setSt({ st: 'running' }); }}>{T('▶ ابدأ الحصة')}</FileButton> : null}
                {st?.st === 'running' || st?.st === 'done' ? <>
                    {st?.st === 'running' ? <FileButton variant="primary" onClick={() => { setRunning(false); setSt({ st: 'done' }); }}>{Tf('أنهِ الحصة ({v0})', { v0: fmtClock(secs) })}</FileButton> : null}
                    {!st?.paid ? <FileButton variant="secondary" onClick={() => { if (window.confirm(Tf('تسجّل إن حصة {v0} اتدفعت؟ بتشيلها من المطلوب في المدفوعات، من غير مبلغ ولا رسالة لحد.', { v0: s.name }))) setSt({ paid: true }); }}>اتدفعت {E('2705')}</FileButton> : null}
                </> : null}
                {st?.st !== 'cancelled' ? <FileButton variant="ghost" onClick={() => { if (window.confirm(Tf('تسجّل إن حصة {v0} يوم {v1} اتلغت؟ ده للحصة دي بس، مش لباقي الحصص.', { v0: s.name, v1: reportDate(s.d) }))) { setRunning(false); setSt({ st: 'cancelled', paid: false }); } }}>إلغاء الحصة {E('274c')}</FileButton> : null}
                {st?.st !== undefined ? <FileButton variant="ghost" onClick={() => setState((p) => { const n = { ...p }; delete n[key]; return n; })}>{T('تراجع عن الحالة')}</FileButton> : null}
            </div>
            <div className="em-sheet-row">
                <button type="button" className={remOn ? 'em-bell is-on' : 'em-bell'} aria-label={remOn ? Tf('اقفل تنبيه {v0}', { v0: s.name }) : Tf('فعّل تنبيه {v0}', { v0: s.name })} onClick={() => setFor(remOn ? null : 20)}>
                    <img className="em-ico" src={remOn ? 'icons/1f514.png' : 'icons/1f515.png'} alt="" />
                </button>
                <span className="em-sheet-row-label">{T('تنبيه قبل الحصة')}</span>
                {remOn ? REM_MINUTES.map((m) => <button key={m} type="button" className={m === minutes ? 'em-min-chip is-on' : 'em-min-chip'} onClick={() => setFor(m)}>{Tf('{v0} د', { v0: toArDigits(m) })}</button>) : null}
            </div>
            <div className="em-sheet-links">
                {g ? <Link className="em-ghost" to="/groups" onClick={() => onEditGroup(g.id)}>{T('تعديل المجموعة')}</Link> : null}
            </div>
            <Caption>{Tf('الإجراءات دي للحصة دي بس ({v0} · {v1}). التسجيل ليك إنت بس ومفيش رسايل بتتبعت لحد.', { v0: reportDate(s.d), v1: fmtTime(s.start) })}</Caption>
        </div>
    </div>;
}

// جدول الأسبوع (شبكة أيام × ساعات) من نفس جدول المواعيد — زي شاشة الأسبوع في Glück. بيتنقل أسبوع قبل/بعد.
const AR_DAYS_L: Record<Lang, string[]> = {
    ar: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
    en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    de: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
};
const AR_DAYS = () => AR_DAYS_L[getLang()];
function ymd(x: Date) { return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }

const AR_DIG = (t: string) => t.replace(/[٠-٩]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
// أيام/ميعاد المجموعة المكتوبين كنص ("الاتنين والأربع" + "٦ مساءً · أونلاين") → مواعيد أسبوعية متكررة
function dowsFromText(day: string): number[] {
    const t = day.replace(/[أإآ]/g, 'ا');
    const m: [string, number][] = [['الحد', 0], ['اتنين', 1], ['تلات', 2], ['ثلاث', 2], ['اربع', 3], ['خميس', 4], ['جمعة', 5], ['سبت', 6]];
    return m.filter(([k]) => t.includes(k)).map(([, d]) => d);
}
function minsFromText(time: string): number {
    const t = AR_DIG(time);
    const m = /(\d{1,2})(?::(\d{2}))?/.exec(t);
    if (!m) return 0;
    let h = Number(m[1]);
    const mm = Number(m[2] ?? 0);
    if (/مساء|عصر/.test(time) && h < 12) h += 12;
    else if (/ظهر/.test(time) && h < 7) h += 12;
    return h * 60 + mm;
}
type Recur = { g: GroupT; dow: number; start: number };
function recurringOf(g: GroupT): Recur[] {
    const slots = (g.slots ?? []).map((x) => ({ dow: x.dow, start: parseHM(x.time) })).filter((x) => x.start > 0);
    if (slots.length > 0) return slots.map((x) => ({ g, ...x }));
    const start = minsFromText(g.time);
    if (start <= 0) return [];
    return dowsFromText(g.day).map((dow) => ({ g, dow, start }));
}
// فترات معروفة من جدول الدروس: إجازة ٢٠ يناير ← ١٠ فبراير ٢٠٢٧، وكل الحصص بتقف ٢٠ مايو ٢٠٢٧
function inRecurringRange(d: string) { return d <= '2027-05-20' && !(d >= '2027-01-20' && d <= '2027-02-10'); }
const SCHOOL_PERIODS = [480, 525, 570, 615, 660, 705, 745, 785, 825]; // 8:00 8:45 9:30 10:15 11:00 11:45 12:25 1:05 1:45
const sch = (id: string, dow: number, p: number, title: string): SchoolSlot => ({ id: 'sd-' + id, dow, start: SCHOOL_PERIODS[p - 1], end: SCHOOL_PERIODS[p - 1] + (p <= 6 ? 45 : 40), title });
const SCHOOL_DEFAULT: SchoolSlot[] = [
    sch('t2', 2, 2, '8D'),
    sch('m3', 1, 3, '9B'), sch('t3', 2, 3, '9A'), sch('w3', 3, 3, '7D'), sch('h3', 4, 3, '8B'),
    sch('w4', 3, 4, '8B'),
    sch('s5', 0, 5, '7B'), sch('m5', 1, 5, '7C'), sch('t5', 2, 5, '7D'),
    sch('m6', 1, 6, 'إشراف الفسحة'),
    sch('s7', 0, 7, '9A'), sch('m7', 1, 7, '7B'), sch('w7', 3, 7, '8A'), sch('h7', 4, 7, '7C'),
    sch('s8', 0, 8, '9C'), sch('t8', 2, 8, '9C'), sch('h8', 4, 8, '8D'),
    sch('m9', 1, 9, '7A'), sch('t9', 2, 9, '9B'), sch('w9', 3, 9, '7A'), sch('h9', 4, 9, '8A'),
];
function initSchool(): SchoolSlot[] {
    let old: SchoolSlot[] = [];
    try { const v = JSON.parse(localStorage.getItem('er4.school.v1') ?? '[]'); if (Array.isArray(v)) old = v; } catch { /* ignore */ }
    return [...SCHOOL_DEFAULT, ...old];
}
type SchoolSlot = { id: string; dow: number; start: number; end: number; title: string };
function hhmm(m: number) { return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
function parseHm(v: string, fb: number) { const m = /^(\d{1,2}):(\d{2})$/.exec(v); return m ? Number(m[1]) * 60 + Number(m[2]) : fb; }
const SCHOOL_REM_MIN = 5;
// كل حصص الأيام الجاية (مؤرّخة + متكررة من المجموعات + مدرسة) عشان تنبيه "قبل الحصة" يشتغل حتى من غير ربط بالجدول المباشر
function upcomingSessions(schedule: Schedule | null, groups: GroupT[], students: Student[], school: SchoolSlot[], daysAhead: number): { s: RealSession; min: number }[] {
    const now = cairoNow();
    const out: { s: RealSession; min: number }[] = [];
    const days = Array.from({ length: daysAhead }, (_, i) => { const x = new Date(`${now.date}T12:00:00`); x.setDate(x.getDate() + i); return x; });
    const sessions = schedule?.sessions ?? [];
    const keys = days.map(ymd);
    const weekOf = (x: Date) => { const w = new Date(x); w.setDate(w.getDate() - w.getDay()); return ymd(w); };
    const datedWeeks = new Set<string>();
    for (const y of sessions) {
        const gy = groupForCard(y.name, groups, students);
        if (gy) datedWeeks.add(`${gy.id}|${weekOf(new Date(`${y.d}T12:00:00`))}`);
    }
    for (const y of sessions.filter((y) => keys.includes(y.d))) { const m = groupForCard(y.name, groups, students)?.remMin ?? 0; if (m > 0) out.push({ s: y, min: m }); }
    for (const g of groups.filter((q) => (q.remMin ?? 0) > 0)) for (const r of recurringOf(g)) for (const x of days) {
        const k = ymd(x);
        if (x.getDay() !== r.dow || !inRecurringRange(k) || datedWeeks.has(`${g.id}|${weekOf(x)}`)) continue;
        const past = sessions.filter((y) => y.name === g.name);
        const dur = past.length > 0 ? past[0].end - past[0].start : 60;
        out.push({ s: { d: k, name: g.name, start: r.start, end: r.start + dur, online: g.online ?? (/أونلاين/.test(g.time) || undefined) }, min: g.remMin ?? 0 });
    }
    for (const z of school) for (const x of days) {
        if (x.getDay() !== z.dow) continue;
        out.push({ s: { d: ymd(x), name: /إشراف/.test(z.title) ? z.title : `مدرسة ${z.title}`, start: z.start, end: z.end }, min: SCHOOL_REM_MIN });
    }
    return out;
}
function WeekGrid({ schedule, groups, students, onEditGroup, state, setState, reminders, setReminders }: { schedule: Schedule | null; groups: GroupT[]; students: Student[]; onEditGroup: (id: string) => void; state: SessionStateMap; setState: (v: SessionStateMap | ((p: SessionStateMap) => SessionStateMap)) => void; reminders: ReminderMap; setReminders: (v: ReminderMap | ((p: ReminderMap) => ReminderMap)) => void }) {
    const [offset, setOffset] = useState(0);
    const [sel, setSel] = useState<string | null>(null);
    const [school, setSchool] = useLocalState<SchoolSlot[]>('er4.school.v2', initSchool());
    const [form, setForm] = useState<SchoolSlot | null>(null);
    if (!schedule) return null;
    const now = cairoNow();
    const start = new Date(`${now.date}T12:00:00`);
    // الأسبوع بيبدأ من السبت (أسبوع العمل في مصر)
    start.setDate(start.getDate() - start.getDay() + offset * 7);
    const days = Array.from({ length: 7 }, (_, i) => { const x = new Date(start); x.setDate(x.getDate() + i); return x; });
    const keys = days.map(ymd);
    const dated = schedule.sessions.filter((x) => keys.includes(x.d));
    const all = schedule.sessions;
    // الحصص الأسبوعية المتكررة من المجموعات: بتظهر في أي أسبوع جاي لو السجل المؤرّخ مفيهوش حصص للمجموعة دي الأسبوع ده
    const sess: RealSession[] = [...dated];
    for (const g of groups) {
        if (dated.some((y) => groupForCard(y.name, groups, students)?.id === g.id)) continue;
        for (const r of recurringOf(g)) {
            const i = days.findIndex((x) => x.getDay() === r.dow);
            if (i < 0 || keys[i] < now.date || !inRecurringRange(keys[i])) continue;
            const past = schedule.sessions.filter((x) => x.name === g.name);
            const dur = past.length > 0 ? past[0].end - past[0].start : 60;
            sess.push({ d: keys[i], name: g.name, start: r.start, end: r.start + dur, online: g.online ?? (/أونلاين/.test(g.time) || undefined) });
        }
    }
    const lo = Math.floor(Math.min(14 * 60, ...sess.map((x) => x.start), ...school.map((x) => x.start)) / 60);
    const hi = Math.ceil(Math.max(21 * 60, ...sess.map((x) => x.end), ...school.map((x) => x.end)) / 60);
    const PX = 44; // ارتفاع الساعة
    const hours = Array.from({ length: hi - lo }, (_, i) => lo + i);
    const covered = keys.some((k) => k <= schedule.lastDate);
    return <Group label={T('جدول الأسبوع')} icon="23f0" heading>
        <div className="em-wk-nav">
            <button type="button" className="em-wk-btn" aria-label={T('الأسبوع اللي فات')} onClick={() => setOffset(offset - 1)}>‹</button>
            <span className="em-wk-title" dir="ltr">{`${days[0].getDate()}/${days[0].getMonth() + 1} – ${days[6].getDate()}/${days[6].getMonth() + 1}`}</span>
            <button type="button" className="em-wk-btn" aria-label={T('الأسبوع الجاي')} onClick={() => setOffset(offset + 1)}>›</button>
            {offset !== 0 ? <button type="button" className="em-wk-btn em-wk-now" onClick={() => setOffset(0)}>{T('الأسبوع ده')}</button> : null}
        </div>
        <div className="em-wk-add"><button type="button" className="em-wk-btn em-wk-addbtn" onClick={() => setForm({ id: 's' + Date.now().toString(36), dow: 0, start: 8 * 60, end: 8 * 60 + 45, title: '' })}>{T('+ حصة مدرسة')}</button></div>
        {form ? <div className="em-wk-form">
            <Field label={T('اليوم')}><select className="em-input" value={form.dow} onChange={(e) => setForm({ ...form, dow: Number(e.target.value) })}>{[6, 0, 1, 2, 3, 4, 5].map((d) => <option key={d} value={d}>{AR_DAYS_L[getLang()][d]}</option>)}</select></Field>
            <div className="em-wk-times"><Field label={T('من')}><input className="em-input" type="time" dir="ltr" value={hhmm(form.start)} onChange={(e) => setForm({ ...form, start: parseHm(e.target.value, form.start) })} /></Field><Field label={T('إلى')}><input className="em-input" type="time" dir="ltr" value={hhmm(form.end)} onChange={(e) => setForm({ ...form, end: parseHm(e.target.value, form.end) })} /></Field></div>
            <Field label={T('الفصل / ملاحظة')}><input className="em-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={T('مثال: تانية إعدادي')} /></Field>
            <div className="em-wk-formbtns">
                <button type="button" className="em-btn" disabled={form.end <= form.start} onClick={() => { const f = { ...form, title: form.title.trim() || T('مدرسة') }; setSchool((p) => p.some((x) => x.id === f.id) ? p.map((x) => x.id === f.id ? f : x) : [...p, f]); setForm(null); }}>{T('حفظ')}</button>
                {school.some((x) => x.id === form.id) ? <button type="button" className="em-wk-btn" onClick={() => { setSchool((p) => p.filter((x) => x.id !== form.id)); setForm(null); }}>{T('حذف')}</button> : null}
                <button type="button" className="em-wk-btn" onClick={() => setForm(null)}>{T('إلغاء')}</button>
            </div>
        </div> : null}
        <div className="em-wk-scroll" data-testid="week-grid">
            <div className="em-wk" style={{ ['--hrs' as string]: hours.length, ['--px' as string]: `${PX}px` }}>
                <div className="em-wk-head"><span className="em-wk-corner" />{days.map((x, i) => <span key={keys[i]} className={'em-wk-day' + (keys[i] === now.date ? ' is-today' : '')}>{AR_DAYS()[x.getDay()]}<bdi>{x.getDate()}</bdi></span>)}</div>
                <div className="em-wk-body">
                    <div className="em-wk-hours">{hours.map((h) => <span key={h} style={{ height: PX }}><bdi>{toArDigits(h > 12 ? h - 12 : h)}</bdi></span>)}</div>
                    {days.map((x, i) => <div key={keys[i]} className={'em-wk-col' + (keys[i] === now.date ? ' is-today' : '')} style={{ height: hours.length * PX }}>
                        {hours.map((h) => <i key={h} className="em-wk-line" style={{ top: (h - lo) * PX }} />)}
                        {school.filter((z) => z.dow === x.getDay()).map((z) => <div key={z.id} role="button" tabIndex={0} className="em-wk-ev is-school" style={{ top: ((z.start / 60) - lo) * PX, height: Math.max(26, ((z.end - z.start) / 60) * PX - 2), cursor: 'pointer' }} onClick={() => setForm(z)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setForm(z); } }}><b>{T(z.title)}</b><bdi>{hhmm(z.start)}</bdi></div>)}
                        {sess.filter((y) => y.d === keys[i]).map((y) => { const k = `${y.name}-${y.d}-${y.start}`; const on = sel === k; const gy = groupForCard(y.name, groups, students); const onl = gy?.online ?? y.online; return <div key={k} role="button" tabIndex={0} aria-pressed={on} className={'em-wk-ev' + (onl ? ' is-online' : '') + (on ? ' is-sel' : '')} style={{ top: ((y.start / 60) - lo) * PX, height: Math.max(40, ((y.end - y.start) / 60) * PX - 2), cursor: 'pointer' }} onClick={() => setSel(on ? null : k)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(on ? null : k); } }}><b>{y.name}</b><bdi>{fmtTime(y.start)}</bdi></div>; })}
                    </div>)}
                </div>
            </div>
        </div>
        {sel ? (() => {
            const y = sess.find((x) => `${x.name}-${x.d}-${x.start}` === sel);
            if (!y) return null;
            return <LessonSheet s={y} groups={groups} students={students} state={state} setState={setState} reminders={reminders} setReminders={setReminders} onEditGroup={onEditGroup} onClose={() => setSel(null)} />;
        })() : null}
        <Caption>{sess.length > 0 ? Tf('{v0} حصة الأسبوع ده · الأخضر أونلاين.', { v0: toArDigits(sess.length) }) : covered || all.length === 0 ? T('مفيش حصص مسجلة في الأسبوع ده.') : T('الجدول مسجّل لحد ') + dayName(schedule.lastDate) + T(' بس.')}</Caption>
    </Group>;
}

// نظرة بكرة والأسبوع والوقت الفاضي — محسوبة من جدول المواعيد نفسه (بطاقات Glück: Morgen / Freie Zeit / Woche).
function WeekGlance({ schedule }: { schedule: Schedule | null }) {
    if (!schedule) return null;
    const now = cairoNow();
    if (now.date > schedule.lastDate) return null;
    const days: string[] = [];
    const base = new Date(`${now.date}T12:00:00`);
    for (let i = 0; i < 7; i++) {
        const x = new Date(base); x.setDate(x.getDate() + i);
        days.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`);
    }
    const wk = schedule.sessions.filter((s) => days.includes(s.d));
    const wkLeft = wk.filter((s) => s.d > now.date || (s.d === now.date && s.end > now.mins));
    const tmr = schedule.sessions.filter((s) => s.d === days[1]).sort((a, b) => a.start - b.start);
    const todays = schedule.sessions.filter((s) => s.d === now.date).sort((a, b) => a.start - b.start);
    let free = 0; let cursor = now.mins;
    for (const s of todays) { if (s.start > cursor) free += s.start - cursor; cursor = Math.max(cursor, s.end); }
    const dur = (mins: number) => {
        const h = Math.floor(mins / 60); const m = mins % 60;
        if (h > 0 && m > 0) return Tf('{v0}س {v1}د', { v0: toArDigits(h), v1: toArDigits(m) });
        if (h === 1) return T('ساعة');
        if (h === 2) return T('ساعتين');
        if (h > 2) return Tf('{v0} ساعات', { v0: toArDigits(h) });
        return Tf('{v0} دقيقة', { v0: toArDigits(m) });
    };
    return <Group label={T('بكرة والأسبوع')} icon="1f5d3" heading>
        <div className="em-stats em-stats-3">
            <Stat num={tmr.length > 0 ? toArDigits(tmr.length) : '—'} label={tmr.length > 0 ? Tf('حصص بكرة · أولها {v0}', { v0: fmtTime(tmr[0].start) }) : T('مفيش حصص بكرة')} />
            <Stat num={free > 0 ? dur(free) : '—'} label={T('فاضي بين حصص النهاردة')} />
            <Stat num={<bdi>{`${toArDigits(wkLeft.length)}/${toArDigits(wk.length)}`}</bdi>} label={T('حصة فاضلة الأسبوع ده')} />
        </div>
        {tmr.map((s) => <Item key={`t-${s.name}-${s.start}`} title={s.name} sub={<><bdi>{`${fmtTime(s.start)} - ${fmtTime(s.end)}`}</bdi>{s.online ? T(' · أونلاين') : ''}</>} />)}
    </Group>;
}

function SessionCloseout({ schedule, state, setState, checksOn, setChecksOn }: { schedule: Schedule | null; state: SessionStateMap; setState: (v: SessionStateMap | ((p: SessionStateMap) => SessionStateMap)) => void; checksOn: boolean; setChecksOn: (v: boolean) => void; onEditGroup: (id: string) => void }) {
    const [now, setNow] = useState(() => cairoNow());
    useEffect(() => {
        const t = setInterval(() => setNow(cairoNow()), 30000);
        return () => clearInterval(t);
    }, []);
    if (!schedule) return null;
    const cutoff = (() => { const [y, m, d] = now.date.split('-').map(Number); const dt = new Date(y, m - 1, d - 3); return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`; })();
    const past = schedule.sessions
        .filter((s) => s.d >= cutoff && (s.d < now.date || (s.d === now.date && s.end <= now.mins)))
        .sort((a, b) => (a.d === b.d ? b.start - a.start : a.d < b.d ? 1 : -1));
    const mark = (s: RealSession, patch: { st?: 'done' | 'cancelled' | 'running'; paid?: boolean }) => setState((p) => ({ ...p, [sessionKey(s)]: { ...p[sessionKey(s)], ...patch } }));
    const unmark = (s: RealSession) => setState((p) => { const next = { ...p }; delete next[sessionKey(s)]; return next; });
    const pendingClose = past.filter((s) => { const v = state[sessionKey(s)]?.st; return v === undefined || v === 'running'; });
    const marked = past.filter((s) => state[sessionKey(s)]?.st !== undefined);
    const unpaid = marked.filter((s) => state[sessionKey(s)]?.st === 'done' && state[sessionKey(s)]?.paid !== true);
    return <Group label={T('قفل الحصص والتحصيل')} icon="2705" heading>
        <Caption>{T('بعد ما ميعاد الحصة يعدّي سجّل هنا: بدأت ولا اتلغت؟ ولو بدأت، سجّل لما تتحصل.')}{isNative ? '' : T(' الإشعارات التلقائية بتشتغل على الموبايل من التطبيق المثبت.')}</Caption>
        <Field label={T('إشعار نهاية الحصة')}><Seg options={[{ value: 'on', label: T('شغال') }, { value: 'off', label: T('مش شغال') }]} value={checksOn ? 'on' : 'off'} onChange={(v) => setChecksOn(v === 'on')} /></Field>
        {pendingClose.length === 0 && unpaid.length === 0 ? <Caption>{T('كل حصص الأيام اللي فاتت متقفلة ✅')}</Caption> : null}
        {pendingClose.map((s) => <Item key={sessionKey(s)} title={s.name} sub={<bdi>{`${reportDate(s.d)} · ${fmtTime(s.start)} - ${fmtTime(s.end)}`}</bdi>}>
            <button type="button" className="em-ghost" onClick={() => mark(s, { st: 'done' })}>{T('بدأت')}{E('2705')}</button>
            <button type="button" className="em-ghost" onClick={() => mark(s, { st: 'cancelled', paid: false })}>{T('اتلغت')}{E('274c')}</button>
        </Item>)}
        {unpaid.map((s) => <Item key={sessionKey(s)} title={s.name} sub={<><bdi>{`${reportDate(s.d)} · ${fmtTime(s.start)}`}</bdi>{T('· بدأت ولسه متسجلتش مدفوعة')}</>}>
            <button type="button" className="em-ghost" onClick={() => mark(s, { paid: true })}>{T('اتدفعت')}{E('2705')}</button>
            <Link className="em-ghost" to="/session-report"><Ic n="doc" s={15} />{T('اكتب التقرير')}</Link>
            <button type="button" className="em-ghost" onClick={() => unmark(s)}>{T('تراجع')}</button>
        </Item>)}
        {marked.filter((s) => state[sessionKey(s)]?.st === 'cancelled').map((s) => <Item key={sessionKey(s)} title={s.name} sub={<><bdi>{`${reportDate(s.d)} · ${fmtTime(s.start)}`}</bdi>{T('· اتلغت')}</>}>
            <button type="button" className="em-ghost" onClick={() => unmark(s)}>{T('تراجع')}</button>
        </Item>)}
        <Caption>{T('التسجيل ده ليك إنت بس — مفيش رسايل بتتبعت لحد منه.')}</Caption>
    </Group>;
}

const eqText = (parts: { price: number; count: number }[], total: number) => `${parts.length ? parts.map((x) => `${x.price} × ${x.count}`).join(' + ') : '0'} = ${total}`;
const Eq = ({ parts, total }: { parts: { price: number; count: number }[]; total: number }) => <span dir="ltr" className="em-eq" style={{ display: 'block', direction: 'ltr', textAlign: 'right', unicodeBidi: 'isolate', fontWeight: 600 }}>{eqText(parts, total)}</span>;
const unitWords = (parts: { price: number }[]) => (parts.length === 1 ? <>{T('سعر الحصة')}<bdi>{parts[0].price}</bdi>{T('جنيه')}</> : parts.length > 1 ? <>{T('بأكتر من سعر')}</> : null);
type Migr114 = { done: true; changed: string[]; skipped: string[]; removed?: { student: Student; payments: Payment[]; grades: Grade[] } | null; dismissed?: boolean } | null;
function MigrNotice({ m, setM, update }: { m: Migr114; setM: (v: Migr114) => void; update: (fn: (d: Data) => Data) => void }) {
    if (!m || m.dismissed || (m.changed.length === 0 && !m.removed && m.skipped.length === 0)) return null;
    const restore = () => { const r = m.removed; if (!r || !window.confirm(Tf('ترجّع {v0}؟', { v0: r.student.name }))) return; update((d) => ({ ...d, students: d.students.some((x) => x.id === r.student.id) ? d.students : [...d.students, r.student], payments: [...d.payments, ...r.payments.filter((p) => !d.payments.some((x) => x.id === p.id))], grades: [...d.grades, ...r.grades.filter((g) => !d.grades.some((x) => x.id === g.id))] })); setM({ ...m, removed: null }); };
    return <Group label={T('اتعدّل زي ما قلت')} icon="2705" heading>
        {m.changed.map((c, i) => <Caption key={i}>{c}</Caption>)}
        {m.changed.some((c) => c.startsWith('طالب ٢')) || m.skipped.some((c) => c.startsWith('طالب ٢')) ? <Caption>{T('اسم المجموعة اتقصّر لاسم واحد، وكل بياناتها وتاريخها زي ما هي.')}</Caption> : null}
        {m.removed ? <Caption>{T('اتشال الطالب')}<bdi>{m.removed.student.name}</bdi>{T('من البرنامج. بياناته (مدفوعات ودرجات) محفوظة ويتقدر يترجّع.')}</Caption> : null}
        {m.skipped.map((c, i) => <Caption key={`s${i}`}>{c}</Caption>)}
        <div className="em-actions">
            <FileButton variant="primary" onClick={() => setM({ ...m, dismissed: true })}>{T('تمام')}</FileButton>
            {m.removed ? <FileButton variant="ghost" onClick={restore}>{T('رجّع الطالب المحذوف')}</FileButton> : null}
        </div>
    </Group>;
}
type PricePlanState = { at: string; applied: { id: string; from: string; name: string; price: number; scope?: 'each' | 'group' }[]; dismissed?: boolean; backdated?: boolean } | null;
const E = (c: string) => <img className="em-ico em-ico-inline" src={`icons/${c}.png`} alt="" />;
function PricePlanNotice({ plan, setPlan, data, update }: { plan: PricePlanState; setPlan: (v: PricePlanState) => void; data: Data; update: (fn: (d: Data) => Data) => void }) {
    if (!plan || plan.dismissed || plan.applied.length === 0) return null;
    const month = monthStr();
    const earlier = plan.applied.reduce((t, a) => { const g = data.groups.find((x) => x.id === a.id); return t + (g ? heldDates(g, month).filter((d) => d < a.from).length : 0); }, 0);
    const undo = () => { if (!window.confirm(T('تشيل أسعار الحصة اللي اتضافت أوتوماتيك؟ الحصص والمبالغ القديمة مش هتتأثر.'))) return; update((d) => ({ ...d, groups: d.groups.map((g) => { const a = plan.applied.find((x) => x.id === g.id); if (!a) return g; const h = priceEntries(g).filter((e) => e.from !== a.from); return { ...g, priceHistory: h, lessonFee: h.length ? h[h.length - 1].price : undefined, feeScope: h.length ? h[h.length - 1].scope : undefined }; }) })); setPlan({ ...plan, applied: [], dismissed: true }); };
    const backdate = () => { if (!window.confirm(Tf('تحسب كمان {v0} حصة بدأت الشهر ده قبل النهارده بنفس الأسعار؟', { v0: earlier }))) return; update((d) => ({ ...d, groups: d.groups.map((g) => { const a = plan.applied.find((x) => x.id === g.id); if (!a) return g; const nf = `${month}-01`; return { ...g, priceHistory: priceEntries(g).map((e) => (e.from === a.from ? { ...e, from: nf } : e)) }; }) })); setPlan({ ...plan, applied: plan.applied.map((a) => ({ ...a, from: `${month}-01` })), backdated: true }); };
    return <Group label={T('أسعار الحصة اتضافت')} icon="1f4b0" heading>
        <Caption>{T('اتضافت أوتوماتيك على موبايلك، ومحدش اتحسب عليه حاجة لسه عن حصص قبل كده:')}</Caption>
        {plan.applied.map((a) => <Item key={a.id} title={a.name} sub={<><bdi>{pounds(a.price)}</bdi>{T(' للحصة')}{a.scope === 'group' ? T(' · للمجموعة كلها') : a.scope === 'each' || data.students.filter((x) => x.groupId === a.id).length < 2 ? '' : T(' · (اختار لكل طالب ولا للمجموعة من تعديل المجموعة قبل ما يتحسب)')}{T(' · من ')}{dayName(a.from)}</>} />)}
        {earlier > 0 && !plan.backdated ? <FileButton variant="ghost" onClick={backdate}>{Tf('احسب كمان {v0} حصة بدأت الشهر ده قبل النهارده', { v0: earlier })}</FileButton> : null}
        <div className="em-actions">
            <FileButton variant="primary" onClick={() => setPlan({ ...plan, dismissed: true })}>{T('تمام')}</FileButton>
            <FileButton variant="ghost" onClick={undo}>{T('تراجع عن الأسعار')}</FileButton>
        </div>
    </Group>;
}

function Home({ migr, setMigr, plan, setPlan, update, data, schedule, reminders, setReminders, sessionState, setSessionState, checksOn, setChecksOn, onEditGroup }: { migr: Migr114; setMigr: (v: Migr114) => void; plan: PricePlanState; setPlan: (v: PricePlanState) => void; update: (fn: (d: Data) => Data) => void; data: Data; schedule: Schedule | null; reminders: ReminderMap; setReminders: (v: ReminderMap | ((p: ReminderMap) => ReminderMap)) => void; sessionState: SessionStateMap; setSessionState: (v: SessionStateMap | ((p: SessionStateMap) => SessionStateMap)) => void; checksOn: boolean; setChecksOn: (v: boolean) => void }) {
    const startedNow = data.groups.reduce((t, g) => t + heldDates(g, monthStr()).length, 0);
    const months = [...new Set(data.payments.map((p) => p.month))].sort();
    const m = months[months.length - 1] ?? monthStr();
    const monthPayments = data.payments.filter((p) => p.month === m);
    const collected = monthPayments.filter((p) => p.paid).reduce((s, p) => s + p.amount, 0);
    const remaining = monthPayments.filter((p) => !p.paid).reduce((s, p) => s + p.amount, 0);
    const nowC = cairoNow();
    const hour = Math.floor(nowC.mins / 60);
    const greet = hour < 12 ? T('صباح الخير') : T('مساء الخير');
    const todayCount = schedule && nowC.date <= schedule.lastDate ? schedule.sessions.filter((s) => s.d === nowC.date).length : 0;
    return <>
        <div className="em-hello">
            <div className="em-hello-hi"><>{E(hour < 12 ? '2600' : '1f319')}{Tf('{v0} يا Herr Emad', { v0: greet })}</></div>
            <div className="em-hello-sub">{Tf('{v0} · {v1} · {v2} طالب', { v0: dayName(nowC.date), v1: todayCount > 0 ? Tf('عندك {n} {w} النهاردة', { n: digits(todayCount), w: todayCount === 1 ? T('حصة') : todayCount === 2 ? T('حصتين') : T('حصص') }) : T('مفيش حصص النهاردة'), v2: toArDigits(data.students.length) })}</div>
        </div>
        <TodaySessions schedule={schedule} groups={data.groups} students={data.students} state={sessionState} setState={setSessionState} />
        <WeekGlance schedule={schedule} />
        <WeekGrid schedule={schedule} groups={data.groups} students={data.students} onEditGroup={onEditGroup} state={sessionState} setState={setSessionState} reminders={reminders} setReminders={setReminders} />
        <SessionCloseout schedule={schedule} state={sessionState} setState={setSessionState} checksOn={checksOn} setChecksOn={setChecksOn} />
        <MigrNotice m={migr} setM={setMigr} update={update} />
        <PricePlanNotice plan={plan} setPlan={setPlan} data={data} update={update} />
        <Group label={T('نظرة سريعة')} icon="26a1" heading>
            <div className="em-stats">
                <Stat num={data.students.length} label={<>{E("1f393")}{T('طالب', 'count')}</>} />
                <Stat num={data.groups.length} label={<>{E("1f465")}{T('مجموعات')}</>} />
                <Stat num={startedNow > 0 ? <bdi>{startedNow}</bdi> : '—'} label={<>{E("2705")}{T('حصص بدأت الشهر ده')}</>} />
            </div>
            <div className="em-stats">
                <Stat num={<bdi>{pounds(collected)}</bdi>} label={Tf('اتحصلت في {v0}', { v0: monthName(m) })} />
                <Stat num={<bdi>{pounds(remaining)}</bdi>} label={Tf('لسه مطلوبة في {v0}', { v0: monthName(m) })} />
            </div>
        </Group>
        <LateNotice data={data} />
        <PaymentReminders data={data} />
        <Group label={T('حصص الأسبوع')} icon="1f5d3" heading>
            {data.groups.map((g) => {
                const count = data.students.filter((s) => s.groupId === g.id).length;
                return <Item key={g.id} title={g.name} sub={<>{slotLine(g)}{feeLine(g, count)}</>}>
                    <span className="em-chip">{Tf('{v0} طالب', { v0: count })}</span>
                </Item>;
            })}
        </Group>
            </>;
}

function Students({ data, update, ready, onSelect }: { data: Data; update: (fn: (d: Data) => Data) => void; ready: boolean; onSelect: (id: string) => void }) {
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [parentPhone, setParentPhone] = useState('');
    const [groupId, setGroupId] = useState(data.groups[0]?.id ?? '');
    const [female, setFemale] = useState<boolean | null>(null);
    const [editId, setEditId] = useState('');
    const sloc = useLocation();
    const [showAdd, setShowAdd] = useState(sloc.search.includes('add=1'));
    useEffect(() => { if (sloc.search.includes('add=1')) setShowAdd(true); }, [sloc.search]);
    const [q, setQ] = useState('');
    const [eName, setEName] = useState('');
    const [ePhone, setEPhone] = useState('');
    const [eParent, setEParent] = useState('');
    const [eFemale, setEFemale] = useState<boolean | null>(null);
    const add = () => {
        const n = name.trim();
        if (!n || !groupId || female === null) return;
        update((d) => ({ ...d, students: [...d.students, { id: uid(), name: n, phone: phone.trim(), parentPhone: parentPhone.trim(), groupId, female }] }));
        setName(''); setPhone(''); setParentPhone(''); setFemale(null); setShowAdd(false);
    };
    const formBody = data.groups.length === 0 ? <Callout title={T('مفيش مجموعات')} tone="warning">{T('ضيف مجموعة الأول من صفحة المجموعات.')}</Callout> : <>
                <Field label={T('اسم الطالب')}><input className="em-input" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} placeholder={T('مثال: يوسف أحمد')} /></Field>
                <Field label={T('رقم موبايل الطالب (اختياري)')}><input className="em-input" dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} placeholder="01xxxxxxxxx" /></Field>
                <Field label={T('رقم موبايل ولي الأمر (اختياري)')}><input className="em-input" dir="ltr" inputMode="tel" value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} placeholder="01xxxxxxxxx" /></Field>
                <Field label={T('المجموعة')}><Seg options={data.groups.map((g) => ({ value: g.id, label: g.name }))} value={groupId} onChange={setGroupId} /></Field>
                <Field label={T('طالب ولا طالبة')}><Seg options={[{ value: 'm', label: T('طالب') }, { value: 'f', label: T('طالبة') }]} value={female === null ? '' : female ? 'f' : 'm'} onChange={(v) => setFemale(v === 'f')} /></Field>
                <FileButton variant="primary" disabled={!ready || !name.trim() || !groupId || female === null} onClick={add}>{T('أضف الطالب')}</FileButton>
    </>;
    const startEdit = (s: Student) => { setEditId(s.id); setEName(s.name); setEPhone(s.phone); setEParent(s.parentPhone ?? ''); setEFemale(s.female ?? null); };
    const saveEdit = (s: Student) => {
        if (!eName.trim()) return;
        update((d) => ({ ...d, students: d.students.map((x) => (x.id === s.id ? { ...x, name: eName.trim(), phone: ePhone.trim(), parentPhone: eParent.trim() || undefined, ...(eFemale !== null ? { female: eFemale } : {}) } : x)) }));
        setEditId('');
    };
    const remove = (id: string) => update((d) => ({ ...d, students: d.students.filter((s) => s.id !== id) }));
    return <>
        <Group label={Tf('الطلبة ({v0})', { v0: data.students.length })} icon="1f393" heading>
            <FileButton variant="primary" onClick={() => setShowAdd((v) => !v)}>{showAdd ? T('اقفل الفورم') : T('＋ ضيف طالب')}</FileButton>
            {showAdd ? <>{formBody}</> : null}
            <input className="em-input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={T('دوّر بالاسم')} aria-label={T('بحث باسم الطالب')} />
            <Caption>{T('دوس على اسم أي طالب عشان تفتح ملفه الكامل. زر واتساب بيفتح المحادثة بالرسالة جاهزة — تراجع وتبعت بنفسك.')}</Caption>
            {data.students.filter((s) => !q.trim() || normAr(s.name).includes(normAr(q.trim()))).map((s) => {
                const g = groupOf(data, s.groupId);
                if (editId === s.id) {
                    return <div key={s.id} className="em-rem">
                        <div className="em-rem-name">{s.name}</div>
                        <Field label={T('اسم الطالب')}><input className="em-input" value={eName} onChange={(e) => setEName(e.target.value)} /></Field>
                        <Field label={T('رقم موبايل الطالب')}><input className="em-input" dir="ltr" inputMode="tel" value={ePhone} onChange={(e) => setEPhone(e.target.value)} placeholder="01xxxxxxxxx" /></Field>
                        <Field label={T('رقم موبايل ولي الأمر')}><input className="em-input" dir="ltr" inputMode="tel" value={eParent} onChange={(e) => setEParent(e.target.value)} placeholder="01xxxxxxxxx" /></Field>
                        <Field label={T('طالب ولا طالبة')}><Seg options={[{ value: 'm', label: T('طالب') }, { value: 'f', label: T('طالبة') }]} value={eFemale === null ? '' : eFemale ? 'f' : 'm'} onChange={(v) => setEFemale(v === 'f')} /></Field>
                        <div className="em-rem-chips">
                            <FileButton variant="primary" disabled={!ready || !eName.trim()} onClick={() => saveEdit(s)}>{T('احفظ التعديل')}</FileButton>
                            <FileButton variant="ghost" onClick={() => setEditId('')}>{T('إلغاء')}</FileButton>
                        </div>
                    </div>;
                }
                return <Item key={s.id} title={<Link to="/student" className="file-hover-underline" onClick={() => onSelect(s.id)}>{s.name}</Link>} sub={<>{g?.name ?? T('من غير مجموعة')}{s.phone ? <> · <bdi dir="ltr">{s.phone}</bdi></> : null}</>}>
                    <WaPicker targets={waTargets(s)} label={<><Ic n="chat" s={15} />{T('واتساب')}</>} />
                    <button type="button" className="em-ghost" disabled={!ready} onClick={() => startEdit(s)}>{T('تعديل')}</button>
                    <button type="button" className="em-ghost" disabled={!ready} onClick={() => remove(s.id)}>{T('حذف')}</button>
                </Item>;
            })}
        </Group>
    </>;
}

function StudentProfile({ data, id, onSelect }: { data: Data; id: string; onSelect: (id: string) => void }) {
    const student = studentOf(data, id);
    if (!student) {
        return <Group label={T('ملف الطالب')} heading>
            <Caption>{T('اختار طالب عشان تشوف ملفه:')}</Caption>
            <Seg options={data.students.map((s) => ({ value: s.id, label: s.name }))} value="" onChange={onSelect} />
        </Group>;
    }
    const g = groupOf(data, student.groupId);
    const startedN = g ? heldDates(g, monthStr()).length : 0;
    const payments = data.payments.filter((p) => p.studentId === student.id).sort((a, b) => b.month.localeCompare(a.month));
    const outstanding = payments.filter((p) => !p.paid).reduce((s, p) => s + p.amount, 0);
    const grades = data.grades.filter((gr) => gr.studentId === student.id).reverse();
    const scoreSum = grades.reduce((s, gr) => s + gr.score, 0);
    const outSum = grades.reduce((s, gr) => s + gr.outOf, 0);
    return <>
        <Group label={T('ملف الطالب')} heading={student.name}>
            <Caption>{g?.name ?? T('من غير مجموعة')}{student.phone ? <>{T('· الطالب:')}<bdi dir="ltr">{student.phone}</bdi></> : null}{student.parentPhone ? <>{T('· ولي الأمر:')}<bdi dir="ltr">{student.parentPhone}</bdi></> : null}</Caption>
            <div className="em-stats">
                <Stat num={startedN > 0 ? <bdi>{startedN}</bdi> : '—'} label={<>{E("2705")}{T('حصص بدأت الشهر ده')}</>} />
                <Stat num={outSum ? pct(scoreSum, outSum) : '—'} label={Tf('متوسط الدرجات ({v0} اختبار)', { v0: grades.length })} />
                {(g?.lessonFee ?? 0) > 0 ? <Stat num="—" label={T('المستحقات: شوفها في صفحة المدفوعات (بالحصص)')} /> : (g?.fee ?? 0) === 0 && payments.every((p) => p.amount === 0) ? <Stat num="—" label={T('المستحقات (السعر غير محدد)')} /> : <Stat num={<bdi>{pounds(outstanding)}</bdi>} label={T('مستحقات لسه ما اتحصلتش')} />}
            </div>
        </Group>
        <Group label={T('المدفوعات شهر بشهر')} heading>
            {payments.length === 0 ? <Caption>{T('لسه مفيش مدفوعات متسجلة له.')}</Caption> : payments.map((p) => (
                <Item key={p.id} title={monthName(p.month)} sub="">
                    <span className={p.paid ? 'em-chip em-chip-ok' : 'em-chip em-chip-bad'}>{p.paid ? <>{T('دفع')}{p.amount > 0 ? <> <bdi>{pounds(p.amount)}</bdi></> : null}</> : <>{T('لسه')}{p.amount > 0 ? <> <bdi>{pounds(p.amount)}</bdi></> : null}</>}</span>
                </Item>
            ))}
        </Group>
        <Group label={T('الدرجات')} heading>
            {grades.length === 0 ? <Caption>{T('لسه مفيش درجات متسجلة له.')}</Caption> : grades.map((gr) => (
                <Item key={gr.id} title={gr.exam}>
                    <span className="em-chip"><bdi>{`${gr.score}/${gr.outOf}`}</bdi></span>
                </Item>
            ))}
        </Group>
    </>;
}

const DOW_ORDER = [6, 0, 1, 2, 3, 4, 5]; // الأسبوع بيبدأ من السبت
function parseHM(t: string): number { const [h, m] = AR_DIG(t).split(':').map(Number); return (h || 0) * 60 + (m || 0); }
function slotLine(g: GroupT): string {
    if (g.slots && g.slots.length > 0) return g.slots.map((s) => `${WDAYS()[s.dow]} ${fmtTime(parseHM(s.time))}`).join(' · ');
    return `${g.day}${g.time ? ` ${g.time}` : ''}`;
}
function slotSummary(slots: { dow: number; time: string }[]): { day: string; time: string } {
    const day = slots.map((s) => WDAYS()[s.dow]).join(T(' وال'));
    const uniq = [...new Set(slots.map((s) => s.time))];
    return { day, time: uniq.map((t) => fmtTime(parseHM(t))).join(' · ') };
}
function DayTimePicker({ days, times, onDays, onTimes }: { days: number[]; times: Record<number, string>; onDays: (v: number[]) => void; onTimes: (v: Record<number, string>) => void }) {
    const toggle = (dow: number) => {
        if (days.includes(dow)) { onDays(days.filter((d) => d !== dow)); return; }
        onDays([...days, dow].sort((a, b) => DOW_ORDER.indexOf(a) - DOW_ORDER.indexOf(b)));
        if (!times[dow]) {
            const existing = DOW_ORDER.map((d) => times[d]).find((t) => t);
            if (existing) onTimes({ ...times, [dow]: existing });
        }
    };
    return <>
        <Field label={T('الأيام (ممكن تختار أكتر من يوم)')}>
            <div className="em-rem-chips">
                {DOW_ORDER.map((dow) => (
                    <button key={dow} type="button" className={days.includes(dow) ? 'em-min-chip is-on' : 'em-min-chip'} onClick={() => toggle(dow)}>{WDAYS()[dow]}</button>
                ))}
            </div>
        </Field>
        {days.map((dow) => (
            <Field key={dow} label={Tf('ميعاد يوم {v0}', { v0: WDAYS()[dow] })}>
                <input type="time" className="em-input em-time" dir="ltr" value={times[dow] ?? ''} onChange={(e) => onTimes({ ...times, [dow]: e.target.value })} />
            </Field>
        ))}
        {days.length > 1 ? <Caption>{T('لو الميعاد مختلف من يوم للتاني، ظبط كل يوم لوحده.')}</Caption> : null}
    </>;
}
function Groups({ data, update, ready, editRequest, onEditHandled }: { data: Data; update: (fn: (d: Data) => Data) => void; ready: boolean; editRequest?: string; onEditHandled?: () => void }) {
    useEffect(() => {
        if (!editRequest) return;
        const g = data.groups.find((x) => x.id === editRequest);
        if (g) { startEdit(g); setTimeout(() => { document.querySelector(`[data-grp="${g.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 60); }
        onEditHandled?.();
    }, [editRequest]);
    const [name, setName] = useState('');
    const [days, setDays] = useState<number[]>([]);
    const [times, setTimes] = useState<Record<number, string>>({});
    const [fee, setFee] = useState('');
    const [scope, setScope] = useState<'each' | 'group'>('each');
    const [online, setOnline] = useState(false);
    const [editId, setEditId] = useState('');
    const [eName, setEName] = useState('');
    const [eDays, setEDays] = useState<number[]>([]);
    const [eTimes, setETimes] = useState<Record<number, string>>({});
    const [eFee, setEFee] = useState('');
    const [eScope, setEScope] = useState<'each' | 'group' | ''>('');
    const [eOnline, setEOnline] = useState(false);
    const [eRem, setERem] = useState(0);
    const valid = (nm: string, ds: number[], ts: Record<number, string>, f: string) => nm.trim() !== '' && ds.length > 0 && ds.every((d) => Boolean(ts[d])) && Number(f) > 0;
    const validEdit = (ds: number[], ts: Record<number, string>) => ds.length > 0 && ds.every((d) => Boolean(ts[d]));
    const add = () => {
        if (!valid(name, days, times, fee)) return;
        const slots = days.map((d) => ({ dow: d, time: times[d] }));
        const sum = slotSummary(slots);
        update((d) => ({ ...d, groups: [...d.groups, { id: uid(), name: name.trim(), day: sum.day, time: sum.time, fee: 0, online, lessonFee: Number(fee), feeScope: scope, priceHistory: [{ from: todayStr(), price: Number(fee), scope }], slots }] }));
        setName(''); setDays([]); setTimes({}); setFee(''); setScope('each'); setOnline(false);
    };
    const startEdit = (g: GroupT) => {
        setEditId(g.id);
        setEName(g.name);
        setEDays(g.slots ? g.slots.map((x) => x.dow) : []);
        setETimes(g.slots ? Object.fromEntries(g.slots.map((x) => [x.dow, x.time])) as Record<number, string> : {});
        setEFee((g.lessonFee ?? 0) > 0 ? String(g.lessonFee) : '');
        setEScope(g.feeScope ?? '');
        setEOnline(g.online ?? false);
        setERem(g.remMin ?? 0);
    };
    const saveEdit = (g: GroupT) => {
        if (!eName.trim()) return;
        const hasSlots = eDays.length > 0;
        // مجموعة من غير أيام مسجلة: الاسم والشهرية بيتعدلوا لوحدهم، والجدول يفضل زي ما هو.
        if (hasSlots && !validEdit(eDays, eTimes)) return;
        const slots = hasSlots ? eDays.map((d) => ({ dow: d, time: eTimes[d] })) : g.slots;
        const sum = hasSlots ? slotSummary(slots ?? []) : { day: g.day, time: g.time };
        update((d) => ({ ...d, groups: d.groups.map((x) => (x.id === g.id ? { ...x, name: eName.trim(), day: sum.day, time: sum.time, fee: g.fee, online: eOnline, remMin: eRem || undefined, slots } : x)).map((x) => { if (x.id !== g.id) return x; const np = eFee === '' ? (g.lessonFee ?? 0) : Number(eFee); const ns = eScope === '' ? g.feeScope : eScope; return np > 0 && (np !== (g.lessonFee ?? 0) || ns !== g.feeScope) ? withPrice(x, np, ns, todayStr()) : x; }) }));
        setEditId('');
    };
    const remove = (id: string) => update((d) => ({ ...d, groups: d.groups.filter((g) => g.id !== id) }));
    return <>
        <Group label={T('ضيف مجموعة')} icon="1f465" heading>
            <Field label={T('اسم المجموعة')}><input className="em-input" value={name} onChange={(e) => setName(e.target.value)} placeholder={T('مثال: تانية ثانوي')} /></Field>
            <DayTimePicker days={days} times={times} onDays={setDays} onTimes={setTimes} />
            <Field label={T('سعر الحصة بالجنيه')}><input className="em-input" dir="ltr" inputMode="numeric" value={fee} onChange={(e) => setFee(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} placeholder="150" /></Field>
            <Field label={T('لو المجموعة فيها أكتر من طالب، السعر ده')}><Seg options={[{ value: 'each', label: T('لكل طالب') }, { value: 'group', label: T('للمجموعة كلها (واحد للكل)') }]} value={scope} onChange={(v) => setScope(v as 'each' | 'group')} /></Field>
            <Field label={T('نوع الحصة')}><Seg options={[{ value: 'off', label: T('حضوري') }, { value: 'on', label: T('أونلاين') }]} value={online ? 'on' : 'off'} onChange={(v) => setOnline(v === 'on')} /></Field>
            <FileButton variant="primary" disabled={!ready || !valid(name, days, times, fee)} onClick={add}>{T('أضف المجموعة')}</FileButton>
        </Group>
        <Group label={Tf('المجموعات ({v0})', { v0: data.groups.length })} icon="1f465" heading>
            {(() => {
                const todo = PRICE_PLAN_LIVE.map((pl) => ({ pl, g: data.groups.find((g) => g.name === pl.name) })).filter((x): x is { pl: typeof PRICE_PLAN[number]; g: GroupT } => Boolean(x.g) && !((x.g as GroupT).lessonFee ?? 0));
                if (todo.length === 0) return null;
                const apply = () => {
                    const msg = todo.map(({ pl, g }) => { const n = heldDates(g, monthStr()).filter((d) => d < todayStr()).length; return Tf('{v0}: {v1}{v2} · حصص بدأت قبل النهارده الشهر ده: {v3}', { v0: pl.name, v1: pl.price, v2: pl.scope ? ' (للمجموعة كلها)' : '', v3: n }); }).join('\n');
                    if (!window.confirm(Tf('السعر ده هيبدأ يتحسب من النهارده ({v0}). الحصص اللي اتسجلت قبل كده مش هتتعاد تسعيرها.\n{v1}\nتكمل؟', { v0: todayStr(), v1: msg }))) return;
                    const back = window.confirm(Tf('تحسب كمان الحصص المسجلة من أول {v0} بنفس السعر؟\nOK = تحسبها · Cancel = سيبها من غير حساب (الأمان).', { v0: monthName(monthStr()) }));
                    const from = back ? `${monthStr()}-01` : todayStr();
                    update((d) => ({ ...d, groups: d.groups.map((g) => { const t = todo.find((x) => x.g.id === g.id); return t && !(g.lessonFee ?? 0) ? withPrice(g, t.pl.price, t.pl.scope, from) : g; }) }));
                };
                return <FileButton variant="primary" disabled={!ready} onClick={apply}>{<>{E('1f4b0')}{Tf('طبّق أسعار الحصة اللي قلتها ({v0} مجموعة)', { v0: todo.length })}</>}</FileButton>;
            })()}
            {data.groups.map((g) => {
                const count = data.students.filter((s) => s.groupId === g.id).length;
                if (editId === g.id) {
                    return <div key={g.id} className="em-rem">
                        <div className="em-rem-name">{g.name}</div>
                        <Field label={T('اسم المجموعة')}><input className="em-input" value={eName} onChange={(e) => setEName(e.target.value)} /></Field>
                        <DayTimePicker days={eDays} times={eTimes} onDays={setEDays} onTimes={setETimes} />
                        <Field label={T('سعر الحصة بالجنيه (سيبها فاضية لو مش عايز تغيرها)')}><input className="em-input" dir="ltr" inputMode="numeric" value={eFee} onChange={(e) => setEFee(e.target.value)} placeholder={(g.lessonFee ?? 0) > 0 ? String(g.lessonFee) : T('مش مسجل')} /></Field>
                        {g.fee > 0 && !(g.lessonFee && g.lessonFee > 0) ? <Caption>{Tf('فيه مبلغ قديم متسجل ({v0}) محفوظ ومش بيتحسب. اكتب سعر الحصة فوق.', { v0: pounds(g.fee) })}</Caption> : null}
                        <Field label={T('السعر ده')}><Seg options={[{ value: 'each', label: T('لكل طالب') }, { value: 'group', label: T('للمجموعة كلها (واحد للكل)') }]} value={eScope} onChange={(v) => setEScope(v as 'each' | 'group')} /></Field>
                        <Field label={T('تنبيه قبل الحصة')}><Seg options={[{ value: '0', label: T('من غير') }, { value: '10', label: '10' }, { value: '20', label: '20' }, { value: '30', label: '30' }, { value: '60', label: '60' }]} value={String(eRem)} onChange={(v) => setERem(Number(v))} /></Field>
                        <Caption>{T('بالدقايق قبل كل حصة من حصص المجموعة دي. حصص المدرسة بتنبه قبلها بـ ٥ دقايق.')}</Caption>
                        <Field label={T('نوع الحصة')}><Seg options={[{ value: 'off', label: T('حضوري') }, { value: 'on', label: T('أونلاين') }]} value={eOnline ? 'on' : 'off'} onChange={(v) => setEOnline(v === 'on')} /></Field>
                        <div className="em-rem-chips">
                            <FileButton variant="primary" disabled={!ready || !eName.trim() || (eDays.length > 0 && !validEdit(eDays, eTimes))} onClick={() => saveEdit(g)}>{T('احفظ التعديل')}</FileButton>
                            <FileButton variant="ghost" onClick={() => setEditId('')}>{T('إلغاء')}</FileButton>
                        </div>
                    </div>;
                }
                return <div key={g.id} data-grp={g.id}><Item title={g.name} sub={<>{slotLine(g)}{feeLine(g, count)} · {Tf('{v0} طالب', { v0: count })}{g.online ? T(' · أونلاين') : ''}</>}>
                    <button type="button" className="em-ghost" disabled={!ready} onClick={() => startEdit(g)}>{T('تعديل')}</button>
                    <button type="button" className="em-ghost" disabled={!ready} onClick={() => remove(g.id)}>{T('حذف')}</button>
                </Item></div>;
            })}
        </Group>
    </>;
}

function HomeworkGrades({ data, update, ready }: { data: Data; update: (fn: (d: Data) => Data) => void; ready: boolean }) {
    const [gGroup, setGGroup] = useState(data.groups[0]?.id ?? '');
    const [gStudent, setGStudent] = useState('');
    const [gExam, setGExam] = useState('');
    const [gScore, setGScore] = useState('');
    const [gOutOf, setGOutOf] = useState('');
    const gradeStudents = data.students.filter((s) => s.groupId === gGroup);
    const addGrade = () => {
        const exam = gExam.trim();
        const score = Number(gScore);
        const outOf = Number(gOutOf);
        const sid = gStudent || gradeStudents[0]?.id || '';
        if (!exam || !sid || !outOf) return;
        update((d) => ({ ...d, grades: [...d.grades, { id: uid(), studentId: sid, exam, score, outOf }] }));
        setGExam(''); setGScore(''); setGOutOf('');
    };
    return <>
        <Group label={T('سجل درجة')} icon="1f3c5" heading>
            {data.groups.length === 0 ? <Caption>{T('ضيف مجموعة الأول.')}</Caption> : <>
                <Field label={T('المجموعة')}><Seg options={data.groups.map((g) => ({ value: g.id, label: g.name }))} value={gGroup} onChange={(v) => { setGGroup(v); setGStudent(''); }} /></Field>
                {gradeStudents.length === 0 ? <Caption>{T('المجموعة دي لسه مفيهاش طلبة.')}</Caption> : <>
                    <Field label={T('الطالب')}><Seg options={gradeStudents.map((s) => ({ value: s.id, label: s.name }))} value={gStudent || gradeStudents[0].id} onChange={setGStudent} /></Field>
                    <Field label={T('اسم الاختبار')}><input className="em-input" value={gExam} onChange={(e) => setGExam(e.target.value)} placeholder={T('مثال: اختبار Lektion 7')} /></Field>
                    <div className="em-two">
                        <Field label={T('الدرجة')}><input className="em-input" dir="ltr" inputMode="numeric" value={gScore} onChange={(e) => setGScore(e.target.value)} placeholder="18" /></Field>
                        <Field label={T('من')}><input className="em-input" dir="ltr" inputMode="numeric" value={gOutOf} onChange={(e) => setGOutOf(e.target.value)} placeholder="20" /></Field>
                    </div>
                    <FileButton variant="primary" disabled={!ready || !gExam.trim() || !Number(gOutOf)} onClick={addGrade}>{E('1f4dd')}{T('سجل الدرجة')}</FileButton>
                </>}
            </>}
        </Group>
        <Group label={Tf('آخر الدرجات ({v0})', { v0: data.grades.length })} heading>
            {data.grades.length === 0 ? <Caption>{T('لسه مفيش درجات.')}</Caption> : [...data.grades].reverse().map((g) => {
                const s = studentOf(data, g.studentId);
                if (!s) return null;
                return <Item key={g.id} title={s.name} sub={<>{g.exam} · {groupOf(data, s.groupId)?.name ?? ''}</>}>
                    <span className="em-chip"><bdi>{`${g.score}/${g.outOf}`}</bdi></span>
                </Item>;
            })}
        </Group>
    </>;
}

type DueRow = { n: number; unpaid: number; due: number | null; kind: 'each' | 'legacy' | 'group' | 'none'; pre: number; unit: number | null; before: boolean; parts: { price: number; count: number }[]; recon?: number };
type GroupDue = { parts: { price: number; count: number }[]; group: GroupT; held: number; unpaidHeld: number; pre: number; total: number; allPaid: boolean; paidAmount: number; legacyPaid: number };
// الحساب: كل حصة اتسجلت «بدأت» بتتحسب كاملة، بسعر يوم الحصة. لكل طالب = كل طالب في المجموعة عليه سعرها. للمجموعة كلها = سعرها مرة واحدة (إجمالي من غير توزيع). الملغية مش بتتحسب.
// حصص قبل تاريخ بداية السعر (pre) مش بتتحسب. شهر قبل بداية الحساب بالحصة بيفضل زي ما كان (شهرية قديمة محفوظة).
function computeDues(data: Data, month: string): { rows: Record<string, DueRow>; groups: GroupDue[] } {
    const rows: Record<string, DueRow> = {};
    const groups: GroupDue[] = [];
    data.groups.forEach((g) => {
        const dates = heldDates(g, month);
        const dueDates = heldUnpaidDates(g, month);
        const studs = data.students.filter((st) => st.groupId === g.id);
        const ents = priceEntries(g);
        const scope = ents.length ? ents[ents.length - 1].scope : undefined;
        const started = ents.length > 0 && month >= ents[0].from.slice(0, 7);
        const scopeOk = studs.length < 2 || !!scope;
        if (started && scopeOk && scope === 'group' && studs.length >= 2) {
            const heldS = dates;
            const priced = dueDates.filter((d) => priceAt(g, d) !== null);
            const total = priced.reduce((t, d) => t + (priceAt(g, d) as number), 0);
            const gp = (data.groupPayments ?? []).find((x) => x.groupId === g.id && x.month === month && x.paid);
            const legacyPaid = studs.filter((st) => data.payments.find((pp) => pp.studentId === st.id && pp.month === month)?.paid).length;
            const gp2 = priced.map((d) => priceAt(g, d) as number);
            groups.push({ parts: [...new Set(gp2)].map((price) => ({ price, count: gp2.filter((x) => x === price).length })), group: g, held: heldS.filter((d) => priceAt(g, d) !== null).length, unpaidHeld: dueDates.length, pre: heldS.length - heldS.filter((d) => priceAt(g, d) !== null).length, total, allPaid: !!gp, paidAmount: gp ? (gp.amount ?? total) : 0, legacyPaid });
            studs.forEach((st) => { rows[st.id] = { n: dates.length, unpaid: dueDates.length, due: null, kind: 'group', pre: 0, unit: null, before: false, parts: [] }; });
        } else {
            studs.forEach((st) => {
                const att = dates;
                const pr = att.filter((d) => priceAt(g, d) !== null);
                if (started && scopeOk) {
                    const lp = data.payments.find((pp) => pp.studentId === st.id && pp.month === month);
                    const recon = lp && lp.amount > 0 && lp.paidDue === undefined ? lp.amount : undefined;
                    const prices = dueDates.filter((d) => priceAt(g, d) !== null).map((d) => priceAt(g, d) as number);
                    rows[st.id] = { n: att.length, unpaid: dueDates.length, due: prices.reduce((t, x) => t + x, 0), kind: 'each', pre: att.length - pr.length, unit: pr.length && pr.every((x) => priceAt(g, x) === priceAt(g, pr[0])) ? (priceAt(g, pr[0]) as number) : null, before: false, parts: [...new Set(prices)].map((price) => ({ price, count: prices.filter((x) => x === price).length })) , recon};
                    return;
                }
                const p = data.payments.find((pp) => pp.studentId === st.id && pp.month === month);
                const bef = ents.length > 0 && !started;
                rows[st.id] = p && p.amount > 0 ? { n: att.length, unpaid: dueDates.length, due: p.amount, kind: 'legacy', pre: 0, unit: null, before: bef, parts: [] } : { n: att.length, unpaid: dueDates.length, due: null, kind: 'none', pre: 0, unit: null, before: bef, parts: [] };
            });
        }
    });
    return { rows, groups };
}

function Payments({ data, update, ready }: { data: Data; update: (fn: (d: Data) => Data) => void; ready: boolean }) {
    const months = [...new Set(data.payments.map((p) => p.month))].sort();
    const [month, setMonth] = useState(months[months.length - 1] ?? monthStr());
    const dues = computeDues(data, month);
    const rows = data.students.map((s) => {
        const g = groupOf(data, s.groupId);
        const p = data.payments.find((pp) => pp.studentId === s.id && pp.month === month);
        return { student: s, group: g, payment: p, d: dues.rows[s.id] ?? { n: 0, unpaid: 0, due: null, kind: 'none' as const } };
    });
    const fullyPaid = (r: { payment?: Payment; d: DueRow }) => Boolean(r.payment?.paid && (r.payment.paidDue ?? r.d.due ?? 0) >= (r.d.due ?? 0));
    const visibleRows = rows.filter((r) => r.d.recon !== undefined || (r.d.kind !== 'group' && r.d.unpaid > 0 && !fullyPaid(r)));
    const visibleGroupDues = dues.groups.filter((x) => x.unpaidHeld > 0 && x.total > 0 && x.total - x.paidAmount > 0);
    const colOf = (r: { payment?: Payment; d: DueRow }) => (r.payment?.paid && r.d.kind !== 'group' && r.d.recon === undefined ? Math.min(r.d.due ?? 0, r.payment.paidDue ?? (r.d.due ?? 0)) : 0);
    const collected = rows.reduce((t, r) => t + colOf(r), 0) + dues.groups.reduce((t, x) => t + Math.min(x.paidAmount, x.total), 0);
    const remaining = rows.filter((r) => r.d.kind !== 'group' && r.d.recon === undefined).reduce((t, r) => t + Math.max(0, (r.d.due ?? 0) - colOf(r)), 0) + dues.groups.reduce((t, x) => t + Math.max(0, x.total - x.paidAmount), 0);
    const unpriced = rows.filter((r) => r.d.kind === 'none').length;
    const unmatchedCards = [...new Set(Object.entries(HELD_STATE).filter(([k, v]) => v?.st === 'done' && !groupForCard(k.split('|')[1] ?? '', data.groups, data.students)).map(([k]) => k.split('|')[1]))].map((n) => ({ name: n, count: Object.entries(HELD_STATE).filter(([k, v]) => v?.st === 'done' && k.split('|')[1] === n && k.split('|')[0].startsWith(month)).length })).filter((x) => x.count > 0);
    const reconN = rows.filter((r) => r.d.recon !== undefined).length;
    const unknown = unpriced + reconN;
    const resolveRecon = (studentId: string) => {
        const r = rows.find((x) => x.student.id === studentId);
        if (!r || r.d.recon === undefined) return;
        if (!window.confirm(Tf('المبلغ القديم ({v0}) مش هيتخصم من الحصص. هتتحسب الحصص ({v1}) كأنها لسه ما اتدفعتش.\nلو المبلغ القديم دفع منها، ده ممكن يخليك تحسب نفس الفلوس مرتين.\nتكمل؟ (تقدر ترجع من «تراجع عن التسوية»)', { v0: pounds(r.d.recon), v1: pounds(r.d.due ?? 0) }))) return;
        update((d) => ({ ...d, payments: d.payments.map((pp) => (pp.studentId === studentId && pp.month === month && pp.paidDue === undefined ? { ...pp, reconPrevPaid: pp.paid, reconDone: true, paid: false, paidDue: 0 } : pp)) }));
    };
    const undoRecon = (studentId: string) => {
        if (!window.confirm(T('ترجع الصف لحالة «محتاج مراجعة»؟ مفيش مبلغ نهائي هيتحسب.'))) return;
        update((d) => ({ ...d, payments: d.payments.map((pp) => (pp.studentId === studentId && pp.month === month && pp.reconDone ? { ...pp, paid: pp.reconPrevPaid ?? false, paidDue: undefined, reconDone: false, reconPrevPaid: undefined } : pp)) }));
    };
    const allUnpriced = rows.length > 0 && unpriced === rows.length;
    const setGroupPaid = (groupId: string, paid: boolean) => update((d) => {
        const gps = d.groupPayments ?? [];
        const ex = gps.find((x) => x.groupId === groupId && x.month === month);
        const amount = paid ? (dues.groups.find((x) => x.group.id === groupId)?.total ?? 0) : undefined;
        return { ...d, groupPayments: ex ? gps.map((x) => (x.id === ex.id ? { ...x, paid, amount } : x)) : [...gps, { id: uid(), groupId, month, paid, amount }] };
    });
    const setPaid = (studentId: string, paid: boolean) => update((d) => {
        const existingP = d.payments.find((pp) => pp.studentId === studentId && pp.month === month);
        const snap = paid && dues.rows[studentId]?.kind === 'each' ? dues.rows[studentId].due ?? 0 : undefined;
        if (existingP) return { ...d, payments: d.payments.map((pp) => pp.id === existingP.id ? { ...pp, paid, paidDue: snap } : pp) };
        return { ...d, payments: [...d.payments, { id: uid(), studentId, month, amount: 0, paid, paidDue: snap }] };
    });
    return <>
        <Group label={T('مدفوعات الشهر')} icon="1f4b3" heading>
            <Field label={T('الشهر')}><input className="em-input" dir="ltr" type="month" value={month} onChange={(e) => { if (e.target.value) setMonth(e.target.value); }} /></Field>
            <div className="em-stats">
                <Stat num={allUnpriced ? '—' : <bdi>{pounds(collected)}</bdi>} label={allUnpriced ? T('اتحصلت (السعر غير محدد)') : T('اتحصلت')} />
                <Stat num={allUnpriced || (remaining === 0 && unknown > 0) ? T('غير محسوبة') : <bdi>{pounds(remaining)}</bdi>} label={allUnpriced ? T('لسه مطلوبة (السعر غير محدد)') : unknown ? Tf('لسه مطلوبة{v0}: {v1}{v2}{v3}', { v0: remaining > 0 ? ' (ناقصة)' : '', v1: unpriced ? `${unpriced} من غير سعر` : '', v2: unpriced && reconN ? ' · ' : '', v3: reconN ? `${reconN} محتاج مراجعة` : '' }) : T('لسه مطلوبة')} />
            </div>
            <Caption>{T('القايمة دي بتظهر بس الحصص اللي بدأت ولسه متسجلتش مدفوعة — اللي اتدفع بيختفي من هنا ويفضل محفوظ في «التقرير والنسخ».')}</Caption>
            {unmatchedCards.map((u) => <Callout key={u.name} title={T('كارت مش مربوط بمجموعة')}>كارت «{u.name}»: {u.count} حصة بدأت الشهر ده ومش متحسبة، لأن الاسم مش مطابق لمجموعة. قولي هو أنهي مجموعة وأربطه.</Callout>)}
            {visibleGroupDues.map((x) => <Item key={x.group.id} title={Tf('{v0} (سعر للمجموعة كلها)', { v0: x.group.name })} sub={<><bdi>{x.held + x.pre}</bdi> حصة بدأت · {x.parts.length ? <>{T('محسوبة')}<bdi>{x.held}</bdi> حصة، {unitWords(x.parts)} · الإجمالي <bdi>{pounds(x.total)}</bdi> <Eq parts={x.parts} total={x.total} /></> : T('لسه مفيش حصة محسوبة')} في {monthName(month)} · إجمالي المجموعة، من غير توزيع على الطلبة{x.pre > 0 ? <>{T('· مستبعدة')}<bdi>{x.pre}</bdi>{T('(قبل بدء الحساب بالحصة)')}</> : null}{x.allPaid && x.total > x.paidAmount ? <> · اتدفع {pounds(x.paidAmount)} وزادت بعده {pounds(x.total - x.paidAmount)}</> : null}{x.legacyPaid > 0 ? <> · في سجلات دفع قديمة للطلبة ({x.legacyPaid}) محفوظة لوحدها ومش محسوبة هنا</> : null}</>}>
                <Seg options={[{ value: 'y', label: T('المجموعة دفعت') }, { value: 'n', label: T('لسه') }]} value={x.allPaid ? 'y' : 'n'} disabled={!ready || x.total === 0} onChange={(v) => setGroupPaid(x.group.id, v === 'y')} />
            </Item>)}
            {data.students.length === 0 ? <Caption>{T('ضيف طلبة الأول.')}</Caption> : visibleRows.length === 0 && visibleGroupDues.length === 0 ? <Caption>{T('مفيش حصص متاخدة ولسه متسجلتش مدفوعة في الشهر ده ✅')}</Caption> : visibleRows.map((r) => (
                <Item key={r.student.id} title={r.student.name} sub={<>{r.group?.name ?? T('من غير مجموعة')} · {r.d.kind === 'each' ? <>{T('بدأت')}<bdi>{r.d.n}</bdi>{T('حصة · محسوبة')}<bdi>{r.d.parts.reduce((t, x) => t + x.count, 0)}</bdi>{T(' حصة')}{r.d.parts.length ? <>{T('، ')}{unitWords(r.d.parts)} · {r.d.recon !== undefined ? T('قيمة الحصص قبل تسوية المبلغ القديم') : T('المطلوب')} <bdi>{pounds(r.d.due ?? 0)}</bdi> <Eq parts={r.d.parts} total={r.d.due ?? 0} /></> : T(' · لسه مفيش حصة محسوبة')}{r.payment && r.payment.amount > 0 && r.payment.paidDue === undefined ? <>{T('· مبلغ شهري قديم متسجل للشهر ده')}<bdi>{pounds(r.payment.amount)}</bdi>{r.payment.paid ? T(' (اتدفع)') : ''}{T(' · راجعه تحت، مفيش مبلغ نهائي')}</> : null}{r.d.pre > 0 ? <>{T('· مستبعدة')}<bdi>{r.d.pre}</bdi>{T('(قبل بدء الحساب بالحصة)')}</> : null}{r.payment?.paid && (r.payment.paidDue ?? r.d.due ?? 0) < (r.d.due ?? 0) ? <>{Tf(' · اتدفع {v0} وزادت بعده {v1}', { v0: pounds(r.payment.paidDue ?? 0), v1: pounds((r.d.due ?? 0) - (r.payment.paidDue ?? 0)) })}</> : null}</> : r.d.kind === 'group' ? <>{T('بدأت')}<bdi>{r.d.n}</bdi>{T('حصة · محسوبة ضمن إجمالي المجموعة')}</> : r.d.kind === 'legacy' ? <><bdi>{pounds(r.d.due ?? 0)}</bdi> {r.d.before ? T('· شهر قبل حساب الحصص: المبلغ الشهري القديم محفوظ زي ما هو، مش بالحصة') : T('(شهرية قديمة محفوظة)')}</> : r.d.before ? <>{T('قبل بدء الحساب بالحصة · مفيش مبلغ متسجل للشهر ده')}</> : (r.group && priceEntries(r.group).length > 0) ? <>{T('السعر محدد، اختار: لكل طالب ولا للمجموعة كلها')}</> : <bdi>{T('السعر غير محدد')}</bdi>}</>}>
                    {r.d.kind === 'group'
                        ? (r.payment?.paid ? <span className="em-chip">{T('سجل قديم: دفع')}</span> : null)
                        : r.d.recon !== undefined
                            ? <div><Callout title={T('محتاج مراجعة')}>{T('متسجل مبلغ شهري قديم')}<bdi>{pounds(r.d.recon)}</bdi>{r.payment?.paid ? T(' (اتدفع)') : ''} لنفس الشهر اللي بقى بالحصة. مش معروف لو المبلغ ده دفع الحصص دي ولا لا، فمفيش مبلغ نهائي مطلوب ولا مدفوع هنا.</Callout><FileButton variant="ghost" disabled={!ready} onClick={() => resolveRecon(r.student.id)}>{T('احسب الحصص لوحدها (المبلغ القديم مش هيتخصم)')}</FileButton></div>
                            : r.payment?.reconDone && !r.payment.paid
                            ? <div><Caption>{T('اتحسبت الحصص لوحدها، والمبلغ القديم')}<bdi>{pounds(r.payment.amount)}</bdi>{T('محفوظ ومش متخصم.')}</Caption><Seg options={[{ value: 'y', label: T('دفع') }, { value: 'n', label: T('لسه') }]} value="n" disabled={!ready} onChange={(v) => setPaid(r.student.id, v === 'y')} /><FileButton variant="ghost" disabled={!ready} onClick={() => undoRecon(r.student.id)}>{T('تراجع عن التسوية')}</FileButton></div>
                            : <Seg options={[{ value: 'y', label: T('دفع') }, { value: 'n', label: T('لسه') }]} value={r.payment?.paid ? 'y' : 'n'} disabled={!ready} onChange={(v) => setPaid(r.student.id, v === 'y')} />}
                </Item>
            ))}
        </Group>
    </>;
}

type ReportRow = { name: string; count: number; collected: number; expected: number; att: string };
type ReportData = { rows: ReportRow[]; totalCollected: number; totalExpected: number; unpaid: { name: string; group: string; amount: number }[] };

function buildReportData(data: Data, month: string): ReportData {
    const rows: ReportRow[] = [];
    const unpaid: ReportData['unpaid'] = [];
    let totalCollected = 0;
    let totalExpected = 0;
    const { rows: dueRows, groups: groupDues } = computeDues(data, month);
    data.groups.forEach((g) => {
        const students = data.students.filter((s) => s.groupId === g.id);
        if (students.length === 0) return;
        let collected = 0;
        let expected = 0;
        let reconCount = 0;
        students.forEach((s) => {
            const p = data.payments.find((pp) => pp.studentId === s.id && pp.month === month);
            const dr = dueRows[s.id];
            const amount = dr?.due ?? 0;
            if (dr?.kind === 'group') return;
            if (dr?.recon !== undefined) { reconCount += 1; return; }
            expected += amount;
            if (p?.paid) { const col = Math.min(amount, p.paidDue ?? amount); collected += col; if (amount > col) unpaid.push({ name: s.name, group: g.name, amount: amount - col }); }
            else unpaid.push({ name: s.name, group: g.name, amount });
        });
        const gd = groupDues.find((x) => x.group.id === g.id);
        if (gd) { expected += gd.total; collected += Math.min(gd.paidAmount, gd.total); if (gd.total > gd.paidAmount) unpaid.push({ name: Tf('{v0} (إجمالي المجموعة)', { v0: g.name }), group: g.name, amount: gd.total - gd.paidAmount }); }
        const held = heldDates(g, month).length;
        const att = (held ? Tf('{v0} حصة بدأت', { v0: held }) : T('مفيش حصص بدأت')) + (reconCount ? Tf(' · {v0} محتاج مراجعة (مبلغ قديم لنفس الشهر)', { v0: reconCount }) : '');
        rows.push({ name: g.name, count: students.length, collected, expected, att });
        totalCollected += collected;
        totalExpected += expected;
    });
    return { rows, totalCollected, totalExpected, unpaid };
}

function buildReport(data: Data, month: string): string {
    const r = buildReportData(data, month);
    const lines: string[] = [];
    lines.push(`تقرير شهر ${monthName(month)} — Herr Emad Rashad — ${BRAND_PHONE}`);
    lines.push('');
    r.rows.forEach((row) => lines.push(`◾ ${row.name} (${row.count} طالب): ${row.expected === 0 ? 'السعر غير محدد' : `اتحصل ${row.collected} من ${row.expected} جنيه`} — ${row.att}`));
    lines.push('');
    lines.push(r.totalExpected === 0 ? T('الإجمالي: السعر غير محدد لأي مجموعة لسه') : `الإجمالي: اتحصل ${r.totalCollected} من ${r.totalExpected} جنيه — المتبقي ${r.totalExpected - r.totalCollected} جنيه`);
    if (r.unpaid.length) {
        lines.push('');
        lines.push(T('اللي لسه ما دفعش:'));
        r.unpaid.forEach((u) => lines.push(`- ${u.name} (${u.group}): ${u.amount} جنيه`));
    }
    return lines.join('\n');
}

function ReportBackup({ data, update, ready }: { data: Data; update: (fn: (d: Data) => Data) => void; ready: boolean }) {
    const months = [...new Set(data.payments.map((p) => p.month))].sort();
    const [month, setMonth] = useState(months[months.length - 1] ?? monthStr());
    const reportText = buildReport(data, month);
    const exportText = JSON.stringify({ v: 1, ...data, reports: loadReports() });
    const [restoreText, setRestoreText] = useState('');
    const [status, setStatus] = useState('');
    const [pending, setPending] = useState<Data | null>(null);
    const [pendingReports, setPendingReports] = useState<Record<string, ReportDraft> | null>(null);
    const tryRestore = () => {
        setStatus('');
        try {
            const parsed = JSON.parse(restoreText);
            const candidate = parsed && typeof parsed === 'object' ? parsed as Partial<Data> : null;
            const keys: (keyof Data)[] = ['students', 'groups', 'sessions', 'homework', 'grades', 'payments'];
            if (!candidate || !keys.every((k) => Array.isArray(candidate[k]))) {
                setStatus(T('النص ده مش نسخة احتياطية سليمة من البرنامج.'));
                setPending(null);
                return;
            }
            const rp = (parsed as { reports?: unknown }).reports;
            setPendingReports(rp && typeof rp === 'object' && !Array.isArray(rp) ? rp as Record<string, ReportDraft> : null);
            setPending({
                students: (candidate.students as Partial<Student>[]).map((s) => ({ ...s }) as Student),
                groups: candidate.groups as GroupT[],
                sessions: candidate.sessions as Session[],
                homework: candidate.homework as Homework[],
                grades: candidate.grades as Grade[],
                payments: candidate.payments as Payment[],
                groupPayments: Array.isArray(candidate.groupPayments) ? candidate.groupPayments as GroupPayment[] : [],
            });
        } catch {
            setStatus(T('النص ده مش نسخة احتياطية سليمة من البرنامج.'));
            setPending(null);
        }
    };
    const confirmRestore = () => {
        if (!pending) return;
        update(() => pending);
        if (pendingReports) saveReports(pendingReports);
        setPendingReports(null);
        setPending(null);
        setRestoreText('');
        setStatus(T('اترجعت النسخة الاحتياطية بنجاح.'));
    };
    const rd = buildReportData(data, month);
    return <>
        <Group label={T('التقرير الشهري')} icon="1f4ca" heading>
            <Field label={T('الشهر')}><input className="em-input" dir="ltr" type="month" value={month} onChange={(e) => { if (e.target.value) setMonth(e.target.value); }} /></Field>
            <div className="em-stats">
                <Stat num={<bdi>{pounds(rd.totalCollected)}</bdi>} label={Tf('اتحصل من {v0}', { v0: pounds(rd.totalExpected) })} />
                <Stat num={<bdi>{pounds(rd.totalExpected - rd.totalCollected)}</bdi>} label={T('متبقي لسه يتحصل')} />
            </div>
            {rd.rows.map((row) => (
                <Item key={row.name} title={row.name} sub={Tf('{v0} طالب · {v1}', { v0: row.count, v1: row.att })}>
                    <span className={row.collected >= row.expected ? 'em-chip em-chip-ok' : 'em-chip em-chip-bad'}><bdi>{`${row.collected}/${row.expected}`}</bdi>{T('جنيه')}</span>
                </Item>
            ))}
            {rd.unpaid.length > 0 ? <Group label={T('اللي لسه ما دفعش')}>
                {rd.unpaid.map((u) => (
                    <Item key={u.name} title={u.name} sub={u.group}>
                        <span className="em-chip em-chip-bad"><bdi>{pounds(u.amount)}</bdi></span>
                    </Item>
                ))}
            </Group> : null}
            <CopyButton text={reportText} label={T('انسخ التقرير')} variant="primary" />
            <Caption>{T('نص التقرير الجاهز للنسخ:')}</Caption>
            <textarea className="em-report" readOnly value={reportText} rows={5} />
            <Caption>{T('ابعته لنفسك على واتساب أو اطبعه.')}</Caption>
        </Group>
        <Group label={T('النسخة الاحتياطية')} icon="1f4be" heading>
            <Caption>{T('دي كل بيانات البرنامج في نص واحد. انسخها واحتفظ بيها في مكان آمن (رسالة لنفسك على واتساب مثلًا)، وارجعها في أي وقت من تحت.')}</Caption>
            <textarea className="em-report em-code" readOnly value={exportText} rows={6} dir="ltr" />
            <CopyButton text={exportText} label={T('انسخ النسخة الاحتياطية')} variant="primary" />
        </Group>
        <Group label={T('استرجاع نسخة')} icon="267b" heading>
            <Field label={T('الصق النسخة الاحتياطية هنا')}><textarea className="em-report em-code" dir="ltr" rows={5} value={restoreText} onChange={(e) => { setRestoreText(e.target.value); setPending(null); setStatus(''); }} placeholder='{"v":1,"students":...}' /></Field>
            {pending ? <>
                <Callout title={T('تأكيد الاسترجاع')} tone="warning">هيستبدل كل البيانات الحالية: {pending.students.length} طالب، {pending.groups.length} مجموعات، {pending.payments.length} عملية دفع. دوس تأكيد عشان يتم الاسترجاع.</Callout>
                <FileButton variant="primary" disabled={!ready} onClick={confirmRestore}>{T('تأكيد الاسترجاع')}</FileButton>
            </> : <FileButton variant="secondary" disabled={!ready || !restoreText.trim()} onClick={tryRestore}>{T('راجع النسخة')}</FileButton>}
            {status ? <Caption>{status}</Caption> : null}
        </Group>
    </>;
}

const WDAYS_L: Record<Lang, string[]> = {
    ar: ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
    en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    de: ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'],
};
const WDAYS = () => WDAYS_L[getLang()];

// ---- حصص النهاردة + تذكيرات ----
const toArDigits = (n: number | string) => digits(n);
function inWords(mins: number): string {
    const lang = getLang();
    const h = Math.round(mins / 60);
    if (lang === 'en') return mins < 60 ? `in ${mins} min` : `in ${h} hour${h === 1 ? '' : 's'}`;
    if (lang === 'de') return mins < 60 ? `in ${mins} Min.` : `in ${h} Std.`;
    if (mins < 60) return Tf('بعد {v0} دقيقة', { v0: toArDigits(mins) });
    if (h === 1) return 'بعد ساعة';
    if (h === 2) return 'بعد ساعتين';
    if (h <= 10) return Tf('بعد {v0} ساعات', { v0: toArDigits(h) });
    return Tf('بعد {v0} ساعة', { v0: toArDigits(h) });
}
// مواعيد حصص إيماد الحقيقية — بتتجاب مشفرة من السيرفر بعد فتح التطبيق بكود الدخول،
// ومبتتخزنش جوه ملفات التطبيق نفسها.
type RealSession = { d: string; name: string; start: number; end: number; online?: boolean };
type Schedule = { updated: string; coveredUntil: string; lastDate: string; sessions: RealSession[] };
// نسخة المواعيد المحفوظة جوه التطبيق نفسه — بتشتغل أوفلاين، وبتتحدث من السيرفر أول ما يبقى فيه نت.
const BUNDLED_SCHEDULE = bundledScheduleJson as Schedule;
function cairoNow(): { date: string; mins: number } {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    return { date: `${get('year')}-${get('month')}-${get('day')}`, mins: (Number(get('hour')) % 24) * 60 + Number(get('minute')) };
}
function fmtTime(mins: number): string {
    const h24 = Math.floor(mins / 60);
    const m = mins % 60;
    const lang = getLang();
    const mmPad = String(m).padStart(2, '0');
    if (lang === 'de') return `${h24}:${mmPad} Uhr`;
    if (lang === 'en') { const h12 = h24 % 12 === 0 ? 12 : h24 % 12; return `${h12}${m ? ':' + mmPad : ''} ${h24 < 12 ? 'AM' : 'PM'}`; }
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const mm = m ? `:${toArDigits(mmPad)}` : '';
    const period = h24 < 12 ? T('صباحًا') : h24 === 12 ? T('ظهرًا') : h24 < 17 ? T('عصرًا') : T('مساءً');
    return `${toArDigits(h12)}${mm} ${period}`;
}
function ScheduleRefresh() {
    return <Caption>{T('لو ميعاد اتغير أو اتلغى، ابعتلي «حدّث مواعيدي» في شات واتساب وأنا أظبطها هنا. التحديث بيوصل للتطبيق أول ما يبقى فيه نت — من غير نت بيفضل آخر تسجيل محفوظ زي ما هو.')}</Caption>;
}
// عرض تاريخ التحديث بصيغة عربية مقروءة — مش نص ISO خام بيكسر اتجاه السطر.
function fmtUpdated(iso: string): string {
    const d = iso.slice(0, 10);
    const hh = Number(iso.slice(11, 13));
    const mm = Number(iso.slice(14, 16));
    if (Number.isNaN(hh) || Number.isNaN(mm)) return dayName(d);
    return `${dayName(d)}، ${fmtTime(hh * 60 + mm)}`;
}
function TodaySessions({ schedule, groups, students, state, setState }: { schedule: Schedule | null; groups: GroupT[]; students: Student[]; state: SessionStateMap; setState: (v: SessionStateMap | ((p: SessionStateMap) => SessionStateMap)) => void }) {
    const [now, setNow] = useState(() => cairoNow());
    const [openKey, setOpenKey] = useState<string | null>(null);
    useEffect(() => {
        const t = setInterval(() => setNow(cairoNow()), 30000);
        return () => clearInterval(t);
    }, []);
    if (!schedule) {
        return <Group label={T('حصص النهاردة')} icon="23f0" heading>
            <Caption>{T('بنجهز مواعيدك من التقويم… لو الرسالة دي فضلت، ابعتلي في الشات.')}</Caption>
        </Group>;
    }
    const stale = now.date > schedule.lastDate;
    const todays = stale ? [] : schedule.sessions.filter((s) => s.d === now.date).sort((a, b) => a.start - b.start);
    return <Group label={T('حصص النهاردة')} icon="23f0" heading>
        {stale
            ? <Caption>{Tf('تسجيل المواعيد المعروض هنا خلص في {v0} — ابعتلي في الشات عشان نسجل الفترة الجديدة.', { v0: dayName(schedule.coveredUntil) })}</Caption>
            : todays.length === 0
                ? <Caption>{T('مفيش حصص متسجلة النهاردة في جدولك.')}</Caption>
                : todays.map((s) => {
                    const key = sessionKey(s);
                    const st = state[key];
                    let chip: React.ReactNode = null;
                    if (now.mins >= s.start && now.mins < s.end) chip = <span className="em-chip">{T('ميعادها دلوقتي')}</span>;
                    else if (now.mins < s.start) chip = <span className="em-chip">{inWords(s.start - now.mins)}</span>;
                    else chip = <span className="em-chip">{T('ميعادها عدّى')}</span>;
                    const status = st?.st === 'running' ? <span className="em-chip">{T('شغالة دلوقتي')}</span> : st?.st === 'cancelled' ? <span className="em-chip em-chip-bad">{T('اتلغت')}{E('274c')}</span>
                        : st?.st === 'done' ? <span className={st.paid ? 'em-chip em-chip-ok' : 'em-chip'}>{st.paid ? <>{T('بدأت')}{E('2705')} · {T('اتدفعت')}</> : <>{T('بدأت')}{E('2705')} · {T('لسه متسجلتش مدفوعة')}</>}</span> : null;
                    const open = openKey === key;
                    const setSt = (patch: { st?: 'done' | 'cancelled' | 'running'; paid?: boolean }) => setState((p) => ({ ...p, [key]: { ...p[key], ...patch } }));
                    const clear = () => setState((p) => { const n = { ...p }; delete n[key]; return n; });
                    const started = now.mins >= s.start;
                    const goReport = () => {
                        const nm = (v: string) => v.replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
                        const hits = groups.filter((x) => nm(x.name) === nm(s.name));
                        const g = hits.length === 1 ? hits[0] : undefined;
                        try { localStorage.setItem(REPORT_LAST_KEY, JSON.stringify({ groupId: g?.id ?? '', studentId: '', date: s.d, time: fmtTime(s.start), cardName: s.name, needGroup: !g })); } catch { /* non-fatal */ }
                    };
                    return <div key={key} className="em-block">
                        <div role="button" tabIndex={0} aria-expanded={open} style={{ cursor: 'pointer' }} onClick={() => setOpenKey(open ? null : key)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpenKey(open ? null : key); } }}>
                            <Item title={s.name} sub={<><bdi>{`${fmtTime(s.start)} - ${fmtTime(s.end)}`}</bdi>{(groupForCard(s.name, groups, students)?.online ?? s.online) ? T(' · أونلاين') : ''}</>}>{status ?? chip}</Item>
                        </div>
                        {open ? <div className="em-actions" role="group" aria-label={Tf('إجراءات حصة {v0}', { v0: s.name })}>
                            {st?.st === undefined && started ? <button type="button" className="em-ghost" onClick={() => setSt({ st: 'done' })}>{T('بدأت ✅')}</button> : null}
                            {st?.st === 'running' ? <button type="button" className="em-ghost" onClick={() => setSt({ st: 'done' })}>{T('أنهِ الحصة')}</button> : null}
                            {st?.st !== 'cancelled' ? <button type="button" className="em-ghost" onClick={() => { if (window.confirm(Tf('تسجّل إن حصة {v0} اليوم اتلغت؟ ده للحصة دي بس، مش لباقي الحصص.', { v0: s.name }))) setSt({ st: 'cancelled', paid: false }); }}>{T('اتلغت')}{E('274c')}</button> : null}
                            {st?.st === 'done' && !st.paid ? <button type="button" className="em-ghost" onClick={() => { if (window.confirm(Tf('تسجّل إن حصة {v0} اليوم اتدفعت؟ ده تسجيل عندك بس من غير مبلغ، ومفيش رسالة بتتبعت.', { v0: s.name }))) setSt({ paid: true }); }}>{T('اتدفعت')}{E('2705')}</button> : null}
                            {st?.st === 'done' && st.paid ? <button type="button" className="em-ghost" onClick={() => { if (window.confirm(T('تشيل علامة «اتدفعت» من الحصة دي؟'))) setSt({ paid: false }); }}>{T('شيل «اتدفعت»')}</button> : null}
                            {(() => {
                                const g2 = groupForCard(s.name, groups, students);
                                if (!g2) return null;
                                const studs = students.filter((x) => x.groupId === g2.id);
                                const ents = priceEntries(g2);
                                const price = priceAt(g2, s.d);
                                const scope = ents.length ? ents[ents.length - 1].scope : undefined;
                                if (price === null) return <Caption>{T('رسالة السعر: حدد سعر الحصة للمجموعة الأول.')}</Caption>;
                                if (studs.length >= 2 && !scope) return <Caption>{T('رسالة السعر: اختار الأول السعر لكل طالب ولا للمجموعة كلها.')}</Caption>;
                                const seen = new Set<string>();
                                const tg = studs.flatMap((x) => waTargets(x)).filter((t) => (seen.has(t.num) ? false : (seen.add(t.num), true)));
                                const who = studs.map((x) => `*${x.name}*`).join(' و');
                                const tail = studs.length >= 2 ? (scope === 'group' ? T(' للطالبين معًا') : T(' لكل طالب')) : '';
                                const text = `السلام عليكم ورحمة الله وبركاته يا فندم 👋\nتذكير بسعر حصة ${who} يوم ${reportDate(s.d)} الساعة ${fmtTime(s.start)}: *${price} جنيه*${tail}.\n\nمع تحيات: *Herr Emad Rashad* 🇩🇪`;
                                return <><WaPicker targets={tg} text={text} label={<><Ic n="chat" s={15} />{T('رسالة سعر الحصة')}</>} /><CopyButton text={text} label={T('انسخ رسالة السعر')} /></>;
                            })()}
                            <Link className="em-ghost" to="/session-report" onClick={goReport}><Ic n="doc" s={15} />{T('اكتب التقرير')}</Link>
                            {st?.st !== undefined ? <button type="button" className="em-ghost" onClick={clear}>{T('تراجع عن الحالة')}</button> : null}
                            <Caption>{Tf('الإجراءات دي للحصة دي بس ({v0} · {v1})، مش لكل حصص المجموعة. التسجيل ليك إنت بس ومفيش رسايل بتتبعت لحد.', { v0: reportDate(s.d), v1: fmtTime(s.start) })}</Caption>
                        </div> : null}
                    </div>;
                })}
        <Caption>{Tf('متزامنة مع تقويمك بتوقيت القاهرة · آخر تحديث {v0} · مغطاة لحد {v1}', { v0: fmtUpdated(schedule.updated), v1: dayName(schedule.coveredUntil) })}</Caption>
    </Group>;
}
// تعديل أيام/مواعيد مجموعة من التطبيق بيغير حصصها الجاية فعلًا: بيشيل مواعيدها الجاية
// من التسجيل ويولدها من جديد بالأيام والساعات اللي إيماد اختارها — والتنبيهات بتتبع التغيير.
function applyGroupSlots(schedule: Schedule | null, groups: GroupT[]): Schedule | null {
    if (!schedule) return schedule;
    const edited = groups.filter((g) => g.slots && g.slots.length > 0);
    if (edited.length === 0) return schedule;
    const today = cairoNow().date;
    const names = new Set(edited.map((g) => g.name));
    const kept = schedule.sessions.filter((s) => !names.has(s.name) || s.d < today);
    const gen: RealSession[] = [];
    for (const g of edited) {
        const past = schedule.sessions.filter((x) => x.name === g.name);
        const dur = past.length > 0 ? past[0].end - past[0].start : 60;
        const online = g.online ?? (past.some((x) => x.online) || undefined);
        const [y1, m1, d1] = schedule.lastDate.split('-').map(Number);
        const cur = new Date(`${today}T12:00:00`);
        const end = new Date(y1, m1 - 1, d1, 12);
        while (cur <= end) {
            const slot = (g.slots ?? []).find((x) => x.dow === cur.getDay());
            if (slot) {
                // ميعاد 00:00 معناه إن الميعاد مش متسجل صح: ناخد ميعاد نفس اليوم من السجل المؤرّخ، ولو مفيش نسيب اليوم ده
                let start = parseHM(slot.time);
                if (start <= 0) {
                    const prev = past.find((x) => new Date(`${x.d}T12:00:00`).getDay() === slot.dow);
                    if (!prev) { cur.setDate(cur.getDate() + 1); continue; }
                    start = prev.start;
                }
                const ds = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
                gen.push({ d: ds, name: g.name, start, end: start + dur, online });
            }
            cur.setDate(cur.getDate() + 1);
        }
    }
    return { ...schedule, sessions: [...kept, ...gen].sort((a, b) => (a.d === b.d ? a.start - b.start : a.d < b.d ? -1 : 1)) };
}
const REM_MINUTES = [10, 20, 30, 45, 60];
function ReminderManager({ schedule, reminders, setReminders }: { schedule: Schedule | null; reminders: ReminderMap; setReminders: (v: ReminderMap | ((p: ReminderMap) => ReminderMap)) => void }) {
    const [now] = useState(() => cairoNow());
    if (!schedule) return null;
    const upcoming = schedule.sessions
        .filter((s) => s.d > now.date || (s.d === now.date && s.end > now.mins))
        .sort((a, b) => (a.d === b.d ? a.start - b.start : a.d < b.d ? -1 : 1));
    const setFor = (s: RealSession, minutes: number | null) => setReminders((p) => {
        const next = { ...p };
        const k = sessionKey(s);
        if (minutes === null) delete next[k]; else next[k] = minutes;
        return next;
    });
    return <Group label={T('تنبيهات الحصص')} icon="1f514" heading>
        <Caption>إنت اللي بتظبطها: فعّل الجرس للحصة اللي عايز تنبيه ليها، وحدد التنبيه ييجي قبلها بقد إيه. التنبيه بيتسجل على موبايلك وبيشتغل من غير نت.{isNative ? '' : T(' التسجيل الفعلي للتنبيه بيحصل على الموبايل من التطبيق المثبت.')}</Caption>
        {upcoming.length === 0
            ? <Caption>{T('مفيش حصص جاية في التسجيل الحالي — ابعتلي في الشات عشان نسجل الفترة الجديدة.')}</Caption>
            : upcoming.map((s) => {
                const k = sessionKey(s);
                const minutes = reminders[k];
                const on = minutes !== undefined;
                return <div key={k} className="em-rem">
                    <div className="em-rem-row">
                        <div className="em-rem-info">
                            <div className="em-rem-name">{s.name}{s.online ? T(' · أونلاين') : ''}</div>
                            <div className="em-rem-time"><bdi>{`${reportDate(s.d)} · ${fmtTime(s.start)} - ${fmtTime(s.end)}`}</bdi></div>
                        </div>
                        <button type="button" className={on ? 'em-bell is-on' : 'em-bell'} aria-label={on ? Tf('اقفل تنبيه {v0}', { v0: s.name }) : Tf('فعّل تنبيه {v0}', { v0: s.name })} onClick={() => setFor(s, on ? null : 20)}>
                            <img className="em-ico" src={on ? 'icons/1f514.png' : 'icons/1f515.png'} alt="" />
                        </button>
                    </div>
                    {on ? <div className="em-rem-chips" role="group" aria-label={T('وقت التنبيه')}>
                        <span className="em-rem-chips-label">{T('ذكّرني قبلها بـ')}</span>
                        {REM_MINUTES.map((m) => (
                            <button key={m} type="button" className={m === minutes ? 'em-min-chip is-on' : 'em-min-chip'} onClick={() => setFor(s, m)}>{Tf('{v0} د', { v0: toArDigits(m) })}</button>
                        ))}
                        <span className="em-rem-chips-label">{T('أو اكتب عدد الدقائق:')}</span>
                        <input
                            className="em-input em-cust-min"
                            dir="ltr"
                            inputMode="numeric"
                            aria-label={T('عدد دقائق مخصص')}
                            placeholder={T('مثال 90')}
                            value={REM_MINUTES.includes(minutes) ? '' : String(minutes)}
                            onChange={(e) => {
                                const v = Number(e.target.value.replace(/[^0-9]/g, ''));
                                if (v > 0 && v <= 720) setFor(s, v);
                            }}
                        />
                    </div> : null}
                </div>;
            })}
        <Caption>{T('اختيارك بيتحفظ فورًا على الموبايل. التنبيهات المتسجلة بتفضل محفوظة لحد ميعادها حتى لو مقفلتش التطبيق.')}</Caption>
    </Group>;
}
function LateNotice({ data }: { data: Data }) {
    const [gid, setGid] = useState('');
    const [mins, setMins] = useState(15);
    const g = data.groups.find((x) => x.id === gid);
    const studs = g ? data.students.filter((s) => s.groupId === g.id) : [];
    const byNum = new Map<string, string[]>();
    for (const s of studs) for (const n of splitNums(s.parentPhone)) byNum.set(n, [...(byNum.get(n) ?? []), s.name]);
    const names = studs.map((s) => s.name).join(' و');
    const text = `السلام عليكم ورحمة الله وبركاته يا فندم 👋\nمعلش هتأخر على حصة ${names || (g?.name ?? '')} حوالي ${toArDigits(mins)} دقيقة، وهوصل إن شاء الله 🙏\nشكرًا لتفهم حضرتك 🌷\n\nمع تحيات: *Herr Emad Rashad* 🇩🇪`;
    return <Group label={T('متأخر على حصة؟')} icon="23f0" heading>
        <Caption>{T('اختار المجموعة والدقايق، والواتساب بيفتح للأهالي والرسالة جاهزة. راجعها وابعتها بنفسك.')}</Caption>
        <div className="em-rem-chips" role="group">
            {data.groups.map((x) => <button key={x.id} type="button" className={x.id === gid ? 'em-chip is-on' : 'em-chip'} style={x.id === gid ? { outline: '2px solid #1f4fb8' } : undefined} onClick={() => setGid(x.id === gid ? '' : x.id)}>{x.name}</button>)}
        </div>
        {g ? <>
            <div className="em-rem-chips" role="group" aria-label={T('هوصل بعد')}>
                {[5, 10, 15, 20, 30, 45].map((m) => <button key={m} type="button" className={m === mins ? 'em-chip is-on' : 'em-chip'} style={m === mins ? { outline: '2px solid #1f4fb8' } : undefined} onClick={() => setMins(m)}>{m}</button>)}
            </div>
            {byNum.size === 0
                ? <Caption>{T('مفيش رقم ولي أمر متسجل لطلاب المجموعة دي.')}</Caption>
                : [...byNum.entries()].map(([num, who]) => <a key={num} className="em-ghost em-wa" href={waLink(num, text)} target="_blank" rel="noopener noreferrer"><Ic n="chat" s={15} />{T('ولي الأمر')}: {who.join(' + ')}</a>)}
            <CopyButton text={text} label={T('انسخ الرسالة')} />
        </> : null}
    </Group>;
}

function PaymentReminders({ data }: { data: Data }) {
    const m = monthStr();
    const unpaid = data.payments
        .filter((p) => p.month === m && !p.paid)
        .map((p) => ({ p, s: data.students.find((x) => x.id === p.studentId) }))
        .filter((r): r is { p: Payment; s: Student } => Boolean(r.s));
    return <Group label={T('تذكيرات المدفوعات')} icon="1f4b0" heading>
        {unpaid.length === 0
            ? <Caption>{Tf('كل مستحقات {v0} اتحصلت ✅', { v0: monthName(m) })}</Caption>
            : unpaid.map(({ p, s }) => {
                const noun = s.female === undefined ? '' : s.female ? 'الطالبة ' : 'الطالب ';
                const text = `السلام عليكم ورحمة الله وبركاته يا فندم 👋\nحبيت أفكر حضرتك بمستحقات شهر ${monthName(m)} لـ ${noun}*${s.name}*${p.amount > 0 ? ` (${pounds(p.amount)})` : ''} 🌟\nولو حضرتك دفعتها بالفعل ياريت تطمني، وشكرًا لحضرتك 🙏\n\nمع تحيات: *Herr Emad Rashad* 🇩🇪`;
                return <Item key={p.id} title={s.name} sub={<>{groupOf(data, s.groupId)?.name ?? ''} · {p.amount > 0 ? <><bdi>{pounds(p.amount)}</bdi> </> : null}{T('لسه ما اتحصلتش')}</>}>
                    <WaPicker targets={waTargets(s)} text={text} label={<><Ic n="chat" s={15} />{T('واتساب')}</>} />
                    <CopyButton text={text} label={T('انسخ تذكير')} />
                </Item>;
            })}
        <Caption>{T('«واتساب» بيفتح محادثة الرقم المسجّل والرسالة جاهزة — راجعها وابعتها بنفسك، البرنامج مبيبعتش لحد لوحده. التذكيرات بتظهر هنا والبرنامج مفتوح بس.')}</Caption>
    </Group>;
}

function reportDate(iso: string): string {
    const d = new Date(iso + 'T12:00:00');
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${WDAYS()[d.getDay()]} (${dd}/${mm}/${d.getFullYear()})`;
}

type ReportDraft = { groupId: string; studentId: string; secondId: string; duo: boolean; duoKind: 'ff' | 'mm' | 'fm' | null; date: string; time: string; timeTouched: boolean; covered: string; nextHw: string; prevHw: string; perf: string; perfLevel: string; gameIds: string[]; savedAt: number };
const REPORTS_KEY = 'er4.reports.v1';
const REPORT_LAST_KEY = 'er4.reports.last';
function loadReports(): Record<string, ReportDraft> { try { const v = JSON.parse(localStorage.getItem(REPORTS_KEY) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } }
function saveReports(m: Record<string, ReportDraft>) { try { localStorage.setItem(REPORTS_KEY, JSON.stringify(m)); } catch { /* storage full — non-fatal */ } }
function loadLast(): { groupId?: string; studentId?: string; secondId?: string; duo?: boolean; duoKind?: 'ff' | 'mm' | 'fm' | null; date?: string; time?: string; cardName?: string; needGroup?: boolean } { try { const v = JSON.parse(localStorage.getItem(REPORT_LAST_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }

function SessionReport({ data, update }: { data: Data; update: (fn: (d: Data) => Data) => void }) {
    const last = useMemo(() => loadLast(), []);
    const needGroup = !!last.needGroup;
    const [groupId, setGroupId] = useState(needGroup ? '' : data.groups.some((g) => g.id === last.groupId) ? (last.groupId as string) : (data.groups[0]?.id ?? ''));
    const fromCardTime = last.time ?? '';
    const groupStudents = data.students.filter((s) => s.groupId === groupId);
    const [studentId, setStudentId] = useState(groupStudents.some((s) => s.id === last.studentId) ? (last.studentId as string) : '');
    // من كارت الحصة: لو المجموعة فيها أكتر من طالب، الطالب لازم يتختار بإيدك — مفيش اختيار تلقائي لأول طالب.
    const cardFlow = !!last.cardName;
    const [studentPicked, setStudentPicked] = useState(false);
    const [secondPicked, setSecondPicked] = useState(false);
    const needStudent = cardFlow && groupStudents.length >= 2 && !studentPicked;
    const student = needStudent ? undefined : (groupStudents.find((s) => s.id === studentId) ?? groupStudents[0]);
    const [date, setDate] = useState(last.date && /^\d{4}-\d{2}-\d{2}$/.test(last.date) ? last.date : todayStr());
    const [time, setTime] = useState(fromCardTime || (groupOf(data, groupId)?.time ?? '').split(' · ')[0]);
    const [timeTouched, setTimeTouched] = useState(false);
    const [pickedGender, setPickedGender] = useState<{ studentKey: string; female: boolean } | null>(null);
    const female: boolean | null = pickedGender && pickedGender.studentKey === (student?.id ?? '') ? pickedGender.female : student?.female ?? null;
    // تقرير مشترك لاتنين (أخوات بنفس ولي الأمر) — النوع بيتختار صراحة ومش بيتخمّن ولا بيتحفظ.
    const [duo, setDuo] = useState(false);
    const [duoKind, setDuoKind] = useState<'ff' | 'mm' | 'fm' | null>(null);
    const [secondId, setSecondId] = useState('');
    const needSecond = cardFlow && groupStudents.length > 2 && !secondPicked;
    const second = duo && student && !needSecond ? (groupStudents.find((s) => s.id === secondId && s.id !== student.id) ?? groupStudents.find((s) => s.id !== student.id)) : undefined;
    const [covered, setCovered] = useState('');
    const [nextHw, setNextHw] = useState('');
    const [prevHw, setPrevHw] = useState('');
    const [perf, setPerf] = useState('');
    const [perfLevel, setPerfLevel] = useState('');
    // لعبة منشورة تتضاف للتقرير — من ٣ مصادر: مسودات spielen المنشورة، كتالوج السيرفر المتخزن،
    // والألعاب الأقدم اللي اتعملت مع بعض على Files (لينكات ثابتة متاحة لأي حد معاها).
    type GameDraft = { id: string; title: string; pub?: string };
    type Pick = { id: string; title: string; link: string };
    const legacy: Pick[] = LEGACY_GAMES.map((g) => ({ id: `legacy-${g.url}`, title: g.title, link: g.url }));
    const gameDrafts = ((): GameDraft[] => { try { return JSON.parse(localStorage.getItem('er4.spielen.drafts') || '[]') as GameDraft[]; } catch { return []; } })();
    // كل الألعاب المنشورة: مسودات الموبايل المنشورة + القائمة الكاملة المتخزنة من السيرفر
    // (بتتجدد كل ما يفتح قسم الألعاب متصل) — عشان الألعاب القديمة المنشورة برضه تظهر هنا.
    const cachedPubs = ((): { pub: string; title: string }[] => { try { const v = JSON.parse(localStorage.getItem('er4.spielen.published') || '[]') as { pub: string; title: string }[]; return Array.isArray(v) ? v : []; } catch { return []; } })();
    const pubGames = ((): Pick[] => {
        const seen = new Set<string>();
        const out: Pick[] = [];
        for (const g of gameDrafts) { if (g.pub && !seen.has(g.pub)) { seen.add(g.pub); out.push({ id: g.id, title: g.title, link: `https://deutsch-spielen.er4-mgr.workers.dev/p/${g.pub}` }); } }
        for (const c of cachedPubs) { if (c.pub && !seen.has(c.pub)) { seen.add(c.pub); out.push({ id: `srv-${c.pub}`, title: c.title, link: `https://deutsch-spielen.er4-mgr.workers.dev/p/${c.pub}` }); } }
        for (const g of legacy) { if (!seen.has(g.link)) { seen.add(g.link); out.push(g); } }
        return out;
    })();
    // ممكن تختار أكتر من لعبة في نفس التقرير — بترجع بترتيب ما اخترتهم.
    const [gameIds, setGameIds] = useState<string[]>([]);
    const pickedGames = gameIds.map((id) => pubGames.find((g) => g.id === id)).filter((g): g is Pick => !!g);
    const toggleGame = (id: string) => setGameIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
    const pickGroup = (v: string) => {
        setGroupId(v);
        setStudentId('');
        setStudentPicked(false); setSecondPicked(false);
        setTime(fromCardTime || (groupOf(data, v)?.time ?? '').split(' · ')[0]);
        setTimeTouched(false);
        setPickedGender(null);
    };
    const pickStudent = (v: string) => {
        setStudentPicked(true);
        setStudentId(v);
    };
    const pickGender = (v: string) => {
        const f = v === 'f';
        setPickedGender({ studentKey: student?.id ?? '', female: f });
        // اختيار النوع بيتحفظ في ملف الطالب نفسه — مرة واحدة، والتقارير الجاية بتجي مظبوطة لوحدها.
        if (student && student.female !== f) {
            update((d) => ({ ...d, students: d.students.map((x) => (x.id === student.id ? { ...x, female: f } : x)) }));
        }
    };
    const mode: 'f' | 'm' | 'd' | null = duo ? (duoKind && second ? 'd' : null) : female === null ? null : female ? 'f' : 'm';
    const noun = duo ? (duoKind === 'ff' ? 'الطالبتين' : duoKind === 'mm' ? 'الطالبين' : duoKind === 'fm' ? 'الطالب والطالبة' : '...') : female === null ? '...' : female ? 'الطالبة' : 'الطالب';
    const namesText = duo ? `*${student?.name ?? '...'}* و*${second?.name ?? '...'}*` : `*${student?.name ?? '...'}*`;
    // كل مستوى ليه كذا صيغة جاهزة — زرار «صيغة تانية» بيلف عليهم، والتحية والخاتمة بيتغيروا معاهم.
    // كل الجمل تخص الحصة دي بس — مفيش مقارنة بحصص فاتت ولا تفاصيل مش متسجلة. f/m للفرد، d للتقرير المشترك لاتنين.
    type PV = { f: string; m: string; d: string };
    const perfOptions: { value: string; label: string; variants: PV[] }[] = [
        { value: 'excellent', label: 'ممتاز 🌟', variants: [
            { f: 'ما شاء الله، مستواها النهاردة ممتاز وفاهمة الدرس ومستوعباه كويس جدًا.', m: 'ما شاء الله، مستواه النهاردة ممتاز وفاهم الدرس ومستوعبه كويس جدًا.', d: 'ما شاء الله، مستواهم النهاردة ممتاز وفاهمين الدرس ومستوعبينه كويس جدًا.' },
            { f: 'ما شاء الله عليها، أداء ممتاز النهاردة في الحصة، ربنا يزيدها من فضله.', m: 'ما شاء الله عليه، أداء ممتاز النهاردة في الحصة، ربنا يزيده من فضله.', d: 'ما شاء الله عليهم، أداء ممتاز النهاردة في الحصة، ربنا يزيدهم من فضله.' },
            { f: 'كانت حصة ممتازة النهاردة ما شاء الله، ومستواها فيها هايل.', m: 'كانت حصة ممتازة النهاردة ما شاء الله، ومستواه فيها هايل.', d: 'كانت حصة ممتازة النهاردة ما شاء الله، ومستواهم فيها هايل.' },
            { f: 'ما شاء الله، أداء رائع النهاردة في الحصة.', m: 'ما شاء الله، أداء رائع النهاردة في الحصة.', d: 'ما شاء الله، أداء رائع النهاردة في الحصة.' },
            { f: 'ربنا يبارك فيها، حصة ممتازة النهاردة ومستواها يفرّح.', m: 'ربنا يبارك فيه، حصة ممتازة النهاردة ومستواه يفرّح.', d: 'ربنا يبارك فيهم، حصة ممتازة النهاردة ومستواهم يفرّح.' },
            { f: 'مستواها النهاردة ممتاز ما شاء الله، وإن شاء الله تكمل بنفس المستوى.', m: 'مستواه النهاردة ممتاز ما شاء الله، وإن شاء الله يكمل بنفس المستوى.', d: 'مستواهم النهاردة ممتاز ما شاء الله، وإن شاء الله يكملوا بنفس المستوى.' },
        ] },
        { value: 'verygood', label: 'كويس جدًا 👍', variants: [
            { f: 'مستواها النهاردة كويس جدًا والحمد لله.', m: 'مستواه النهاردة كويس جدًا والحمد لله.', d: 'مستواهم النهاردة كويس جدًا والحمد لله.' },
            { f: 'الحمد لله أداء كويس جدًا النهاردة في الحصة.', m: 'الحمد لله أداء كويس جدًا النهاردة في الحصة.', d: 'الحمد لله أداء كويس جدًا النهاردة في الحصة.' },
            { f: 'ما شاء الله حصة كويسة جدًا النهاردة، وإن شاء الله بالمراجعة تبقى ممتازة.', m: 'ما شاء الله حصة كويسة جدًا النهاردة، وإن شاء الله بالمراجعة يبقى ممتاز.', d: 'ما شاء الله حصة كويسة جدًا النهاردة، وإن شاء الله بالمراجعة يبقوا ممتازين.' },
            { f: 'ما شاء الله، حصة كويسة جدًا النهاردة ومستواها مطمّن.', m: 'ما شاء الله، حصة كويسة جدًا النهاردة ومستواه مطمّن.', d: 'ما شاء الله، حصة كويسة جدًا النهاردة ومستواهم مطمّن.' },
            { f: 'الحمد لله، مستواها النهاردة كويس جدًا وفاهمة اللي اتشرح.', m: 'الحمد لله، مستواه النهاردة كويس جدًا وفاهم اللي اتشرح.', d: 'الحمد لله، مستواهم النهاردة كويس جدًا وفاهمين اللي اتشرح.' },
            { f: 'أداء كويس جدًا النهاردة بحمد الله، وربنا يزيدها.', m: 'أداء كويس جدًا النهاردة بحمد الله، وربنا يزيده.', d: 'أداء كويس جدًا النهاردة بحمد الله، وربنا يزيدهم.' },
        ] },
        { value: 'good', label: 'كويس', variants: [
            { f: 'مستواها النهاردة كويس، ومحتاجة مراجعة بسيطة على اللي اتشرح.', m: 'مستواه النهاردة كويس، ومحتاج مراجعة بسيطة على اللي اتشرح.', d: 'مستواهم النهاردة كويس، ومحتاجين مراجعة بسيطة على اللي اتشرح.' },
            { f: 'أداء كويس النهاردة والحمد لله، ومحتاجة تدريب أكتر على اللي اتشرح.', m: 'أداء كويس النهاردة والحمد لله، ومحتاج تدريب أكتر على اللي اتشرح.', d: 'أداء كويس النهاردة والحمد لله، ومحتاجين تدريب أكتر على اللي اتشرح.' },
            { f: 'كانت حصة كويسة النهاردة، وبالمراجعة إن شاء الله المستوى هيبقى أحسن.', m: 'كانت حصة كويسة النهاردة، وبالمراجعة إن شاء الله المستوى هيبقى أحسن.', d: 'كانت حصة كويسة النهاردة، وبالمراجعة إن شاء الله المستوى هيبقى أحسن.' },
            { f: 'مستواها النهاردة كويس، وشوية تدريب كمان هيفرق معاها.', m: 'مستواه النهاردة كويس، وشوية تدريب كمان هيفرق معاه.', d: 'مستواهم النهاردة كويس، وشوية تدريب كمان هيفرق معاهم.' },
            { f: 'الحمد لله مستواها كويس النهاردة، ومحتاجة نكمّل عليه بالمراجعة.', m: 'الحمد لله مستواه كويس النهاردة، ومحتاج نكمّل عليه بالمراجعة.', d: 'الحمد لله مستواهم كويس النهاردة، ومحتاجين نكمّل عليه بالمراجعة.' },
            { f: 'كانت حصة كويسة النهاردة، ومع المذاكرة هتبقى أحسن إن شاء الله.', m: 'كانت حصة كويسة النهاردة، ومع المذاكرة هيبقى أحسن إن شاء الله.', d: 'كانت حصة كويسة النهاردة، ومع المذاكرة هيبقوا أحسن إن شاء الله.' },
        ] },
        { value: 'review', label: 'محتاج مراجعة 💪', variants: [
            { f: 'محتاجة تراجع اللي اتشرح النهاردة كويس قبل الحصة الجاية.', m: 'محتاج يراجع اللي اتشرح النهاردة كويس قبل الحصة الجاية.', d: 'محتاجين يراجعوا اللي اتشرح النهاردة كويس قبل الحصة الجاية.' },
            { f: 'النهاردة محتاجة مراجعة للدرس قبل الحصة الجاية.', m: 'النهاردة محتاج مراجعة للدرس قبل الحصة الجاية.', d: 'النهاردة محتاجين مراجعة للدرس قبل الحصة الجاية.' },
            { f: 'المطلوب مراجعة هادية للي اتشرح النهاردة وتجهيز أي سؤال واقف قدامها.', m: 'المطلوب مراجعة هادية للي اتشرح النهاردة وتجهيز أي سؤال واقف قدامه.', d: 'المطلوب مراجعة هادية للي اتشرح النهاردة وتجهيز أي سؤال واقف قدامهم.' },
            { f: 'محتاجة نراجع اللي اتشرح النهاردة قبل الحصة الجاية.', m: 'محتاج نراجع اللي اتشرح النهاردة قبل الحصة الجاية.', d: 'محتاجين نراجع اللي اتشرح النهاردة قبل الحصة الجاية.' },
            { f: 'النهاردة المستوى محتاج مراجعة هادية على الدرس قبل الحصة الجاية.', m: 'النهاردة المستوى محتاج مراجعة هادية على الدرس قبل الحصة الجاية.', d: 'النهاردة المستوى محتاج مراجعة هادية على الدرس قبل الحصة الجاية.' },
            { f: 'محتاجة وقت أكتر مع الدرس ده، فياريت يتراجع قبل الحصة الجاية.', m: 'محتاج وقت أكتر مع الدرس ده، فياريت يتراجع قبل الحصة الجاية.', d: 'محتاجين وقت أكتر مع الدرس ده، فياريت يتراجع قبل الحصة الجاية.' },
        ] },
    ];
    // التحية والتوقيع ثابتين بنموذجه المعتمد.
    const greeting = 'السلام عليكم ورحمة الله وبركاته يا فندم 👋';
    const closing = 'مع تحيات: *Herr Emad Rashad* 🇩🇪';
    const [perfVariant, setPerfVariant] = useState(0);
    const pickPerf = (v: string) => {
        const opt = perfOptions.find((o) => o.value === v);
        if (opt && mode !== null) {
            setPerfVariant(0);
            setPerf(opt.variants[0][mode]);
            setPerfLevel(v);
        }
    };
    const cyclePerf = () => {
        const opt = perfOptions.find((o) => o.value === perfLevel);
        if (!opt || mode === null) return;
        const next = (perfVariant + 1) % opt.variants.length;
        setPerfVariant(next);
        setPerf(opt.variants[next][mode]);
    };
    // Keep a picked (uncustomized) performance sentence in sync with the current student's gender:
    // switching students re-genders it (same variant), and if gender is unknown it clears so the prompt reappears.
    useEffect(() => {
        if (!perfLevel) return;
        const opt = perfOptions.find((o) => o.value === perfLevel);
        if (!opt) return;
        setPerf((p) => {
            const idx = opt.variants.findIndex((v) => p === v.f || p === v.m || p === v.d);
            if (idx === -1) return p;
            if (mode === null) return '';
            setPerfVariant(idx);
            return opt.variants[idx][mode];
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [student?.id, mode]);
    const draftKey = `${groupId}|${date}|${student?.id ?? ''}|${duo ? (second?.id ?? '') : ''}`;
    const [loadedKey, setLoadedKey] = useState<string | null>(null);
    const prevComplete = useRef<boolean | null>(null);
    const [savedTick, setSavedTick] = useState(0);
    const [saveMsg, setSaveMsg] = useState('');
    useEffect(() => {
        if (loadedKey === draftKey) return;
        const d = loadReports()[draftKey];
        // لو كنت بتكتب قبل ما تختار الطالب، النص بيفضل (مبيتمسحش لما الاختيار يكمل).
        const keepTyped = !d && prevComplete.current === false;
        prevComplete.current = !!groupId && !!student && (!duo || !!second);
        if (keepTyped) { setLoadedKey(draftKey); setSaveMsg(''); return; }
        setCovered(d?.covered ?? ''); setNextHw(d?.nextHw ?? ''); setPrevHw(d?.prevHw ?? '');
        setPerf(d?.perf ?? ''); setPerfLevel(d?.perfLevel ?? ''); setGameIds(d?.gameIds ?? []);
        if (d) { setTime(d.time); setTimeTouched(d.timeTouched); if (d.duoKind) setDuoKind(d.duoKind); }
        setLoadedKey(draftKey); setSaveMsg('');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [draftKey]);
    useEffect(() => {
        if (groupId) { try { localStorage.setItem(REPORT_LAST_KEY, JSON.stringify({ groupId, studentId: student?.id ?? '', date })); } catch { /* non-fatal */ } }
        if (loadedKey !== draftKey || !groupId || !student || (duo && !second)) return;
        const m = loadReports();
        const has = covered || nextHw || prevHw || perf || gameIds.length || timeTouched;
        if (!has) { if (m[draftKey]) { delete m[draftKey]; saveReports(m); setSavedTick((n) => n + 1); } return; }
        m[draftKey] = { groupId, studentId: student?.id ?? '', secondId: second?.id ?? '', duo, duoKind, date, time, timeTouched, covered, nextHw, prevHw, perf, perfLevel, gameIds, savedAt: Date.now() };
        saveReports(m); setSavedTick((n) => n + 1);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loadedKey, draftKey, covered, nextHw, prevHw, perf, perfLevel, gameIds, time, timeTouched, duo, duoKind]);
    const savedList = useMemo(() => Object.entries(loadReports()).sort((a, b) => b[1].savedAt - a[1].savedAt).slice(0, 20),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [savedTick, draftKey]);
    const saveNow = () => {
        if (loadedKey !== draftKey) return;
        if (!groupId) { setSaveMsg(T('اختار المجموعة الأول وبعدها احفظ التقرير.')); return; }
        if (!student || (duo && !second)) { setSaveMsg(T('اختار الطالب الأول وبعدها احفظ التقرير.')); return; }
        const has = covered || nextHw || prevHw || perf || gameIds.length || timeTouched;
        if (!has) { setSaveMsg(T('املا حاجة في التقرير الأول وبعدها احفظه.')); return; }
        const m = loadReports();
        m[draftKey] = { groupId, studentId: student?.id ?? '', secondId: second?.id ?? '', duo, duoKind, date, time, timeTouched, covered, nextHw, prevHw, perf, perfLevel, gameIds, savedAt: Date.now() };
        saveReports(m);
        const back = loadReports()[draftKey];
        setSavedTick((n) => n + 1);
        setSaveMsg(back ? Tf('✅ اتحفظ تقرير حصة {v0}{v1} — هتلاقيه تحت في «تقارير محفوظة».', { v0: reportDate(date), v1: time ? ' · ' + time : '' }) : T('معرفتش أحفظ التقرير — مساحة التخزين على الموبايل مش متاحة.'));
    };
    const openSaved = (d: ReportDraft) => { setStudentPicked(true); setSecondPicked(true); setGroupId(d.groupId); setStudentId(d.studentId); setSecondId(d.secondId); setDuo(d.duo); setDuoKind(d.duoKind); setDate(d.date); };
    const deleteSaved = (k: string) => { const m = loadReports(); delete m[k]; saveReports(m); if (k === draftKey) { setCovered(''); setNextHw(''); setPrevHw(''); setPerf(''); setPerfLevel(''); setGameIds([]); setTimeTouched(false); } setSavedTick((n) => n + 1); };
    const lines: string[] = [];
    lines.push(greeting);
    lines.push(`حبيت أبلغ حضرتك بتقرير حصة الألماني ${duo && duoKind !== 'fm' ? noun.replace(/^ال/, 'لل') : `لـ ${noun}`} ${namesText} اليوم 🇩🇪:`);
    lines.push(`📅 اليوم: ${reportDate(date)}`);
    lines.push(`⏰ الساعة: ${time || '...'}`);
    lines.push('');
    lines.push('📖 اللي اتشرح النهاردة في الحصة:');
    lines.push(covered || '...');
    lines.push('');
    lines.push('📝 الواجب المطلوب للمرة الجاية:');
    lines.push(nextHw || 'لا يوجد واجب');
    if (prevHw.trim()) {
        lines.push('');
        lines.push('📋 حل الواجب السابق:');
        lines.push(prevHw);
    }
    lines.push('');
    lines.push(`🌟 مستوى وأداء ${noun} اليوم:`);
    lines.push(perf || '...');
    if (pickedGames.length === 1) {
        lines.push('');
        lines.push('🎮 تدريب النهاردة (لعبة):');
        lines.push(pickedGames[0].title);
        lines.push(pickedGames[0].link);
    } else if (pickedGames.length > 1) {
        lines.push('');
        lines.push('🎮 تدريبات النهاردة (ألعاب):');
        pickedGames.forEach((g, i) => { if (i > 0) lines.push(''); lines.push(`${i + 1}. ${g.title}`); lines.push(g.link); });
    }
    lines.push('');
    lines.push(closing);
    const reportText = lines.join('\n');
    // في تقرير الاتنين: أرقام الاتنين كلهم باسم صاحب كل رقم — مفيش افتراض إن ولي الأمر واحد، وإنت اللي بتختار.
    const reportTargets: WaTarget[] = ((): WaTarget[] => {
        if (!student) return [];
        if (!duo || !second) return waTargets(student);
        const byNum = new Map<string, { who: string; names: string[] }>();
        for (const st of [student, second]) for (const t of waTargets(st)) { const e = byNum.get(t.num); if (e) e.names.push(st.name); else byNum.set(t.num, { who: t.who, names: [st.name] }); }
        const out: WaTarget[] = [...byNum].map(([num, e]) => ({ num, who: `${e.who} — ${e.names.join(' و')}` }));
        return out;
    })();
    return <>
        <Group label={T('تقرير الحصة')} heading>
            <Caption>{T('بعد ما تخلص الحصة، املا البيانات دي وانسخ التقرير جاهز لواتساب — بنفس نموذجك اللي بتبعته لولي الأمر.')}</Caption>
            {needGroup && !groupId ? <Callout title={T('اختار المجموعة بنفسك')} tone="warning">{Tf('الحصة «{v0}» اسمها مش مطابق لمجموعة واحدة بعينها، فمفيش مجموعة اتحددت لوحدها. اختار المجموعة والطالب من تحت (التاريخ والساعة جايين من الحصة).', { v0: last.cardName ?? '' })}</Callout> : null}
            {needStudent && groupId ? <Callout title={T('اختار الطالب بنفسك')} tone="warning">{T('المجموعة دي فيها أكتر من طالب، ومفيش طالب اتحدد لوحده. اختار الطالب (أو «اتنين» للأخوات) قبل ما تكتب أو تحفظ.')}</Callout> : null}
            <Field label={T('المجموعة')}><Seg options={data.groups.map((gr) => ({ value: gr.id, label: gr.name }))} value={groupId} onChange={pickGroup} /></Field>
            {groupStudents.length > 0 ? <Field label={T('الطالب')}><Seg options={groupStudents.map((s) => ({ value: s.id, label: s.name }))} value={student?.id ?? ''} onChange={pickStudent} /></Field> : <Caption>{T('مفيش طلبة في المجموعة دي.')}</Caption>}
            {groupStudents.length >= 2 ? <Field label={T('نوع التقرير')}><Seg options={[{ value: 'one', label: T('طالب واحد') }, { value: 'two', label: T('اتنين (أخوات)') }]} value={duo ? 'two' : 'one'} onChange={(v) => { setDuo(v === 'two'); setPerf(''); setPerfLevel(''); }} /></Field> : null}
            {duo ? <>
                <Field label={T('الطالب التاني')}><Seg options={groupStudents.filter((x) => x.id !== student?.id).map((x) => ({ value: x.id, label: x.name }))} value={second?.id ?? ''} onChange={(v) => { setSecondPicked(true); setSecondId(v); }} /></Field>
                <Field label={T('التقرير لـ')}><Seg options={[{ value: 'ff', label: T('طالبتين') }, { value: 'mm', label: T('طالبين') }, { value: 'fm', label: T('طالب وطالبة') }]} value={duoKind ?? ''} onChange={(v) => { setDuoKind(v as 'ff' | 'mm' | 'fm'); setPerf(''); setPerfLevel(''); }} /></Field>
                {duoKind === null ? <Caption>{T('اختار طالبتين ولا طالبين ولا طالب وطالبة — مش هنخمّن.')}</Caption> : null}
            </> : <>
                <Field label={T('التقرير لـ')}><Seg options={[{ value: 'f', label: T('طالبة') }, { value: 'm', label: T('طالب') }]} value={female === null ? '' : female ? 'f' : 'm'} onChange={pickGender} /></Field>
                {female === null ? <Caption>{T('اختار طالب ولا طالبة عشان صيغة التقرير تطلع صح — مش هنخمّن، واختيارك بيتحفظ في ملف الطالب.')}</Caption> : null}
            </>}
            <div className="em-two">
                <Field label={T('التاريخ')}><input className="em-input" dir="ltr" type="date" value={date} onChange={(e) => { if (e.target.value) setDate(e.target.value); }} /></Field>
                <Field label={T('الساعة')}><input className="em-input" value={time} onChange={(e) => { setTimeTouched(true); setTime(e.target.value); }} placeholder={T('٥:٠٠ م')} /></Field>
            </div>
            {!timeTouched && time ? <Caption>{fromCardTime && time === fromCardTime ? T('الساعة من ميعاد الحصة اللي فتحتها من الرئيسية.') : T('الساعة مقترحة من ميعاد المجموعة في الجدول — اتأكد منها للحصة دي، مش متسجلة لوحدها.')}</Caption> : null}
            <Field label={T('اللي اتشرح النهاردة في الحصة')}>
                <Seg options={[{ value: 'حلينا البوكليت كله', label: 'حلينا البوكليت كله' }, { value: 'تم شرح درس اليوم ومراجعته', label: 'شرح درس ومراجعته' }, { value: 'تم حل جزء من الوحدة', label: 'حل جزء من الوحدة' }, { value: 'مراجعة اللي فات', label: 'مراجعة اللي فات' }]} value="" onChange={setCovered} />
                <input className="em-input" value={covered} onChange={(e) => setCovered(e.target.value)} placeholder={T('أو اكتب اللي اتشرح بنفسك')} />
            </Field>
            <Field label={T('الواجب المطلوب للمرة الجاية')}>
                <Seg options={[{ value: 'لا يوجد واجب', label: 'لا يوجد واجب' }, { value: 'الجزء التالي من الوحدة', label: 'الجزء التالي من الوحدة' }, { value: 'مراجعة وتحضير للامتحان', label: 'مراجعة وتحضير للامتحان' }]} value="" onChange={setNextHw} />
                <input className="em-input" value={nextHw} onChange={(e) => setNextHw(e.target.value)} placeholder={T('أو اكتب الواجب بنفسك — سيبه فاضي لو مفيش')} />
            </Field>
            <Field label={T('حل الواجب السابق (اختياري)')}>
                <Seg options={[{ value: 'تم الحل بالكامل 👍', label: 'تم الحل بالكامل 👍' }, { value: 'حل جزء من الواجب', label: 'حل جزء منه' }, { value: 'لم يحل الواجب', label: 'لم يحل' }]} value="" onChange={(v) => setPrevHw(`• حالة الحل: ${v}`)} />
                <textarea className="em-report" rows={2} value={prevHw} onChange={(e) => setPrevHw(e.target.value)} placeholder="• الواجب كان: مراجعة وتحضير للامتحان
• حالة الحل: تم الحل بالكامل 👍" />
            </Field>
            <Field label={T('مستوى وأداء الطالب اليوم')}>
                {mode === null ? <Caption>{T('اختار النوع الأول عشان الاقتراحات تطلع بصيغة صح.')}</Caption> : <Seg options={perfOptions.map((o) => ({ value: o.value, label: o.label }))} value="" onChange={pickPerf} />}
                <textarea className="em-report" rows={3} value={perf} onChange={(e) => { setPerf(e.target.value); setPerfLevel(''); }} placeholder={T('ما شاء الله مستواها هايل وفاهمة الدرس...')} />
                {perfLevel && perf ? <button type="button" className="em-ghost em-cycle" onClick={cyclePerf}>{T('🔄 صيغة تانية')}</button> : null}
                {perfLevel && perf ? <Caption>كل ضغطة على «صيغة تانية» بتغير جملة المستوى بس (التحية والتوقيع ثابتين) — في {perfOptions.find((o) => o.value === perfLevel)?.variants.length ?? 0} صيغ لكل مستوى.</Caption> : null}
            </Field>
            <Field label={T('لعبة تتبعت مع التقرير (اختياري)')}>
                {pubGames.length > 0 ? <div className="em-seg" role="group" aria-label={T('ألعاب التقرير')}>
                    <button type="button" className={'em-seg-btn' + (gameIds.length === 0 ? ' is-on' : '')} onClick={() => setGameIds([])}>{T('بدون لعبة')}</button>
                    {pubGames.map((g) => <button key={g.id} type="button" aria-pressed={gameIds.includes(g.id)} className={'em-seg-btn' + (gameIds.includes(g.id) ? ' is-on' : '')} onClick={() => toggleGame(g.id)}>{gameIds.includes(g.id) ? `✓ ${gameIds.indexOf(g.id) + 1} · ` : ''}{g.title}</button>)}
                </div> : <Caption>{T('مفيش لعبة منشورة لسه — انشر لعبة من قسم «الألعاب» الأول (النشر محتاج نت) وبعدها تقدر تضيف لينكها هنا. الألعاب المحفوظة من غير نشر بتشتغل على موبايلك بس ومينفعش تتبعت كلينك.')}</Caption>}
                {pubGames.length > 0 ? <Caption>{gameIds.length > 1 ? Tf('اخترت {v0} ألعاب — هتتبعت كلها في نفس الرسالة بالترتيب. دوس على لعبة تاني عشان تشيلها.', { v0: toArDigits(gameIds.length) }) : T('تقدر تختار أكتر من لعبة — دوس على كل لعبة عايزها وهتتبعت كلها في نفس الرسالة.')}</Caption> : null}
            </Field>
            <Caption>{T('التقرير بيتحفظ تلقائي على موبايلك وبيرجع لو خرجت وفتحت تاني.')}</Caption>
            <Caption>{T('نص التقرير الجاهز للنسخ:')}</Caption>
            <textarea className="em-report" readOnly value={reportText} rows={12} />
            <CopyButton text={reportText} label={T('انسخ تقرير الحصة')} variant="primary" />
            <FileButton variant="secondary" onClick={saveNow}>{E('1f4be')}{T('احفظ التقرير')}</FileButton>
            {saveMsg ? <Caption>{saveMsg}</Caption> : null}
            {student ? <WaPicker targets={reportTargets} text={reportText} label={<><Ic n="chat" s={15} />{T('ابعتها واتساب')}</>} /> : null}
            {student && reportTargets.length > 0 ? <Caption>{T('«ابعتها واتساب» بيفتح محادثة ولي الأمر بالتقرير جاهز — راجعه وابعته بنفسك، ولو فيه أكتر من رقم بتختار مين.')}</Caption> : <Caption>{T('سجّل رقم ولي الأمر من صفحة الطلبة عشان يظهر زر واتساب هنا.')}</Caption>}
        </Group>
        <Group label={T('تقارير محفوظة')} heading>
            {savedList.length === 0 ? <Caption>{T('لسه مفيش تقارير محفوظة.')}</Caption> : savedList.map(([k, d]) => {
                const st = data.students.find((x) => x.id === d.studentId);
                const st2 = d.duo ? data.students.find((x) => x.id === d.secondId) : undefined;
                return <Item key={k} title={`${st?.name ?? 'طالب'}${st2 ? ' و' + st2.name : ''} — ${groupOf(data, d.groupId)?.name ?? ''}`} sub={`${reportDate(d.date)}${d.time ? ' · ' + d.time : ''}`}>
                    <button type="button" className="em-ghost" onClick={() => openSaved(d)}>{T('افتح وعدّل')}</button>
                    <button type="button" className="em-ghost" onClick={() => deleteSaved(k)}>{T('امسح')}</button>
                </Item>;
            })}
        </Group>
    </>;
}

const WORKER_URL = 'https://er4-push.er4-mgr.workers.dev'; // filled at deploy, e.g. https://er4-push.<sub>.workers.dev

const ACCENTS = [
    { id: 'navy', name: T('كحلي'), color: '#1d4e74' },
    { id: 'gold', name: T('ذهبي'), color: '#8a6d1c' },
    { id: 'green', name: T('أخضر'), color: '#0f7a4d' },
    { id: 'purple', name: T('بنفسجي'), color: '#6d3bbf' },
    { id: 'maroon', name: T('عنابي'), color: '#a83232' },
];

export function App() {
    const loc = useLocation();
    const navigate = useNavigate();
    const [fabOpen, setFabOpen] = useState(false);
    const [tempPick, setTempPick] = useState(false);
    useEffect(() => { document.querySelector('.em-nav a.active, .em-nav a[aria-current="page"]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, [loc.pathname]);
    const [ota, setOta] = useState<OtaStatus | null>(null);
    const [otaBusy, setOtaBusy] = useState(false);
    const [otaInfo, setOtaInfo] = useState<OtaInfo>({ line: '', stagedId: null });
    const refreshOtaInfo = async () => setOtaInfo(await describeOta());
    useEffect(() => { void refreshOtaInfo(); }, []);
    const runOta = async () => { setOtaBusy(true); setOta(await checkForUpdate()); await refreshOtaInfo(); setOtaBusy(false); };
    const resetOta = async () => { setOtaBusy(true); setOta(await resetToBuiltIn()); await refreshOtaInfo(); setOtaBusy(false); };
    const applyOta = async () => { if (!otaInfo.stagedId) return; setOtaBusy(true); setOta(await applyStaged(otaInfo.stagedId)); setOtaBusy(false); };
    useEffect(() => {
        void markReady();
        // فحص يدوي بس (زرار «افحص التحديث») لحد ما نتأكد من التجربة على الموبايل — مفيش تنزيل تلقائي.
        void lastCheck;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { setFabOpen(false); }, [loc.pathname]);
    const [data, setData, saved] = useLocalState<Data>('er4-manager.v1', REAL);
    const [token, setToken] = useState<string>(() => localStorage.getItem('er4.token') ?? '');
    const [code, setCode] = useState('');
    const [lockMsg, setLockMsg] = useState('');
    const [schedule, setSchedule] = useState<Schedule | null>(() => {
        try {
            const cached = localStorage.getItem('er4.schedule');
            if (cached) {
                const parsed = JSON.parse(cached) as Schedule;
                if (parsed && Array.isArray(parsed.sessions)) return parsed;
            }
        } catch { /* fall through to bundled */ }
        return BUNDLED_SCHEDULE;
    });
    const [pushState, setPushState] = useState('');
    const [theme, setTheme] = useLocalState<string>('er4.theme', 'light');
    const [lang, setLangState] = useLocalState<Lang>('er4.lang', 'ar');
    setLang(lang);
    const [accent, setAccent] = useLocalState<string>('er4.accent', 'navy');
    const [reminders, setReminders] = useLocalState<ReminderMap>('er4.reminders.map', {});
    const [sessionState, setSessionState] = useLocalState<SessionStateMap>('er4.sessionstate.v1', {});
    HELD_STATE = sessionState;
    HELD_CTX = { groups: data.groups, students: data.students };
    const [pricePlan, setPricePlan, planSaved] = useLocalState<PricePlanState>('er4.priceplan.v1', null);
    const [migr, setMigr, migrSaved] = useLocalState<Migr114>('er4.migr.v114', null);
    const [planTick, setPlanTick] = useState(0);
    useEffect(() => {
        // مرة واحدة بس: أسعار الحصة اللي قالها إيماد تتضاف للمجموعات اللي ملهاش سعر، من النهارده، من غير ما تلمس أي مبلغ قديم.
        if (!saved.ready || !planSaved.ready || pricePlan || PRICE_PLAN_LIVE === PRICE_PLAN_BUNDLED) return;
        const todo = PRICE_PLAN_LIVE.map((pl) => ({ pl, g: data.groups.find((g) => g.name === pl.name) })).filter((x): x is { pl: typeof PRICE_PLAN[number]; g: GroupT } => Boolean(x.g) && !((x.g as GroupT).lessonFee ?? 0) && !(x.g as GroupT).priceHistory?.length);
        const from = todayStr();
        if (todo.length) setData((d) => ({ ...d, groups: d.groups.map((g) => { const t = todo.find((x) => x.g.id === g.id); return t && !(g.lessonFee ?? 0) ? withPrice(g, t.pl.price, t.pl.scope, from) : g; }) }));
        setPricePlan({ at: new Date().toISOString(), applied: todo.map(({ pl, g }) => ({ id: g.id, from, name: g.name, price: pl.price, scope: pl.scope })) });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [saved.ready, planSaved.ready, pricePlan, planTick]);
    useEffect(() => {
        // تعديل أسعار متفق عليه: بيتحمل من خطة السيرفر بعد فتح التطبيق، والتفاصيل مش في الكود.
        // بيمشي مرة واحدة، وبيعدّل بس السعر اللي اتحط أوتوماتيك من نفس الخطة. أي سعر حطّه إيماد بنفسه ما بيتلمسش.
        if (!saved.ready || !planSaved.ready || !migrSaved.ready || !pricePlan || migr || PRICE_PLAN_LIVE === PRICE_PLAN_BUNDLED) return;
        const changed: string[] = []; const skipped: string[] = [];
        const targets = PRICE_PLAN_LIVE.filter((x) => MIGR_LIVE.targets.includes(x.name));
        let removed: NonNullable<Migr114>['removed'] = null;
        const renamedTo = MIGR_LIVE.rename[MIGR_LIVE.removed.group];
        const anas = data.students.find((x) => normAr(x.name) === normAr(MIGR_LIVE.removed.name) && data.groups.find((g) => g.id === x.groupId)?.name === MIGR_LIVE.removed.group);
        if (anas) removed = { student: anas, payments: data.payments.filter((p) => p.studentId === anas.id), grades: data.grades.filter((g) => g.studentId === anas.id) };
        const changedNames = new Set<string>();
        const nextGroups = data.groups.map((g0) => {
            const g = MIGR_LIVE.rename[g0.name] ? { ...g0, name: MIGR_LIVE.rename[g0.name] } : g0;
            const t = targets.find((x) => x.name === g0.name || (renamedTo && x.name === MIGR_LIVE.removed.group && g0.name === renamedTo)); if (!t) return g;
            const ents = priceEntries(g); const last = ents[ents.length - 1];
            const auto = pricePlan.applied.find((a) => a.id === g.id);
            if (!last || (auto && last.from === auto.from)) {
                const from = last ? last.from : todayStr();
                changedNames.add(g0.name);
                changed.push(Tf('{v0}: {v1} جنيه للحصة{v2}', { v0: g.name, v1: t.price, v2: t.scope === 'group' ? ' (الحصة الواحدة بتتحسب مرة للمجموعة)' : t.scope === 'each' ? ' لكل واحد' : '' }));
                return { ...g, lessonFee: t.price, feeScope: t.scope, priceHistory: [...ents.filter((e) => e !== last), { from, price: t.price, scope: t.scope }] };
            }
            skipped.push(Tf('{v0}: عندها سعر انت حطيته قبل كده، ما اتغيرش. غيره من تعديل المجموعة لو عايز.', { v0: g.name }));
            return g;
        });
        update((d) => ({ ...d, groups: nextGroups, students: anas ? d.students.filter((x) => x.id !== anas.id) : d.students, payments: anas ? d.payments.filter((p) => p.studentId !== anas.id) : d.payments, grades: anas ? d.grades.filter((g) => g.studentId !== anas.id) : d.grades }));
        setPricePlan({ ...pricePlan, applied: pricePlan.applied.map((a) => { const t = targets.find((x) => x.name === a.name); const nm = MIGR_LIVE.rename[a.name] ?? a.name; return t && changedNames.has(a.name) ? { ...a, name: nm, price: t.price, scope: t.scope } : { ...a, name: nm }; }) });
        setMigr({ done: true, changed, skipped, removed });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [saved.ready, planSaved.ready, migrSaved.ready, pricePlan, migr, planTick]);
    const [checksOn, setChecksOn] = useLocalState<boolean>('er4.sessioncheck.enabled', true);

    useEffect(() => {
        document.documentElement.dataset.theme = theme;
        document.documentElement.dataset.accent = accent;
    }, [theme, accent]);

    // ترحيل لمرة واحدة: لو التنبيهات كانت مفعلة بالوضع القديم (كل الحصص قبلها بـ ٢٠ دقيقة)،
    // بنحولها لاختيارات صريحة لكل حصة بنفس التوقيت، عشان مفيش تنبيه يضيع ولا يتكرر.
    const migratedRef = useRef(false);
    useEffect(() => {
        if (migratedRef.current || !schedule) return;
        migratedRef.current = true;
        const legacy = localStorage.getItem('er4.reminders');
        if (legacy !== null) localStorage.removeItem('er4.reminders');
        if (legacy === 'on' && Object.keys(reminders).length === 0) {
            const now = Date.now();
            const seed: ReminderMap = {};
            for (const s of schedule.sessions) {
                const [y, mo, da] = s.d.split('-').map(Number);
                const start = new Date(y, mo - 1, da, Math.floor(s.start / 60), s.start % 60, 0).getTime();
                if (start - 20 * 60 * 1000 > now) seed[sessionKey(s)] = 20;
            }
            if (Object.keys(seed).length > 0) setReminders(seed);
        }
    }, [schedule]);
    const [tempSessions, setTempSessions] = useLocalState<RealSession[]>('er4.tempsessions.v1', []);
    const effectiveSchedule = useMemo(() => {
        const base = applyGroupSlots(schedule, data.groups);
        if (!base || tempSessions.length === 0) return base;
        const have = new Set(base.sessions.map(sessionKey));
        const extra = tempSessions.filter((t) => !have.has(sessionKey(t)));
        if (extra.length === 0) return base;
        return { ...base, sessions: [...base.sessions, ...extra].sort((a, b) => (a.d === b.d ? a.start - b.start : a.d < b.d ? -1 : 1)) };
    }, [schedule, data.groups, tempSessions]);
    // حصة مؤقتة: تبدأ دلوقتي لمرة واحدة من غير ما تغيّر الجدول الأسبوعي. بتتخزن لوحدها (er4.tempsessions.v1) عشان تحديث المواعيد من السيرفر ميمسحهاش.
    const startTempLesson = (g: GroupT) => {
        const now = cairoNow();
        const past = effectiveSchedule?.sessions.filter((x) => x.name === g.name) ?? [];
        const dur = past.length > 0 ? past[0].end - past[0].start : 60;
        const s: RealSession = { d: now.date, name: g.name, start: now.mins, end: now.mins + dur, online: g.online ?? undefined };
        setTempSessions((p) => [...p, s]);
        setSessionState((p) => ({ ...p, [sessionKey(s)]: { st: 'running' } }));
        setTempPick(false);
        setFabOpen(false);
        navigate('/');
    };
    // لو مواعيد اتغيرت (تعديل مجموعة أو تحديث من التقويم): التنبيه بتنتقل للميعاد الجديد لنفس اليوم،
    // والمفاتيح القديمة بتتمسح — مفيش تنبيه قديم بيفضل ولا بيتكرر.
    useEffect(() => {
        if (!effectiveSchedule) return;
        const keys = new Set(effectiveSchedule.sessions.map(sessionKey));
        const today = cairoNow().date;
        const next: ReminderMap = {};
        let changed = false;
        for (const [k, mins] of Object.entries(reminders)) {
            if (keys.has(k)) { next[k] = mins; continue; }
            const [d, name] = k.split('|');
            if (d < today) { changed = true; continue; }
            const moved = effectiveSchedule.sessions.find((x) => x.d === d && x.name === name)
                ?? effectiveSchedule.sessions.find((x) => x.name === name && x.d >= today);
            if (moved) next[sessionKey(moved)] = mins;
            changed = true;
        }
        if (changed) setReminders(next);
    }, [effectiveSchedule]);
    // على الموبايل (APK): التنبيهات بتتسجل على الجهاز من اختياراتك، وبتتحدث كل ما تغيرها أو تفتح التطبيق.
    useEffect(() => {
        if (!isNative || !effectiveSchedule) return;
        let school: SchoolSlot[] = initSchool();
        try { const v = JSON.parse(localStorage.getItem('er4.school.v2') ?? 'null'); if (Array.isArray(v)) school = v; } catch { /* ignore */ }
        const auto = upcomingSessions(effectiveSchedule, data.groups, data.students, school, 14);
        const seen = new Set<string>();
        const sessions = [...effectiveSchedule.sessions, ...auto.map((x) => x.s)].filter((s) => { const k = sessionKey(s); if (seen.has(k)) return false; seen.add(k); return true; });
        const map: ReminderMap = {};
        for (const x of auto) map[sessionKey(x.s)] = x.min;
        void syncLocalReminders({ lastDate: effectiveSchedule.lastDate, sessions }, { ...map, ...reminders }).then(setPushState);
    }, [effectiveSchedule, reminders, data.groups]);
    // إشعارات قفل الحصة والتحصيل: بتتسجل على الموبايل وتتجدد مع أي تغيير في الجدول أو الحالة أو التفعيل.
    useEffect(() => {
        if (!isNative || !effectiveSchedule) return;
        void (async () => {
            if (checksOn) await syncSessionChecks(effectiveSchedule, sessionState);
            else await cancelSessionChecks(effectiveSchedule);
            await syncPaymentChases(effectiveSchedule, sessionState);
        })();
    }, [effectiveSchedule, sessionState, checksOn]);
    const update = (fn: (d: Data) => Data) => { if (saved.ready) setData(fn); };
    const routeProps = { data, update, ready: saved.ready };
    const [selectedStudent, setSelectedStudent] = useState('');
    const [editGroupId, setEditGroupId] = useState('');

    useEffect(() => {
        if (!token) return;
        void fetch(`${WORKER_URL}/plan`, { headers: { Authorization: `Bearer ${token}` } })
            .then((r) => (r.ok ? r.json() : null))
            .then((p) => {
                if (p && Array.isArray(p.plan)) {
                    PRICE_PLAN_LIVE = p.plan;
                    CARD_ALIAS_LIVE = p.alias ?? CARD_ALIAS_BUNDLED;
                    if (p.migr) MIGR_LIVE = p.migr;
                    try { localStorage.setItem('er4.plan.remote', JSON.stringify(p)); } catch { /* storage full — non-fatal */ }
                    setPlanTick((t) => t + 1);
                }
            })
            .catch(() => null);
    }, [token]);
    useEffect(() => {
        if (!token) return;
        void fetch(`${WORKER_URL}/schedule`, { headers: { Authorization: `Bearer ${token}` } })
            .then((r) => (r.ok ? r.json() : null))
            .then((s) => {
                if (s && Array.isArray(s.sessions)) {
                    setSchedule(s as Schedule);
                    try { localStorage.setItem('er4.schedule', JSON.stringify(s)); } catch { /* storage full — non-fatal */ }
                }
            })
            .catch(() => null);
    }, [token]);

    const unlock = () => {
        setLockMsg('...');
        void fetch(`${WORKER_URL}/unlock`, {
            method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: code.trim() }),
        }).then(async (r) => {
            if (!r.ok) { setLockMsg(T('الكود مش صح — اتأكد وابعتلي في الشات لو واقف.')); return; }
            const { token: t } = (await r.json()) as { token: string };
            localStorage.setItem('er4.token', t);
            setToken(t);
        }).catch(() => setLockMsg(T('مفيش نت — جرب تاني.')));
    };

    const clearReminders = () => {
        setPushState('...');
        setReminders({});
        if (isNative && effectiveSchedule) void cancelLocalReminders(effectiveSchedule).then(setPushState);
        else setPushState(T('اتمسحت تنبيهات الحصص.'));
    };

    const enablePush = () => {
        setPushState('...');
        void (async () => {
            try {
                const perm = await Notification.requestPermission();
                if (perm !== 'granted') { setPushState(T('الإشعارات متاحةاش — فعّلها من إعدادات المتصفح وارجع دوس هنا.')); return; }
                const reg = await navigator.serviceWorker.ready;
                const { key } = (await (await fetch(`${WORKER_URL}/vapid-key`)).json()) as { key: string };
                const padding = '='.repeat((4 - (key.length % 4)) % 4);
                const raw = atob((key + padding).replace(/-/g, '+').replace(/_/g, '/'));
                const keyBytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
                const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes });
                const r = await fetch(`${WORKER_URL}/subscribe`, {
                    method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(sub),
                });
                setPushState(r.ok ? T('الإشعارات شغالة ✅ هتوصلك قبل الحصة بحوالي ربع ساعة.') : T('حصلت مشكلة — ابعتلي في الشات.'));
            } catch {
                setPushState(T('حصلت مشكلة — ابعتلي في الشات.'));
            }
        })();
    };

    if (!token && !isNative) {
        return <FileCard lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
            <Header title="ER4" fact={T('نسخة أوفلاين')} intro={T('برنامجك لإدارة الطلبة والحصص — التطبيق ده خاص بيك، دوس الكود اللي وصلك وادخل.')} />
            <div className="em-brand"><img className="em-brand-logo" src={logo} alt={T('لوجو Herr Emad Rashad')} /><span className="em-brand-name" dir="ltr">Herr Emad Rashad</span><span className="em-brand-phone" dir="ltr">{BRAND_PHONE}</span></div>
            <Group label={T('كود الدخول')} heading>
                <input className="em-input" dir="ltr" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') unlock(); }} placeholder="××××××" />
                <FileButton variant="primary" disabled={!code.trim()} onClick={unlock}>{T('ادخل')}</FileButton>
                <Caption>{lockMsg}</Caption>
                {isNative ? <Caption>{T('أول دخول بس محتاج نت عشان التأكد من الكود — بعدها التطبيق بيشتغل كله من غير نت.')}</Caption> : null}
            </Group>
        </FileCard>;
    }

    return <FileCard lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
        <div className="em-brand em-brand-slim"><img className="em-brand-logo" src={logo} alt={T('لوجو Herr Emad Rashad')} /><span className="em-brand-app">ER4</span><span className="em-brand-name" dir="ltr">Herr Emad Rashad</span><span className="em-brand-phone" dir="ltr">{BRAND_PHONE}</span></div>
        <Routes>
            <Route path="/" element={<Home onEditGroup={setEditGroupId} migr={migr} setMigr={setMigr} plan={pricePlan} setPlan={setPricePlan} update={update} data={data} schedule={effectiveSchedule} reminders={reminders} setReminders={setReminders} sessionState={sessionState} setSessionState={setSessionState} checksOn={checksOn} setChecksOn={setChecksOn} />} />
            <Route path="/students" element={<Students {...routeProps} onSelect={setSelectedStudent} />} />
            <Route path="/student" element={<StudentProfile data={data} id={selectedStudent} onSelect={setSelectedStudent} />} />
            <Route path="/groups" element={<Groups {...routeProps} editRequest={editGroupId} onEditHandled={() => setEditGroupId('')} />} />
            <Route path="/payments" element={<Payments {...routeProps} />} />
            <Route path="/session-report" element={<SessionReport data={data} update={update} />} />
            <Route path="/report" element={<ReportBackup {...routeProps} />} />
            <Route path="/games" element={<GamesPage />} />
            <Route path="/settings" element={<>
        <Group label={T('تحديث البرنامج')} icon="267b" heading>
                <Caption>{Tf('النسخة دي: {v0}. التحديثات بتنزل أونلاين من غير ما تنزّل البرنامج تاني. خد نسخة احتياطية من «التقرير والنسخ» قبل أي تحديث.', { v0: BUILD_ID })}</Caption>
                <FileButton variant="ghost" disabled={otaBusy} onClick={() => void runOta()}>{otaBusy ? T('بيفحص…') : T('افحص التحديث')}</FileButton>
                <FileButton variant="ghost" disabled={otaBusy} onClick={() => { if (window.confirm(T('ترجع للنسخة المدمجة في التطبيق؟ بتمسح التحديثات المنزّلة بس، ومحدش بيمسح بياناتك. خد نسخة احتياطية الأول لو مش واثق.'))) void resetOta(); }}>{T('ارجع للنسخة المدمجة')}</FileButton>
                {otaInfo.stagedId ? <FileButton variant="primary" disabled={otaBusy} onClick={() => void applyOta()}>{T('شغّل التحديث المنزّل دلوقتي')}</FileButton> : null}
                {otaInfo.line ? <Caption>{otaInfo.line}</Caption> : null}
                {ota ? <Caption>{ota.msg}</Caption> : null}
            </Group>
        <Group label={T('المظهر')} icon="1f3a8" heading>
                <Field label={T('الوضع')}>
                    <Seg options={[{ value: 'light', label: <><img className="em-ico" src="icons/2600.png" alt="" />{T('فاتح')}</> }, { value: 'dark', label: <><img className="em-ico" src="icons/1f319.png" alt="" />{T('غامق')}</> }]} value={theme} onChange={setTheme} />
                </Field>
                <Field label={T('اللغة')}>
                    <Seg options={LANGS.map((l) => ({ value: l.id, label: l.name }))} value={lang} onChange={(v) => setLangState(v as Lang)} />
                </Field>
                <Field label={T('اللون الأساسي')}>
                    <div className="em-swatches">
                        {ACCENTS.map((a) => (
                            <button key={a.id} type="button" className={a.id === accent ? 'em-swatch is-on' : 'em-swatch'} style={{ background: a.color }} title={a.name} aria-label={a.name} onClick={() => setAccent(a.id)} />
                        ))}
                    </div>
                </Field>
                <Caption>{T('اختيارك بيتحفظ على الموبايل وبيشتغل من غير نت.')}</Caption>
            </Group>
    
        <Group label={T('البيانات والتنبيهات')} icon="1f4be" heading>
                <Caption>{T('بياناتك بتتحفظ على الموبايل ده بس — مسح بيانات التطبيق أو إزالته بيمسحها، ومفيش مزامنة بين الأجهزة. خد نسخة احتياطية من صفحة التقرير والنسخ كل فترة.')}</Caption>
                <FileButton variant="ghost" disabled={!saved.ready} onClick={() => setData(REAL)}>{T('ارجع للبيانات الأساسية')}</FileButton>
                {saved.message && saved.message !== '' && !saved.ready ? <Caption>{saved.message}</Caption> : null}
                {isNative && Object.keys(reminders).length > 0 ? <FileButton variant="ghost" onClick={clearReminders}>{T('امسح كل التنبيهات')}</FileButton> : null}
                {!isNative ? <FileButton variant="primary" onClick={enablePush}>{E('1f514')}{T('فعّل إشعارات الحصص')}</FileButton> : null}
                {isNative && !token ? <>
                    <Caption>{T('تحديث المواعيد من النت (اختياري): التطبيق شغال كله من غير نت بالمواعيد المحفوظة لحد ٢٣ ديسمبر ٢٠٢٦. لو عايز تجدد المواعيد من التقويم، دوس كود الدخول هنا وانت متصل.')}</Caption>
                    <input className="em-input" dir="ltr" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} placeholder={T('كود الدخول (اختياري)')} />
                    <FileButton variant="ghost" disabled={!code.trim()} onClick={unlock}>{T('اربط بالجدول المباشر')}</FileButton>
                    <Caption>{lockMsg}</Caption>
                </> : null}
                <Caption>{pushState}</Caption>
                {isNative ? <Caption>{T('التنبيهات بتتسجل على موبايلك بالوقت اللي بتختاره لكل حصة من مجموعة «تنبيهات الحصص» في الرئيسية، وبتشتغل من غير نت وبتفضل محفوظة لحد ميعادها. لو إعدادات البطارية وقفت التطبيق ممكن تتأخر — خلّي er4 من غير تقييد في إعدادات البطارية.')}</Caption> : null}
            </Group>
        <Group label={T('عن المواعيد والتزامن')} icon="23f0" heading>
            <Caption>{T('مواعيد حصصك متسجلة من تقويمك بتوقيت القاهرة، وحالة «ميعادها دلوقتي» في الرئيسية معناها إن الميعاد المتسجل جه — مش تأكيد إن الحصة بدأت فعلًا.')}</Caption>
            <ScheduleRefresh />
        </Group>
            </>} />
        </Routes>
        <nav className="file-nav em-nav" aria-label={T('أقسام البرنامج')}>
            <button type="button" className={'em-fab' + (fabOpen ? ' is-open' : '')} aria-label={T('إجراءات سريعة')} aria-expanded={fabOpen} onClick={() => setFabOpen((o) => !o)}><Ic n="plus" s={26} w={2.2} /></button>
            <div className="em-nav-tabs">
            <NavLink to="/" end><Ic n="home" />{T('الرئيسية')}</NavLink>
            <NavLink to="/students"><Ic n="cap" />{T('الطلبة')}</NavLink>
            <NavLink to="/groups"><Ic n="users" />{T('المجموعات')}</NavLink>
            <NavLink to="/payments"><Ic n="card" />{T('المدفوعات')}</NavLink>
            <NavLink to="/report"><Ic n="chart" />{T('التقرير والنسخ')}</NavLink>
            <NavLink to="/games"><Ic n="game" />{T('الألعاب')}</NavLink>
            <NavLink to="/settings"><Ic n="gear" />{T('الإعدادات')}</NavLink>
            </div>
        </nav>
        {fabOpen ? <div className="em-fab-sheet" role="menu">
            <Link to="/students?add=1" role="menuitem"><Ic n="cap" s={18} />{T('طالب جديد')}</Link>
            <Link to="/session-report" role="menuitem"><Ic n="doc" s={18} />{T('تقرير حصة')}</Link>
            <Link to="/games" role="menuitem"><Ic n="game" s={18} />{T('لعبة جديدة')}</Link>
            <button type="button" role="menuitem" onClick={() => { setFabOpen(false); setTempPick(true); }}><Ic n="clock" s={18} />{T('ابدأ حصة مؤقتة')}</button>
        </div> : null}
        {tempPick ? <div className="em-sheet-overlay" role="dialog" aria-modal="true" aria-label={T('ابدأ حصة مؤقتة')} onClick={() => setTempPick(false)}>
            <div className="em-sheet" onClick={(e) => e.stopPropagation()}>
                <div className="em-sheet-grip" />
                <div className="em-sheet-head">
                    <div>
                        <div className="em-sheet-title">{T('ابدأ حصة مؤقتة')}</div>
                        <div className="em-sheet-sub">{T('حصة لمرة واحدة تبدأ دلوقتي، من غير ما تغيّر الجدول الأسبوعي.')}</div>
                    </div>
                    <button type="button" className="em-ghost" aria-label={T('قفل')} onClick={() => setTempPick(false)}>✕</button>
                </div>
                {data.groups.map((g) => <button key={g.id} type="button" className="em-ghost em-temp-pick" onClick={() => startTempLesson(g)}>{g.name}{g.online ? T(' · أونلاين') : ''}</button>)}
                <Caption>{T('هتظهر في «حصص النهاردة» وجدول الأسبوع بحالة «شغالة دلوقتي»، ومنها تقدر تنهيها أو تلغيها أو تسجل «اتدفعت» أو تبعت تقريرها. لما تنهيها بتتحسب في المدفوعات زي أي حصة اتاخدت.')}</Caption>
            </div>
        </div> : null}
        <Closing>{T('نسخة أوفلاين ٢٥ نوفمبر ٢٠٢٦ — بياناتك على جهازك بس، ومفيش حاجة بتتبعت لحد من غير ما تختار إنت. الأيقونات من Twemoji بترخيص CC-BY 4.0.')}</Closing>
    </FileCard>;
}
