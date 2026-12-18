import { groupCredit } from './group-credit';
import { brandName, brandPhone, brandProfile, setBrandProfile, setBrandSubject } from './brand';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Callout, Caption, Closing, CopyButton, FileButton, FileCard, Group, Header, Ic, Link, NavLink, Route, Routes, useLocalState } from './kit';
import { connect as syncConnect, disconnect as syncDisconnect, getCfg as syncCfg, newCode as newSyncCode, normCode, syncOnce } from './sync';
import { driveConnect, driveDisconnect, drivePush, getDriveCfg, googleSignInToken } from './sync-drive';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { T, Tf, digits, getLang, setLang, LANGS, stripEmoji } from './i18n';
import './i18n.extra';
import type { Lang } from './i18n';
import { GamesPage, BUILTIN_GAMES } from './games/GamesPage';
import { Hallo48Page, runsFor, gameName, wrongLine } from './games/Hallo48Page';
import type { GameRun } from './games/Hallo48Page';
import { WortspielPage } from './games/WortspielPage';
import { GUEST, HAS_LOCAL_DATA, OWNER, PUBLIC_SHARE } from './variant';
import { HomeHomeworkCard, PortalPage, intlNum, pushReport, studentPortalLink, rotatePortalLink, revokePortalStudent } from './portal';
import { FeedPage, HomeFeedCard } from './feed';
import { CallPage, callLink, studentRoom } from './call';
import { CertsPage, HomeCertsCard } from './certs';
import { ParentReportPage } from './parentReport';
import { HomeSchoolCard, SchoolPage } from './school';
import type { SchoolData } from './school';
import { ComplaintsPage, StaffPage } from './staff';
import type { StaffData } from './staff';
import type { CertRec } from './certs';
import { CoursePage } from './course';
import { IbadaPage, AdhanSync, mergeAyahPages, HomePrayerCard, ibadaEnabled, prayerTimes, cairoYMD } from './ibada';
import { installApkUpdate, openInstallSettings, installApkInApp, installApkBest, onInstallResult, installFailText, installedVersion } from './apkupdate';
import { pushWidget } from './widget';
import { BUILD_ID, OTA_BASE, checkForUpdate, lastCheck, markReady, resetToBuiltIn, describeOta, applyStaged, probeUpdate, latestVersion, feedApk, otaError } from './updater';
import type { OtaStatus, OtaInfo } from './updater';
import { updStart, updEnd, updLines } from './updlog';
import logo from './logo.png';
// نسخة الضيف بتستخدم لوجو محايد (مش لوجو عماد الشخصي).
const brandLogo: string = GUEST ? 'logo-guest.png' : logo;
import { useBackClose, leaveThrough } from './backstack';
import { LocalNotifications } from '@capacitor/local-notifications';
import { backupStatus, pickBackupFolder, shareFile, shareText, stripDataUrl, writeBackup, apkVersion } from './backup';
import { weekImage } from './weekExport';
import { blobToBase64, deleteFile, getFile, listFiles, putFile } from './files';
import { extractJson, mapGluck } from './gluckImport';
import { dn, dnS } from './latin';
import { arToEn } from './translit';
import { netAllows, isNative, syncLocalReminders, cancelLocalReminders, syncSessionChecks, cancelSessionChecks, syncPaymentChases, sessionKey, syncKahf, syncDua, duaAt, duaExactOk, duaOpenExact, duaStatus, hasDuaNative, scheduleHomeworkReminder, syncAyah, ayahStatus, hasAyahNative, ayahOverlay, ayahOpenOverlay, ayahBattery, ayahOpenBattery, ayahSeek, ayahResetCounter, rotMinutes, ROT_MINUTES, winFrom, winTo, duaWindow, playServicesOk, hasAdhOverlay, previewAdhOverlay, setQuiet, quietStatus, duaSlot } from './native';
import type { ReminderMap, SessionStateMap } from './native';

type Student = { id: string; name: string; en?: string; pkg?: { n: number; from: string }; phone: string; parentPhone?: string; groupId: string; female?: boolean; payMode?: 'lesson' | 'month' };
type GroupT = { id: string; name: string; day: string; time: string; fee: number; online?: boolean; onlineLink?: string; place?: string; lessonFee?: number; lessonFeeFrom?: string; priceHistory?: { from: string; price: number; scope?: 'each' | 'group' }[]; feeScope?: 'each' | 'group'; slots?: { dow: number; time: string }[]; remMin?: number; waGroup?: string };
type Session = { id: string; groupId: string; date: string; records: Record<string, boolean>; mode?: 'online' | 'offline' };
type Homework = { id: string; groupId: string; title: string; due: string; done: Record<string, boolean> };
type Grade = { id: string; studentId: string; exam: string; score: number; outOf: number };
type Payment = { id: string; studentId: string; month: string; amount: number; paid: boolean; paidDue?: number; reconDone?: boolean; reconPrevPaid?: boolean };
type GroupPayment = { id: string; groupId: string; month: string; paid: boolean; amount?: number; lessonKeys?: string[] };
type Waiver = { id: string; studentId: string; month: string; amount: number; at: string };
// ملاحظة حرة على الطالب: نص ووقت، بتفضل في ملفه وبتنمسح لوحده. تدبير أستاذ شخصي، مش داخل تقرير ولي الأمر.
type NoteRec = { id: string; sid: string; at: string; text: string };
type Data = { course?: Record<string, import('./course').CourseRec>; students: Student[]; groups: GroupT[]; sessions: Session[]; homework: Homework[]; grades: Grade[]; payments: Payment[]; groupPayments?: GroupPayment[]; waivers?: Waiver[]; notes?: NoteRec[]; certs?: CertRec[]; periods?: SchoolData['periods']; lessons?: SchoolData['lessons']; staff?: StaffData['staff']; staffDays?: StaffData['staffDays']; complaints?: StaffData['complaints'] };

// Fresh installations have no seed data. Existing local data is loaded by useLocalState.
const REAL: Data = { groups: [], students: [], sessions: [], homework: [], grades: [], payments: [] };

const MONTHS_L: Record<Lang, string[]> = {
    ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
};
const MONTHS = () => MONTHS_L[getLang()];

const uid = () => Math.random().toString(36).slice(2, 10);
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const monthStr = () => todayStr().slice(0, 7);
// آخر شهر اختاره في «مدفوعات الشهر» — عشان ما يحتاجش يختاره كل مرة.
const PAY_MONTH_KEY = 'er4.pay.month';
const monthName = (m: string) => { const [y, mm] = m.split('-'); return `${MONTHS()[Number(mm) - 1] ?? m} ${digits(y)}`; };
const dayName = (d: string) => { const [y, m, dd] = d.split('-'); return `${digits(Number(dd))} ${MONTHS()[Number(m) - 1] ?? ''} ${digits(y)}`; };
/** سطر محاولة تحديث بكلام مفهوم: الوقت + وصلت لفين، من غير رموز ولا أرقام نسخ. */
function updLineText(raw: string): string {
    const t = (raw.match(/\b\d{1,2}:\d{2}/) ?? [''])[0];
    const failed = raw.includes('✗');
    const base = failed ? 'محاولة تحديث ماكملتش' : 'محاولة تحديث خلصت';
    return t ? `${base} · ${t}` : base;
}

const pounds = (n: number) => (getLang() === 'ar' ? Tf('{v0} جنيه', { v0: digits(n) }) : `${n} EGP`);
// تاريخ السعر: كل سعر ليه تاريخ بداية. الحصة بتتحسب بالسعر اللي كان ساري يوم الحصة، وتغيير السعر مبيغيرش الحصص اللي قبله. الحصص قبل أول تاريخ مش بتتحسب بالحصة.
type PriceEntry = { from: string; price: number; scope?: 'each' | 'group' };
const priceEntries = (g: GroupT): PriceEntry[] => (g.priceHistory ?? ((g.lessonFee ?? 0) > 0 ? [{ from: g.lessonFeeFrom ? `${g.lessonFeeFrom}-01` : '0000-00-00', price: g.lessonFee as number, scope: g.feeScope }] : [])).slice().sort((a, b) => a.from.localeCompare(b.from));
const priceAt = (g: GroupT, date: string): number | null => { let r: number | null = null; priceEntries(g).forEach((e) => { if (e.from <= date && e.price > 0) r = e.price; }); return r; };
const isPrivateGroup = (d: { students: Student[] }, gid: string): boolean => d.students.filter((x) => x.groupId === gid).length === 1;
const withPrice = (g: GroupT, price: number, scope: 'each' | 'group' | undefined, from: string): GroupT => ({ ...g, lessonFee: price, feeScope: scope, priceHistory: [...priceEntries(g).filter((e) => e.from !== from), { from, price, scope }] });
// الأسعار اللي قالها بتاعت 25 نوفمبر: بتتطبق بضغطة زر واحدة وبعد تأكيد، وعلى المجموعات اللي لسه ملهاش سعر حصة بس (مفيش كتابة فوق أي سعر اتحط).
const PRICE_PLAN_BUNDLED: { name: string; price: number; scope?: 'each' | 'group' }[] = [];

// الخطة الحقيقية بتيجي من السيرفر بعد فتح التطبيق (auth) وبتتخزن محلي — النسخة المنشورة مفيهاش أسامي.
let PRICE_PLAN_LIVE: { name: string; price: number; scope?: 'each' | 'group' }[] = PRICE_PLAN_BUNDLED;
type MigrCfg = { targets: string[]; rename: Record<string, string>; removed: { name: string; group: string } };
let MIGR_LIVE: MigrCfg = { targets: [], rename: {}, removed: { name: '', group: '' } };
const feeLine = (g: GroupT, count: number): React.ReactNode => {
    const scope = g.feeScope === 'group' ? T('للمجموعة كلها') : g.feeScope === 'each' ? T('لكل طالب') : null;
    if ((g.lessonFee ?? 0) > 0) return <> · <bdi>{pounds(g.lessonFee as number)}</bdi>{T(' للحصة')}{count >= 2 ? (scope ? <> · {scope}</> : <>{T('· (حدد: لكل طالب ولا للمجموعة)')}</>) : null}</>;
    if (g.fee > 0) return <>{T('· مبلغ قديم متسجل')}<bdi>{pounds(g.fee)}</bdi></>;
    return null;
};
const normAr = (v: string) => v.replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
const pct = (a: number, b: number) => (b === 0 ? '—' : `${Math.round((a / b) * 100)}٪`);

function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return <label className="em-field"><span className="em-field-label">{label}</span>{children}</label>;
}

/** صف إعداد: الاسم + زرار حالة واحد جنبه. الشكل نفسه بيقول شغال ولا مش شغال. */
function StateBtn({ on, onTap }: { on: boolean; onTap: () => void }) {
    return <button type="button" className={'em-statebtn' + (on ? ' is-on' : '')} role="switch" aria-checked={on}
        onClick={onTap}>
        <span className="em-statebtn-dot" aria-hidden="true" />
        <span>{on ? T('شغال') : T('مش شغال')}</span>
    </button>;
}
function SetRow({ label, on, onTap, children }: { label: string; on?: boolean; onTap?: () => void; children?: React.ReactNode }) {
    return <div className="em-setrow">
        <span className="em-setrow-label">{label}</span>
        <span className="em-setrow-side">{children ?? (on !== undefined && onTap ? <StateBtn on={on} onTap={onTap} /> : null)}</span>
    </div>;
}

/** جولة تعريفية: كارت صغير فوق الشريط بيمشي على الشاشات الحقيقية. مش بيقفل البرنامج، ومش بيشغّل صوت. */
const TOUR_STEPS: { path: string; sec?: string; icon: string; title: string; sub: string }[] = [
    { path: '/', icon: 'home', title: 'الرئيسية', sub: 'حصص النهاردة، والحصة الجاية، وجدول الأسبوع.' },
    { path: '/students', icon: 'cap', title: 'الطلبة والمجموعات', sub: 'كل طالب ودرجاته ومدفوعاته من هنا.' },
    { path: '/course', icon: 'book', title: 'الدروس', sub: 'تقدم كل طالب في الكورس.' },
    { path: '/ibada', sec: 'adhkar', icon: 'vol', title: 'الأذكار', sub: 'كروت الصباح والمساء بتظهر في وقتها.' },
    { path: '/ibada', sec: 'pray', icon: 'clock', title: 'مواقيت الصلاة والأذان', sub: 'المواقيت والأذان في مكان واحد.' },
    { path: '/ibada', sec: 'quran', icon: 'book', title: 'المصحف', sub: 'اسمع السورة، ونزّلها على الجهاز مرة واحدة.' },
    { path: '/portal', icon: 'doc', title: 'الواجبات', sub: 'ابعت واجب من البورتال، والطالب بيحله من عنده.' },
];

function Tour() {
    const nav = useNavigate();
    const loc = useLocation();
    const [done, setDone] = useLocalState<boolean>('er4.tour.done', false);
    const [i, setI] = useState(-1);
    useEffect(() => {
        if (done) return;
        const t = window.setTimeout(() => setI((v) => (v < 0 ? 0 : v)), 1400);
        return () => window.clearTimeout(t);
    }, [done]);
    useEffect(() => {
        const start = () => setI(0);
        window.addEventListener('er4-tour-start', start);
        return () => window.removeEventListener('er4-tour-start', start);
    }, []);
    const step = i >= 0 && i < TOUR_STEPS.length ? TOUR_STEPS[i] : null;
    const stepPath = step ? step.path : '';
    const stepSec = step && step.sec ? step.sec : '';
    useEffect(() => {
        if (!stepPath) return undefined;
        if (stepSec) { try { localStorage.setItem('er4.ibada.sec', JSON.stringify(stepSec)); } catch { /* ignore */ } }
        if (loc.pathname !== stepPath) nav(stepPath);
        if (!stepSec) return undefined;
        const t = window.setTimeout(() => { window.dispatchEvent(new CustomEvent('er4-tour-sec', { detail: stepSec })); }, 280);
        return () => window.clearTimeout(t);
    }, [stepPath, stepSec, nav, loc.pathname]);
    useEffect(() => {
        if (!step) { document.body.classList.remove('em-tour-on'); return undefined; }
        document.body.classList.add('em-tour-on');
        return () => document.body.classList.remove('em-tour-on');
    }, [step]);
    if (!step) return null;
    const last = i + 1 >= TOUR_STEPS.length;
    const finish = () => { setDone(true); setI(-1); };
    return <div className="em-tour" role="dialog" aria-label={T('جولة تعريفية')}>
        <div className="em-tour-head">
            <span className="em-tour-ic"><Ic n={step.icon} s={18} /></span>
            <span className="em-tour-title">{T(step.title)}</span>
            <span className="em-tour-count">{digits(i + 1)} / {digits(TOUR_STEPS.length)}</span>
        </div>
        <div className="em-tour-sub">{T(step.sub)}</div>
        <div className="em-tour-btns">
            <button type="button" className="em-tour-next" onClick={() => { if (last) finish(); else setI(i + 1); }}>{last ? T('خلصنا') : T('التالي')}</button>
            <button type="button" className="em-tour-skip" onClick={finish}>{T('تخطّي')}</button>
        </div>
    </div>;
}

function Seg({ options, value, onChange, disabled }: { options: { value: string; label: React.ReactNode }[]; value: string; onChange: (v: string) => void; disabled?: boolean }) {
    return <div className="em-seg" role="group">
        {options.map((o) => <button key={o.value} type="button" disabled={disabled}
            className={'em-seg-btn' + (o.value === value ? ' is-on' : '')}
            onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>;
}

// واتساب: بيفتح محادثة الرقم المسجّل ومعاه الرسالة جاهزة لو متبعوتة — عماد بيراجع ويبعت
// بنفسه، البرنامج مبيبعتش لحد لوحده. لو فيه أكتر من رقم مسجّل (طالب + ولي أمر، أو رقمين
// في نفس الخانة) بيظهر اختيار بالأرقام، مفيش توجيه صامت لأول رقم.
type WaTarget = { num: string; who: string; kind?: 'num' | 'user' };
// الخانة بقت تقبل رقم أو يوزر واتساب (@name) — بعض أولياء الأمور رقمهم مش ظاهر.
const USER_RE = /^@?([a-zA-Z][a-zA-Z0-9._]{2,34})$/;
function splitNums(raw?: string): string[] {
    if (!raw) return [];
    return raw.split('/').map((p) => (/[a-zA-Z]/.test(p) ? '' : p.replace(/[^0-9]/g, ''))).filter((n) => n.length > 0);
}
function splitUsers(raw?: string): string[] {
    if (!raw) return [];
    const out: string[] = [];
    for (const part of raw.split('/')) {
        const m = USER_RE.exec(part.trim());
        if (m && !out.includes(m[1])) out.push(m[1]);
    }
    return out;
}
function waTargets(s: Student): WaTarget[] {
    const out: WaTarget[] = [];
    for (const n of splitNums(s.phone)) out.push({ num: n, who: T('الطالب') });
    for (const n of splitNums(s.parentPhone)) out.push({ num: n, who: T('ولي الأمر') });
    for (const u of splitUsers(s.phone)) out.push({ num: u, who: T('الطالب'), kind: 'user' });
    for (const u of splitUsers(s.parentPhone)) out.push({ num: u, who: T('ولي الأمر'), kind: 'user' });
    return out;
}
// أرقام ولي الأمر بس — التذكير بالدفع بيروح لولي الأمر مش للطالب.
function parentTargets(s: Student): WaTarget[] {
    return [...splitNums(s.parentPhone).map((n) => ({ num: n, who: T('ولي الأمر') })), ...splitUsers(s.parentPhone).map((u) => ({ num: u, who: T('ولي الأمر'), kind: 'user' as const }))];
}
async function copyText(t: string): Promise<boolean> {
    try { await navigator.clipboard.writeText(t); return true; } catch { /* fallback */ }
    try {
        const ta = document.createElement('textarea');
        ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, t.length);
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
    } catch { return false; }
}
// يوزر الواتساب مش بيشتغل في wa.me؛ بنفتح شير واتساب والرسالة جاهزة وبننسخ اليوزر عشان يختاره من البحث.
function waUserLink(text?: string): string {
    return 'https://api.whatsapp.com/send' + (text && text.trim() ? '?text=' + encodeURIComponent(text) : '');
}
// رسالة تذكير بالدفع بنفس أسلوب رسايله لولي الأمر.
function payMsg(name: string, amount: number): string {
    return [
        'السلام عليكم ورحمة الله وبركاته يا فندم 👋',
        `تذكير بسيط بمستحق حصص الألماني لـ ${name}: ${amount} جنيه.`,
        'ولو فيه أي استفسار أنا تحت أمر حضرتك.',
        `مع تحيات: *${brandName()}* 🇩🇪`,
    ].join('\n');
}
function waLink(num: string, text?: string): string {
    // الرقم لازم يكون بالكود الدولي وإلا واتساب بيقول إن الرقم ناقصه كود الدولة.
    return `https://wa.me/${intlNum(num)}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
function WaPicker({ targets, text, label, variant, aria }: { targets: WaTarget[]; text?: string; label: React.ReactNode; variant?: 'plain'; aria?: string }) {
    const [open, setOpen] = useState(false);
    const [copied, setCopied] = useState('');
    const cls = variant === 'plain' ? 'em-ghost em-wa-plain' : 'em-ghost em-wa';
    const pick = async (t: WaTarget) => {
        const ok = await copyText('@' + t.num);
        if (ok) { setCopied(t.num); window.setTimeout(() => setCopied(''), 1800); }
        window.open(waUserLink(text), '_blank');
    };
    if (targets.length === 0) return null;
    if (targets.length === 1) {
        const t = targets[0];
        return t.kind === 'user'
            ? <button type="button" className={cls} aria-label={aria} title={aria} onClick={() => void pick(t)}>{copied === t.num ? T('اتنسخ اليوزر ✅') : label}</button>
            : <a className={cls} aria-label={aria} title={aria} href={waLink(t.num, text)} target="_blank" rel="noopener noreferrer">{label}</a>;
    }
    return <span className="em-wa-wrap">
        <button type="button" className={cls} aria-expanded={open} aria-label={aria} title={aria} onClick={() => setOpen(!open)}>{label}</button>
        {open ? <span className="em-wa-list" role="menu">
            {targets.map((t) => t.kind === 'user'
                ? <button key={'u' + t.num} type="button" className={cls} role="menuitem" onClick={() => void pick(t)}>{t.who} <bdi dir="ltr">@{t.num}</bdi>{copied === t.num ? ' ✅' : ''}</button>
                : <a key={t.num} className={cls} role="menuitem" href={waLink(t.num, text)} target="_blank" rel="noopener noreferrer">{t.who} <bdi dir="ltr">{t.num}</bdi></a>)}
        </span> : null}
    </span>;
}

// زرار «ابعت للأهل» في نتايج الألعاب: بيدوّر على الطالب بالاسم (الاسم الكامل أو الأول)، وبيفتح واتساب لرقم ولي أمره والنتيجة جاهزة.
// البرنامج مبيبعتش لوحده — عماد بيدوس إرسال بنفسه. لو أكتر من طالب بنفس الاسم بيظهر اختيار باسم كل طالب.
// يتحدد وقت البناء: 'send' = الرفع للبوابة مع زرار واتساب بس، 'button' = زرار «ارفع لصفحة الطالب» بس. النسخ لوحده مبيرفعش حاجة أبدًا.
const PORTAL_PUSH: 'send' | 'button' = import.meta.env.VITE_PORTAL_PUSH === 'button' ? 'button' : 'send';
const nameKey = (s: string): string => s.replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim().toLowerCase();
function SendToParent({ students, name, text }: { students: Student[]; name: string; text: string }) {
    const k = nameKey(name);
    if (!k) return null;
    const hit = students.filter((s) => [s.name, s.name.trim().split(/\s+/)[0], s.en ?? '', (s.en ?? '').trim().split(/\s+/)[0]].some((x) => x && nameKey(x) === k));
    const targets: WaTarget[] = [];
    for (const s of hit) for (const t of parentTargets(s)) if (!targets.some((x) => x.num === t.num)) targets.push({ ...t, who: hit.length > 1 ? `${s.name} · ${t.who}` : t.who });
    if (!targets.length) return null;
    return <WaPicker targets={targets} text={text} label={<><Ic n="chat" s={15} />{T('ابعت للأهل')}</>} />;
}

/** شارة الحرف في صفوف الطلبة والمدفوعات: حرف المجموعة + رقم الطالب جواها. عرض بس، من غير أي تغيير في البيانات. */
function Av({ st, data }: { st: Student; data: Data }) {
    const g = groupOf(data, st.groupId);
    const mates = data.students.filter((x) => x.groupId === st.groupId);
    const idx = Math.max(1, mates.findIndex((x) => x.id === st.id) + 1);
    const last = (g?.name ?? '').trim().split(/\s+/).pop() ?? '';
    const letter = last.length > 0 && last.length <= 2 ? last : (st.name.trim()[0] ?? '•');
    const txt = mates.length > 1 ? letter + String(idx) : letter;
    return <span className={'x-av x-av-' + (idx % 5)} aria-hidden="true">{txt}</span>;
}

function Item({ title, sub, children, av }: { title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode; av?: React.ReactNode }) {
    const main = <div className="em-item-main"><strong>{title}</strong>{sub ? <span className="em-item-sub">{sub}</span> : null}</div>;
    return <div className={'em-item' + (av ? ' x-item-av' : '')}>
        {av ? <div className="x-item-lead">{av}{main}</div> : main}
        {children}
    </div>;
}

function Stat({ num, label, onTap }: { num: React.ReactNode; label: React.ReactNode; onTap?: () => void }) {
    const body = <><span className="em-stat-num">{num}</span><span className="em-stat-label">{label}</span></>;
    // الكارت اللي بيفتح تفاصيل بيبقى زرار، عشان يبان إنه بيتدوس عليه.
    return onTap
        ? <button type="button" className="em-stat is-tap" onClick={onTap}>{body}</button>
        : <div className="em-stat">{body}</div>;
}

// رسم تقدم الدرجات: من أقدم اختبار لأحدثه. الأرقام جوه bdi عشان الاتجاه.
function ProgressChart({ points }: { points: { label: string; pct: number }[] }) {
    if (points.length < 2) return null;
    const W = 320, H = 108, P = 12;
    const n = points.length;
    const x = (i: number) => W - P - (i * (W - 2 * P)) / (n - 1); // الاتجاه من اليمين للشمال زي العربي
    const y = (v: number) => H - P - (Math.max(0, Math.min(100, v)) / 100) * (H - 2 * P);
    const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.pct).toFixed(1)}`).join(' ');
    const area = `${line} L${x(n - 1).toFixed(1)},${H - P} L${x(0).toFixed(1)},${H - P} Z`;
    const last = points[n - 1];
    return <div className="em-chart">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={T('رسم تقدم الدرجات')}>
            <defs><linearGradient id="emChG" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2563eb" stopOpacity="0.26" />
                <stop offset="100%" stopColor="#2563eb" stopOpacity="0.02" />
            </linearGradient></defs>
            {[0, 50, 100].map((v) => <line key={v} x1={P} x2={W - P} y1={y(v)} y2={y(v)} className="em-chart-grid" />)}
            <path d={area} fill="url(#emChG)" />
            <path d={line} className="em-chart-line" fill="none" />
            {points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.pct)} r={i === n - 1 ? 5 : 3.4} className={i === n - 1 ? 'em-chart-dot is-last' : 'em-chart-dot'} />)}
        </svg>
        <div className="em-chart-foot">
            <span className="em-chart-legend">{points[0].label}</span>
            <span className="em-chart-last"><bdi dir="ltr">{pct(last.pct, 100)}</bdi></span>
        </div>
    </div>;
}

function progressMsg(s: Student, grades: Grade[]): string {
    const gs = [...grades].reverse();
    const sum = gs.reduce((a, g) => a + g.score, 0);
    const out = gs.reduce((a, g) => a + g.outOf, 0);
    return [
        `تقدّم ${s.name} في الألماني:`,
        ...gs.map((g) => `• ${g.exam}: ${g.score}/${g.outOf} (${pct(g.score, g.outOf)})`),
        '',
        `المتوسط: ${out ? pct(sum, out) : '—'}`,
    ].join('\n');
}

const groupOf = (data: Data, id: string) => data.groups.find((g) => g.id === id);
const studentOf = (data: Data, id: string) => data.students.find((s) => s.id === id);

// الحصة اللي اتسجلت «بدأت» من كارت الرئيسية هي اللي بتتحسب (الحصة كلها، من غير حضور لكل طالب). الحالة في er4.sessionstate.v1.
let HELD_STATE: SessionStateMap = {};
// اسم كارت الحصة في الجدول مش دايمًا نفس اسم المجموعة (اسمين مختلفين / اسم واحد / درس خاص). المطابقة: الاسم نفسه، بعدين نفس الأسماء بترتيب تاني، بعدين اسم طالب واحد في مجموعة واحدة، وأخيرًا ربط يدوي معروف.
// «درس خاص» = مجموعة فيها طالب واحد بس، والربط اليدوي بيتحفظ في er4.cardalias.v1.
const CARD_ALIAS_BUNDLED: Record<string, string> = {};
let CARD_ALIAS_LIVE: Record<string, string> = CARD_ALIAS_BUNDLED;
try {
    const cached = JSON.parse(localStorage.getItem('er4.plan.remote') ?? 'null');
    if (cached && Array.isArray(cached.plan)) {
        PRICE_PLAN_LIVE = cached.plan;
        CARD_ALIAS_LIVE = cached.alias ?? CARD_ALIAS_BUNDLED;
        if (cached.migr) MIGR_LIVE = cached.migr;
    }
} catch { /* بدون كاش */ }
const nameTokens = (v: string) => normAr(v).split(' ').map((t) => (t.length > 2 && t.startsWith('و') ? t.slice(1) : t)).filter(Boolean).sort().join(' ');
// طريقة الدفع (تسجيل بس، الحساب نفسه بالحصة): 'lesson' = بيدفع كل حصة، 'month' = بيدفع مرة في آخر الشهر. للحصة الخاصة بس بنخفي زر «اتدفعت» من كارت الحصة لو شهري.
function monthPayCard(name: string, groups: GroupT[], students: Student[]): boolean {
    const g = groupForCard(name, groups, students);
    if (!g) return false;
    const st = students.filter((x) => x.groupId === g.id);
    return st.length === 1 && st[0].payMode === 'month';
}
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
// حصص اتعلّمت «اتدفعت» من كارت الحصة: بتخرج من المطلوب، وبتتحسب محصّلة بسعر يومها.
function heldPaidDates(g: GroupT, month?: string): string[] {
    return Object.entries(HELD_STATE).filter(([, v]) => v?.st === 'done' && v?.paid === true).map(([k]) => k.split('|')).filter(([d, n]) => groupForCard(n ?? '', HELD_CTX.groups, HELD_CTX.students)?.id === g.id && (!month || d.startsWith(month))).map(([d]) => d).sort();
}
function heldUnpaidDates(g: GroupT, month?: string): string[] {
    return Object.entries(HELD_STATE).filter(([, v]) => v?.st === 'done' && v?.paid !== true).map(([k]) => k.split('|')).filter(([d, n]) => groupForCard(n ?? '', HELD_CTX.groups, HELD_CTX.students)?.id === g.id && (!month || d.startsWith(month))).map(([d]) => d).sort();
}
function heldDates(g: GroupT, month?: string): string[] {
    return Object.entries(HELD_STATE).filter(([, v]) => v?.st === 'done').map(([k]) => k.split('|')).filter(([d, n]) => groupForCard(n ?? '', HELD_CTX.groups, HELD_CTX.students)?.id === g.id && (!month || d.startsWith(month))).map(([d]) => d).sort();
}

/** باقي حصص الباقة المدفوعة: عدد الباقة ناقص الحصص اللي اتقفلت «تمت» من تاريخ بداية الباقة. null لو مفيش باقة. */
function pkgLeft(data: Data, st: Student): number | null {
    if (!st.pkg || !(st.pkg.n > 0)) return null;
    const g = groupOf(data, st.groupId);
    if (!g) return st.pkg.n;
    return st.pkg.n - heldDates(g).filter((d) => d >= st.pkg!.from).length;
}
// المستحق: فلوس الحصص اللي بدأت ولسه ما اتدفعتش للشهر الحالي (بالحصة، مش إجمالي المجموعة).
function dueNow(data: Data, st: Student): { amount: number; n: number } | null {
    const r = computeDues(data, monthStr()).rows[st.id];
    if (!r || r.kind === 'group') return null;
    const amount = r.due ?? 0;
    if (!(amount > 0)) return null;
    return { amount, n: r.unpaid };
}
// قفل الحصص: بعد نهاية كل حصة عماد بيسجّل بدأت ولا اتلغت، ولو بدأت بيسجّل التحصيل.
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


// لينك زوم: الـWorker بيعمل اجتماع بالميعاد والمدة ومنطقة القاهرة، واللينك بيترجع هنا ويتحفظ على الحصة نفسها.
// set بيمنع التكرار: لو الحصة بتتطلب أكتر من مرة في نفس اللحظة، الطلب التاني بيستنى الأول.
const ZOOM_BUSY = new Set<string>();
async function zoomMake(topic: string, d: string, startMins: number, durMins: number): Promise<string | null> {
    let tk = '';
    try { tk = localStorage.getItem('er4.token') ?? ''; } catch { tk = ''; }
    if (!tk) return null;
    const hh = String(Math.floor(startMins / 60)).padStart(2, '0');
    const mm = String(startMins % 60).padStart(2, '0');
    try {
        const r = await fetch(`${WORKER_URL}/zoom/meeting`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tk}` },
            body: JSON.stringify({ topic, start: `${d}T${hh}:${mm}:00`, duration: Math.max(15, Math.round(durMins)), timezone: 'Africa/Cairo' }),
        });
        const j = (await r.json().catch(() => null)) as { ok?: boolean; join_url?: string } | null;
        return j && j.ok && j.join_url ? String(j.join_url) : null;
    } catch { return null; }
}
// موضوع الاجتماع: اسم المجموعة والتاريخ، عشان يبان في تطبيق زوم مين الحصة إمتى.
function zoomTopic(s: RealSession): string { return `${dnS(s)} — ${s.d}`; }

// شيت الحصة: بيفتح لما تدوس على أي حصة في جدول الأسبوع — تفاصيلها، مؤقّت، بدء/إنهاء/إلغاء، تنبيه، تقرير، وتعديل المجموعة. كل إجراء على الحصة دي بس.
function LessonSheet({ s, groups, students, state, setState, reminders, setReminders, onEditGroup, onClose }: { s: RealSession; groups: GroupT[]; students: Student[]; state: SessionStateMap; setState: (v: SessionStateMap | ((p: SessionStateMap) => SessionStateMap)) => void; reminders: ReminderMap; setReminders: (v: ReminderMap | ((p: ReminderMap) => ReminderMap)) => void; onEditGroup: (id: string) => void; onClose: () => void }) {
    useBackClose(true, onClose);
    const key = sessionKey(s);
    const st = state[key];
    const g = groupForCard(s.name, groups, students);
    const onl = g?.online ?? s.online;
    const studs = g ? students.filter((x) => x.groupId === g.id) : [];
    // حضور الطلبة في الحصة دي بس — بيتحفظ على الموبايل، ومش بيغيّر حالة المجموعة.
    const [secs, setSecs] = useState(0);
    const [nowC, setNowC] = useState(() => cairoNow());
    useEffect(() => { const t = setInterval(() => setNowC(cairoNow()), 30000); return () => clearInterval(t); }, []);
    const [running, setRunning] = useState(() => state[key]?.st === 'running');
    useEffect(() => {
        if (!running) return;
        const t = setInterval(() => setSecs((x) => x + 1), 1000);
        return () => clearInterval(t);
    }, [running]);
    const setSt = (patch: { st?: 'done' | 'cancelled' | 'running'; paid?: boolean }) => setState((p) => ({ ...p, [key]: { ...p[key], ...patch } }));
    // الحصة الأونلاين بتاخد لينك زوم لوحدها أول ما تتفتح، واللينك بيتحفظ عليها ويدخل التذكير ورسالة ولي الأمر.
    const zoom = st?.zoom ?? '';
    const [zoomBusy, setZoomBusy] = useState(false);
    const [zoomErr, setZoomErr] = useState(false);
    const makeZoom = () => {
        if (ZOOM_BUSY.has(key)) return;
        ZOOM_BUSY.add(key);
        setZoomBusy(true); setZoomErr(false);
        void zoomMake(zoomTopic(s), s.d, s.start, s.end - s.start).then((u) => {
            ZOOM_BUSY.delete(key);
            setZoomBusy(false);
            if (u) setState((p) => ({ ...p, [key]: { ...p[key], zoom: u } }));
            else setZoomErr(true);
        });
    };
    useEffect(() => {
        if (!onl || zoom || st?.st === 'cancelled') return;
        if ((g?.onlineLink ?? '').trim()) return;
        if (s.d < cairoNow().date) return;
        makeZoom();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [onl, zoom, s.d, s.start]);
    const [att, setAtt] = useState<Record<string, 'in' | 'out'>>(() => attFor(g?.id ?? '', s.d));
    useEffect(() => { setAtt(attFor(g?.id ?? '', s.d)); }, [g?.id, s.d]);
    // دوسة واحدة: حاضر → غايب → من غير علامة.
    const cycleAtt = (id: string) => setAtt((p) => {
        const next = { ...p };
        const cur = p[id];
        if (!cur) next[id] = 'in'; else if (cur === 'in') next[id] = 'out'; else delete next[id];
        setAttFor(g?.id ?? '', s.d, next);
        return next;
    });
    const minutes = reminders[key];
    const remOn = minutes !== undefined;
    const setFor = (m: number | null) => setReminders((p) => { const next = { ...p }; if (m === null) delete next[key]; else next[key] = m; return next; });
    const dur = s.end - s.start;
    // زرار أساسي واحد بس لكل حالة: ابدأ (قبل)، أنهِ (شغالة)، اكتب تقرير (خلصت).
    const phase: 'new' | 'run' | 'done' | 'cancel' = st?.st === 'running' ? 'run' : st?.st === 'done' ? 'done' : st?.st === 'cancelled' ? 'cancel' : 'new';
    const wd = AR_DAYS()[new Date(`${s.d}T12:00:00`).getDay()];
    const fmtClock = (v: number) => `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
    const goReport = () => { try { localStorage.setItem(REPORT_LAST_KEY, JSON.stringify({ groupId: g?.id ?? '', studentId: '', date: s.d, time: fmtTime(s.start), cardName: s.name, needGroup: !g })); } catch { /* non-fatal */ } };
    return <div className="em-sheet-overlay em-sheet-center" role="dialog" aria-modal="true" aria-label={Tf('تفاصيل حصة {v0}', { v0: s.name })} onClick={onClose}>
        <div className="em-sheet em-sheet-lesson" onClick={(e) => e.stopPropagation()}>
            <div className="em-sheet-grip" />
            <div className="em-sheet-head">
                <div>
                    <span className="em-chip">{onl ? T('أونلاين') : T('حضوري')}</span>
                    <div className="em-sheet-title">{dnS(s)}</div>
                    <div className="em-sheet-sub">{wd} {dayName(s.d)} · <bdi>{`${fmtTime(s.start)} - ${fmtTime(s.end)}`}</bdi></div>
                </div>
                <button type="button" className="em-ghost em-sheet-x" aria-label={T('قفل')} onClick={onClose}>✕</button>
            </div>
            <div className="em-sheet-meta">
                <span className="em-chip">{Tf('المدة {v0} دقيقة', { v0: digits(dur) })}</span>
                {(() => {
                    const dd = Math.round((new Date(`${s.d}T12:00:00`).getTime() - new Date(`${nowC.date}T12:00:00`).getTime()) / 86400000);
                    const toStart = dd * 1440 + s.start - nowC.mins;
                    if (!running && st?.st === undefined && secs === 0 && toStart > 0) {
                        const txt = toStart < 60 ? Tf('بعد {v0} دقيقة', { v0: toArDigits(toStart) })
                            : toStart < 1440 ? Tf('بعد {v0} ساعة و{v1} دقيقة', { v0: toArDigits(Math.floor(toStart / 60)), v1: toArDigits(toStart % 60) })
                            : Tf('بعد {v0} يوم و{v1} ساعة', { v0: toArDigits(Math.floor(toStart / 1440)), v1: toArDigits(Math.floor((toStart % 1440) / 60)) });
                        return <span className="em-sheet-clock em-sheet-cd">{txt}</span>;
                    }
                    return <span className="em-sheet-clock" dir="ltr">{fmtClock(secs)}</span>;
                })()}
            </div>
            {st?.st !== undefined ? <div className="em-sheet-status">{st.st === 'cancelled' ? <>{T('اتلغت')}{E('274c')}</> : st.st === 'running' ? T('الحصة شغالة دلوقتي') : st.paid ? <>{T('اتاخدت')} {E('2705')} · {T('اتدفعت')}</> : <>{T('اتاخدت')} {E('2705')}</>}</div> : null}
            <Link className={'em-btn em-sheet-write' + (phase === 'done' ? '' : ' em-sheet-write-2')} to="/session-report" onClick={() => { goReport(); leaveThrough(); }}><Ic n="doc" s={18} />{T('اكتب تقرير')}{g && Object.keys(loadReports()).some((k) => k.startsWith(`${g.id}|${s.d}|`)) ? ' ✓' : ''}</Link>
            <div className="em-sheet-grid">
                {st?.st === undefined ? <button type="button" className="em-btn em-sheet-primary" onClick={() => { setRunning(true); setSt({ st: 'running' }); }}>{T('ابدأ الحصة')}</button> : null}
                {st?.st === 'running' || st?.st === 'done' ? <>
                    {st?.st === 'running' ? <button type="button" className="em-btn em-sheet-primary" onClick={() => { setRunning(false); setSt({ st: 'done' }); }}>{Tf('أنهِ الحصة ({v0})', { v0: fmtClock(secs) })}</button> : null}
                    {!st?.paid ? <FileButton variant="secondary" onClick={() => { if (window.confirm(Tf('تسجّل إن حصة {v0} اتدفعت؟ الحصة بتتقفل كمان والمؤقت بيقف، وبتظهر في المدفوعات مدفوعة، من غير مبلغ ولا رسالة لحد.', { v0: s.name }))) { setRunning(false); setSt({ paid: true, st: 'done' }); } }}>اتدفعت {E('2705')}</FileButton> : null}
                </> : null}
                {st?.st !== 'cancelled' ? <FileButton variant="ghost" onClick={() => { if (window.confirm(Tf('تسجّل إن حصة {v0} يوم {v1} اتلغت؟ ده للحصة دي بس، مش لباقي الحصص.', { v0: s.name, v1: reportDate(s.d) }))) { setRunning(false); setSt({ st: 'cancelled', paid: false }); } }}>إلغاء الحصة {E('274c')}</FileButton> : null}
                {st?.st !== undefined ? <FileButton variant="ghost" onClick={() => setState((p) => { const n = { ...p }; delete n[key]; return n; })}>{T('تراجع عن الحالة')}</FileButton> : null}
            </div>
            {g && studs.length ? <div className="em-sheet-att">
                <div className="em-sheet-row-label">{T('الحضور')}</div>
                <div className="em-att-wrap">
                    {studs.map((x) => {
                        const v = att[x.id];
                        return <button key={x.id} type="button" className={'em-att-chip' + (v === 'in' ? ' is-in' : v === 'out' ? ' is-out' : '')} aria-pressed={!!v} onClick={() => cycleAtt(x.id)}>
                            <span>{dnS(x)}</span>
                            {v === 'in' ? <>{E('2705')}{T('حاضر')}</> : v === 'out' ? <>{E('274c')}{T('غايب')}</> : <span className="em-att-none">—</span>}
                        </button>;
                    })}
                </div>
            </div> : null}
            {onl && studs.some((x) => [''].some((n) => (x.name || '').includes(n))) ? <div className="em-sheet-row em-zoom-row">
                <span className="em-sheet-row-label">{T('مكالمة فيديو')}</span>
                {st?.call
                    ? <>
                        <a className="em-chip em-zoom-link" dir="ltr" href={`#/call/${st.call}`} target="_blank" rel="noopener noreferrer">{`#/call/${st.call}`}</a>
                        <CopyButton text={`${location.origin}${location.pathname}#/call/${st.call}`} label={<Ic n="copy" s={15} />} aria={T('انسخ لينك المكالمة')} />
                        <button type="button" className="em-ghost em-zoom-new" onClick={() => { setState((p) => ({ ...p, [key]: { ...p[key], call: undefined } })); }}>{T('مكالمة جديدة')}</button>
                    </>
                    : <button type="button" className="em-ghost em-zoom-new" onClick={() => { void (async () => { const r = await fetch(`${WORKER_URL}/call/new`, { method: 'POST' }); const j = await r.json().catch(() => null); if (j && j.room) setState((p) => ({ ...p, [key]: { ...p[key], call: String(j.room) } })); })(); }}>{T('اعمل لينك مكالمة')}</button>}
            </div> : null}
            {onl ? <div className="em-sheet-row em-zoom-row">
                <span className="em-sheet-row-label">{T('لينك زوم')}</span>
                {zoom
                    ? <>
                        <a className="em-chip em-zoom-link" dir="ltr" href={zoom} target="_blank" rel="noopener noreferrer">{zoom.replace(/^https?:\/\//, '')}</a>
                        <CopyButton text={zoom} label={<Ic n="copy" s={15} />} aria={T('انسخ لينك زوم')} />
                        <button type="button" className="em-ghost em-zoom-new" onClick={makeZoom} disabled={zoomBusy}>{T('لينك زوم جديد')}</button>
                    </>
                    : <span className="em-sheet-hint">{zoomBusy ? T('بجهّز لينك زوم…') : zoomErr ? T('معرفتش أعمل لينك زوم دلوقتي. جرّب تاني بعد شوية.') : T('هيتولد لينك زوم لوحده مع الميعاد.')}</span>}
            </div> : null}
            <div className="em-sheet-msgs">
                {(() => {
                    const seen = new Set<string>();
                    const tg = studs.flatMap((x) => waTargets(x)).filter((t) => (seen.has(t.num) ? false : (seen.add(t.num), true)));
                    const dd = Math.round((new Date(`${s.d}T12:00:00`).getTime() - new Date(`${nowC.date}T12:00:00`).getTime()) / 86400000);
                    const when = dd === 0 ? 'انهاردة' : dd === 1 ? 'بكرة' : `يوم ${wd}`;
                    const who = studs.length ? studs.map((x) => `*${x.name}*`).join(' و') : `*${s.name}*`;
                    const zl = onl ? (zoom || (g?.onlineLink ?? '').trim()) : '';
                    const text = `السلام عليكم ورحمة الله وبركاته يا فندم 👋\n📚 موعد حصة ${who} ${when} الساعة ${arMsgTime(s.start)} إن شاء الله${zl ? `\n🔗 لينك الزوم: ${zl}` : ''}\nفي انتظارنا 🌟\n\nمع تحيات: *${brandName()}* 🇩🇪`;
                    if (tg.length === 0) return <Caption>{T('مفيش رقم متسجل للمجموعة دي، فمفيش واتساب.')}</Caption>;
                    return <>
                        <WaPicker targets={tg} text={text} label={<><Ic n="chat" s={15} />{T('ابعت تذكير الحصة')}</>} />
                        <WaPicker targets={tg} variant="plain" label={<><Ic n="chat" s={15} />{T('افتح واتساب من غير رسالة')}</>} />
                    </>;
                })()}
            </div>
            <div className="em-sheet-row">
                <button type="button" className={remOn ? 'em-bell is-on' : 'em-bell'} aria-label={remOn ? Tf('اقفل تنبيه {v0}', { v0: s.name }) : Tf('فعّل تنبيه {v0}', { v0: s.name })} onClick={() => setFor(remOn ? null : 20)}>
                    <img className="em-ico" src={remOn ? 'icons/1f514.png' : 'icons/1f515.png'} alt="" />
                </button>
                <span className="em-sheet-row-label">{T('تنبيه قبل الحصة')}</span>
                {remOn ? REM_MINUTES.map((m) => <button key={m} type="button" className={m === minutes ? 'em-min-chip is-on' : 'em-min-chip'} onClick={() => setFor(m)}>{Tf('{v0} د', { v0: toArDigits(m) })}</button>) : null}
            </div>
            <div className="em-sheet-foot">
                {g ? <Link className="em-ghost" to="/students" onClick={() => { leaveThrough(); onEditGroup(g.id); }}>{T('تعديل المجموعة')}</Link> : null}
            </div>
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
function inRecurringRange(d: string) { if (!OWNER) return true; return d <= '2027-05-20' && !(d >= '2027-01-20' && d <= '2027-02-10'); }
const SCHOOL_PERIODS = [480, 525, 570, 615, 660, 705, 745, 785, 825]; // 8:00 8:45 9:30 10:15 11:00 11:45 12:25 1:05 1:45
const sch = (id: string, dow: number, p: number, title: string): SchoolSlot => ({ id: 'sd-' + id, dow, start: SCHOOL_PERIODS[p - 1], end: SCHOOL_PERIODS[p - 1] + (p <= 6 ? 45 : 40), title });
const SCHOOL_DEFAULT: SchoolSlot[] = [];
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
function upcomingSessions(schedule: Schedule | null, groups: GroupT[], students: Student[], school: SchoolSlot[], daysAhead: number, anyRem = false): { s: RealSession; min: number }[] {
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
    for (const y of sessions.filter((y) => keys.includes(y.d))) { const m = anyRem ? 1 : (groupForCard(y.name, groups, students)?.remMin ?? 0); if (m > 0) out.push({ s: y, min: m }); }
    for (const g of groups.filter((q) => anyRem || (q.remMin ?? 0) > 0)) for (const r of recurringOf(g)) for (const x of days) {
        const k = ymd(x);
        if (x.getDay() !== r.dow || !inRecurringRange(k) || datedWeeks.has(`${g.id}|${weekOf(x)}`)) continue;
        const past = sessions.filter((y) => y.name === g.name);
        const dur = past.length > 0 ? past[0].end - past[0].start : 60;
        out.push({ s: { d: k, name: g.name, start: r.start, end: r.start + dur, online: g.online ?? (/أونلاين/.test(g.time) || undefined) }, min: g.remMin ?? 0 });
    }
    for (const z of anyRem ? [] : school) for (const x of days) {
        if (x.getDay() !== z.dow) continue;
        out.push({ s: { d: ymd(x), name: /إشراف/.test(z.title) ? z.title : `مدرسة ${z.title}`, start: z.start, end: z.end }, min: SCHOOL_REM_MIN });
    }
    return out;
}
function WeekGrid({ schedule, groups, students, onEditGroup, state, setState, reminders, setReminders, onLessonVisibility }: { onLessonVisibility: (open: boolean) => void; schedule: Schedule | null; groups: GroupT[]; students: Student[]; onEditGroup: (id: string) => void; state: SessionStateMap; setState: (v: SessionStateMap | ((p: SessionStateMap) => SessionStateMap)) => void; reminders: ReminderMap; setReminders: (v: ReminderMap | ((p: ReminderMap) => ReminderMap)) => void }) {
    const [offset, setOffset] = useState(0);
    const [sel, setSel] = useState<string | null>(null);
    const [school, setSchool] = useLocalState<SchoolSlot[]>('er4.school.v2', initSchool());
    const [form, setForm] = useState<SchoolSlot | null>(null);
    const [, setTick] = useState(0);
    useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 30000); return () => clearInterval(t); }, []);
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
    const shareWeek = async () => {
        const url = weekImage({ days, sessions: sess, title: T('جدول الأسبوع'), subtitle: `${days[0].getDate()}/${days[0].getMonth() + 1} — ${days[6].getDate()}/${days[6].getMonth() + 1}`, accent: (getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#1d4e74') });
        const ok = await shareFile(`er4-week-${keys[0]}.png`, 'image/png', stripDataUrl(url), T('جدول الأسبوع'));
        if (!ok) window.open(url, '_blank');
    };
    return <Group label={T('جدول الأسبوع')} icon="23f0" heading>
        <FileButton variant="ghost" onClick={() => void shareWeek()}>{T('شارك صورة الجدول')}</FileButton>
        <div className="em-wk-nav">
            <button type="button" className="em-wk-btn" aria-label={T('الأسبوع اللي فات')} onClick={() => setOffset(offset - 1)}>‹</button>
            <span className="em-wk-title" dir="ltr">{`${days[0].getDate()}/${days[0].getMonth() + 1} – ${days[6].getDate()}/${days[6].getMonth() + 1}`}</span>
            <button type="button" className="em-wk-btn" aria-label={T('الأسبوع الجاي')} onClick={() => setOffset(offset + 1)}>›</button>
            {offset !== 0 ? <button type="button" className="em-wk-btn em-wk-now" onClick={() => setOffset(0)}>{T('الأسبوع ده')}</button> : null}
        </div>
        {GUEST ? null : <div className="em-wk-add"><button type="button" className="em-wk-btn em-wk-addbtn" onClick={() => setForm({ id: 's' + Date.now().toString(36), dow: 0, start: 8 * 60, end: 8 * 60 + 45, title: '' })}>{T('+ حصة مدرسة')}</button></div>}
        {form ? <div className="em-sheet-overlay em-modal-overlay" role="dialog" aria-modal="true" onClick={() => setForm(null)}><div className="em-wk-form em-modal" onClick={(e) => e.stopPropagation()}>
            <Field label={T('اليوم')}><select className="em-input" value={form.dow} onChange={(e) => setForm({ ...form, dow: Number(e.target.value) })}>{[6, 0, 1, 2, 3, 4, 5].map((d) => <option key={d} value={d}>{AR_DAYS_L[getLang()][d]}</option>)}</select></Field>
            <div className="em-wk-times"><Field label={T('من')}><input className="em-input" type="time" dir="ltr" value={hhmm(form.start)} onChange={(e) => setForm({ ...form, start: parseHm(e.target.value, form.start) })} /></Field><Field label={T('إلى')}><input className="em-input" type="time" dir="ltr" value={hhmm(form.end)} onChange={(e) => setForm({ ...form, end: parseHm(e.target.value, form.end) })} /></Field></div>
            <Field label={T('الفصل / ملاحظة')}><input className="em-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={T('مثال: تانية إعدادي')} /></Field>
            <div className="em-wk-formbtns">
                <button type="button" className="em-btn" disabled={form.end <= form.start} onClick={() => { const f = { ...form, title: form.title.trim() || T('مدرسة') }; setSchool((p) => p.some((x) => x.id === f.id) ? p.map((x) => x.id === f.id ? f : x) : [...p, f]); setForm(null); }}>{T('حفظ')}</button>
                {school.some((x) => x.id === form.id) ? <button type="button" className="em-wk-btn" onClick={() => { setSchool((p) => p.filter((x) => x.id !== form.id)); setForm(null); }}>{T('حذف')}</button> : null}
                <button type="button" className="em-wk-btn" onClick={() => setForm(null)}>{T('إلغاء')}</button>
            </div>
        </div></div> : null}
        <div className="em-wk-scroll" data-testid="week-grid">
            <div className="em-wk" style={{ ['--hrs' as string]: hours.length, ['--px' as string]: `${PX}px` }}>
                <div className="em-wk-head"><span className="em-wk-corner" />{days.map((x, i) => <span key={keys[i]} className={'em-wk-day' + (keys[i] === now.date ? ' is-today' : '')}>{AR_DAYS()[x.getDay()]}<bdi>{x.getDate()}</bdi></span>)}</div>
                <div className="em-wk-body">
                    {(() => { const ti = keys.indexOf(now.date); const top = (now.mins / 60 - lo) * PX; if (ti < 0 || top < 0 || top > hours.length * PX) return null; return <div className="em-wk-nowline" style={{ top, ['--ti' as string]: ti }} aria-hidden="true"><i /></div>; })()}
                    <div className="em-wk-hours">{hours.map((h) => <span key={h} style={{ height: PX }}><bdi>{toArDigits(h > 12 ? h - 12 : h)}</bdi></span>)}</div>
                    {days.map((x, i) => <div key={keys[i]} className={'em-wk-col' + (keys[i] === now.date ? ' is-today' : '')} style={{ height: hours.length * PX }}>
                        {hours.map((h) => <i key={h} className="em-wk-line" style={{ top: (h - lo) * PX }} />)}
                        {school.filter((z) => z.dow === x.getDay()).map((z) => <div key={z.id} role="button" tabIndex={0} className="em-wk-ev is-school" style={{ top: ((z.start / 60) - lo) * PX, height: Math.max(26, ((z.end - z.start) / 60) * PX - 2), cursor: 'pointer' }} onClick={() => setForm(z)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setForm(z); } }}><b>{T(z.title)}</b><bdi>{hhmm(z.start)}</bdi></div>)}
                        {sess.filter((y) => y.d === keys[i]).map((y) => { const k = `${y.name}-${y.d}-${y.start}`; const on = sel === k; const gy = groupForCard(y.name, groups, students); const onl = gy?.online ?? y.online; return <div key={k} role="button" tabIndex={0} aria-pressed={on} className={'em-wk-ev' + (onl ? ' is-online' : '') + (on ? ' is-sel' : '') + (state[sessionKey(y)]?.st === 'done' ? ' is-done' : state[sessionKey(y)]?.st === 'cancelled' ? ' is-cancelled' : '')} style={{ top: ((y.start / 60) - lo) * PX, height: Math.max(40, ((y.end - y.start) / 60) * PX - 2), cursor: 'pointer' }} onClick={() => { onLessonVisibility(!on); setSel(on ? null : k); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onLessonVisibility(!on); setSel(on ? null : k); } }}><b>{shortName(y.name)}</b><bdi>{hhmm(y.start)}</bdi></div>; })}
                    </div>)}
                </div>
            </div>
        </div>
        {sel ? (() => {
            const y = sess.find((x) => `${x.name}-${x.d}-${x.start}` === sel);
            if (!y) return null;
            return <LessonSheet s={y} groups={groups} students={students} state={state} setState={setState} reminders={reminders} setReminders={setReminders} onEditGroup={onEditGroup} onClose={() => { onLessonVisibility(false); setSel(null); }} />;
        })() : null}
        <Caption>{sess.length > 0 ? Tf('{v0} حصة الأسبوع ده.', { v0: toArDigits(sess.length) }) : covered || all.length === 0 ? T('مفيش حصص مسجلة في الأسبوع ده.') : T('كل حصص الأسبوع ده اتسجلت.')}</Caption>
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

// Dua reminder switch + status. Lives in the عبادة tab now (moved from the Home closeout card).
function DuaSettings() {
    const [duaOn, setDuaOn] = useLocalState<boolean>('er4.dua.on', false);
    const [rotMin, setRotMin] = useLocalState<number>('er4.rot.min', rotMinutes());
    const [wFrom, setWFrom] = useLocalState<number>('er4.win.from', winFrom());
    const [wTo, setWTo] = useLocalState<number>('er4.win.to', winTo());
    const [exactOk, setExactOk] = useState(true);
    const [dst, setDst] = useState<{ n: number; next: number; perm: string } | null>(null);
    useEffect(() => { if (!duaOn || !isNative) return; const f = () => void duaStatus().then(setDst).catch(() => undefined); const t0 = window.setTimeout(f, 2500); const t = window.setInterval(f, 20000); return () => { window.clearTimeout(t0); window.clearInterval(t); }; }, [duaOn]);
    useEffect(() => { if (duaOn) void duaExactOk().then(setExactOk); }, [duaOn]);
    return <>
        <SetRow label={T('تذكير على الشاشة')} on={duaOn} onTap={() => setDuaOn(!duaOn)} />
        <SetRow label={T('كل قد إيه')}>
            <Seg options={ROT_MINUTES.map((m) => ({ value: String(m), label: `${m === 5 ? '٥' : m === 10 ? '١٠' : m === 15 ? '١٥' : '٣٠'}${T('د')}` }))} value={String(rotMin)} onChange={(v) => { const m = Number(v); setRotMin(m); void duaSlot(m); }} />
        </SetRow>
        <SetRow label={T('ميعاد الظهور')}>
            <span className="em-win">
                <input className="em-input em-time" type="time" dir="ltr" lang="en-GB" aria-label={T('من ساعة')} value={hhmm(wFrom)} onChange={(e) => { const v = parseHm(e.target.value, wFrom); setWFrom(v); void duaWindow(v, wTo); }} />
                <span className="em-win-sep" aria-hidden="true">—</span>
                <input className="em-input em-time" type="time" dir="ltr" lang="en-GB" aria-label={T('لحد ساعة')} value={hhmm(wTo)} onChange={(e) => { const v = parseHm(e.target.value, wTo); setWTo(v); void duaWindow(wFrom, v); }} />
            </span>
        </SetRow>
        <Caption>{wFrom === wTo ? T('طول اليوم') : <>{Tf('بيظهر من {v0} لـ {v1}', { v0: toArDigits(hhmm(wFrom)), v1: toArDigits(hhmm(wTo)) })}{wTo < wFrom ? ' · ' + T('لحد تاني يوم') : ''}</>}</Caption>
        {duaOn && isNative && dst && dst.perm !== 'granted' ? <Caption>{T('⚠️ إذن الإشعارات مش مفعّل للتطبيق: فعّله من إعدادات الموبايل.')}</Caption> : null}
        {duaOn && isNative && !exactOk && !hasDuaNative() ? <button type="button" className="em-ghost" onClick={() => void duaOpenExact()}>{T('⏰ فعّل «المنبهات والتذكيرات» للتطبيق')}</button> : null}
    </>;
}

// كارت الأذكار العايم: مفتاح + تأخير + معاينة، جنب إعداد الدعاء.
function AdhkarSettings() {
    const [on, setOn] = useLocalState<boolean>('er4.adhkar.popup', true);
    const [delay, setDelay] = useLocalState<string>('er4.adhkar.delay', '0');
    const which = (): 'm' | 'e' => { const d = cairoYMD(Date.now()); const p = prayerTimes(d.y, d.m, d.d); const n = Date.now(); return n >= p.fajr && n < p.asr ? 'm' : 'e'; };
    return <>
        <SetRow label={T('أذكار الصباح والمساء')} on={on} onTap={() => { setOn(!on); try { window.dispatchEvent(new Event('er4-adh-changed')); } catch { /* ignore */ } }} />
        <SetRow label={T('بعد الأذان بـ')}><Seg options={[{ value: '0', label: T('٠') }, { value: '15', label: T('١٥ دقيقة') }, { value: '30', label: T('٣٠ دقيقة') }]} value={delay} onChange={setDelay} /></SetRow>
        {isNative && hasAdhOverlay() ? <button type="button" className="em-ghost" onClick={() => void previewAdhOverlay(which())}>{T('معاينة')}</button> : null}
    </>;
}

function AyahSettings() {
    const [on, setOn] = useLocalState<boolean>('er4.ayah.on', true);
    const [st, setSt] = useState<{ on: boolean; index: number; native: boolean } | null>(null);
    const [ov, setOv] = useState<boolean>(true);
    const [bat, setBat] = useState<boolean>(true);
    const native = hasAyahNative();
    useEffect(() => {
        void ayahStatus().then(setSt).catch(() => undefined);
        void ayahOverlay().then(setOv).catch(() => undefined);
        void ayahBattery().then(setBat).catch(() => undefined);
        const onVis = () => { void ayahOverlay().then(setOv).catch(() => undefined); void ayahBattery().then(setBat).catch(() => undefined); };
        document.addEventListener('visibilitychange', onVis);
        window.addEventListener('focus', onVis);
        return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('focus', onVis); };
        // لو كان شغال قبل ما التطبيق يقفل، بنرجّعه يشتغل تاني.
        if (on) void syncAyah(true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    if (!native) return null;
    return <>
        <SetRow label={T('آية قرآن على شاشة القفل')} on={on} onTap={() => { const x = !on; setOn(x); void syncAyah(x).then(() => ayahStatus().then(setSt).catch(() => undefined)); }} />
        {on && st?.on ? <Caption>{T('✅ شغال: آية جديدة كل مرة الشاشة تولّع')}</Caption> : null}
        {on && !ov ? <button type="button" className="em-ghost" onClick={() => { void ayahOpenOverlay(); window.setTimeout(() => { void ayahOverlay().then(setOv).catch(() => undefined); }, 1500); }}>{T('فعّل الظهور فوق التطبيقات')}</button> : null}
        {on && !bat ? <button type="button" className="em-ghost" onClick={() => { void ayahOpenBattery(); window.setTimeout(() => { void ayahBattery().then(setBat).catch(() => undefined); }, 1500); }}>{T('شيل تحسين البطارية')}</button> : null}
    </>;
}

function SessionCloseout({ schedule, state, setState, checksOn, setChecksOn }: { schedule: Schedule | null; state: SessionStateMap; setState: (v: SessionStateMap | ((p: SessionStateMap) => SessionStateMap)) => void; checksOn: boolean; setChecksOn: (v: boolean) => void }) {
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
        {plan.applied.map((a) => <Item key={a.id} title={a.name} sub={<><bdi>{pounds(a.price)}</bdi>{T(' للحصة')}{a.scope === 'group' ? T(' · للمجموعة كلها') : a.scope === 'each' || data.students.filter((x) => x.groupId === a.id).length < 2 ? '' : T(' · (اختار لكل طالب ولا للمجموعة من تعديل المجموعة قبل ما يتحسب)')}{T(' · من ')}{dayName(a.from)}</>} />)}
        {earlier > 0 && !plan.backdated ? <FileButton variant="ghost" onClick={backdate}>{Tf('احسب كمان {v0} حصة بدأت الشهر ده قبل النهارده', { v0: earlier })}</FileButton> : null}
        <div className="em-actions">
            <FileButton variant="primary" onClick={() => setPlan({ ...plan, dismissed: true })}>{T('تمام')}</FileButton>
            <FileButton variant="ghost" onClick={undo}>{T('تراجع عن الأسعار')}</FileButton>
        </div>
    </Group>;
}

/** نص رسالة تذكير الحصة — مصدر واحد يستخدمه كارت التذكيرات وكارت الدرس القادم. */
function lessonMsg(s: RealSession, studs: Student[], g?: GroupT | null, zoom?: string): string {
    const names = studs.map((x) => dnS(x)).join(' و') || s.name;
    // لينك زوم المتولّد للحصة دي، ولو لسه مفيش نستخدم لينك المجموعة، وبعده المكان — كله بيدخل التذكير لوحده.
    const link = (zoom || g?.onlineLink || '').trim();
    const place = (g?.place ?? '').trim();
    const where = s.online
        ? (link ? `\n\nلينك الحصة: ${link}` : '')
        : (place ? `\n\nالمكان: ${place}` : '');
    return `السلام عليكم، ${s.start >= 18 * 60 ? 'مساء' : 'صباح'} الخير لحضرتك 😊❤️\n\n📚 ${studs.length > 1 ? 'مواعيد حصص' : 'موعد حصة'} ${names} اليوم إن شاء الله:\n\n• الساعة ${plainTime(s.start)}.${where}\n\n${s.start >= 18 * 60 ? 'مساء' : 'يوم'} سعيد لحضرتك 😄`;
}

/** كارت «الدرس القادم»: من بيانات الجدول الموجودة بس، والتذكير بيستخدم نفس رسالة التذكيرات. */
function NextLessonHero({ schedule, data, state }: { schedule: Schedule | null; data: Data; state: SessionStateMap }) {
    const [copied, setCopied] = useState(false);
    const now = cairoNow();
    if (!schedule || now.date > schedule.lastDate) return null;
    const todays = schedule.sessions.filter((s) => s.d === now.date).sort((a, b) => a.start - b.start);
    const next = todays.find((s) => s.end > now.mins) ?? null;
    if (!next) return null;
    const g = groupForCard(next.name, data.groups, data.students);
    const studs = g ? data.students.filter((x) => x.groupId === g.id) : [];
    const nums: string[] = [];
    for (const x of studs) for (const n of splitNums(x.parentPhone)) if (!nums.includes(n)) nums.push(n);
    const msg = lessonMsg(next, studs, g, state[sessionKey(next)]?.zoom);
    return <div className="x-hero">
        <div className="x-hero-l">{T('الدرس القادم')}</div>
        <div className="x-hero-time"><bdi>{plainTime(next.start)}</bdi></div>
        <div className="x-hero-meta">
            <span>{next.name}</span>
            {next.online ? <span className="x-hero-chip">{T('أونلاين')}</span> : null}
            {studs.length ? <span>{toArDigits(studs.length)} {studs.length === 1 ? T('طالب') : T('طلبة')}</span> : null}
        </div>
        {nums.length || studs.length ? <div className="x-hero-acts">
            {nums.length ? <a className="x-hero-ic is-main" aria-label={T('تذكير ولي الأمر')} title={T('تذكير ولي الأمر')} href={waLink(nums[0], msg)} target="_blank" rel="noopener noreferrer"><Ic n="chat" s={19} /></a> : null}
            <button type="button" className="x-hero-ic" aria-label={T('انسخ رسالة الميعاد')} title={T('انسخ رسالة الميعاد')} onClick={() => { void navigator.clipboard.writeText(msg).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1800); }); }}><Ic n={copied ? 'check' : 'copy'} s={19} /></button>
        </div> : null}
    </div>;
}

// تاب المكالمة: لينك ثابت لكل طالب بيتفتح كل حصة، وميتينج فوري من غير حصة.
// اللينك واحد للاتنين: انت بتدخل من التطبيق (توكنك) فتبقى المضيف، واللي بيفتحه من متصفح عادي بيكتب اسمه وبيستنى موافقتك.
function MeetingPage({ students }: { students: Student[] }) {
    const navigate = useNavigate();
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    const [links, setLinks] = useState<Record<string, string>>({});
    const [copiedId, setCopiedId] = useState('');

    useEffect(() => {
        let live = true;
        void (async () => {
            const out: Record<string, string> = {};
            for (const st of students) out[st.id] = await studentRoom(st.id);
            if (live) setLinks(out);
        })();
        return () => { live = false; };
    }, [students]);

    const start = () => {
        if (busy) return;
        setBusy(true); setErr('');
        void (async () => {
            const r = await fetch(`${WORKER_URL}/call/new`, { method: 'POST' });
            const j = await r.json().catch(() => null);
            setBusy(false);
            if (j && j.room) {
                // مفتاح الغرفة بيتحفظ على الجهاز قبل ما ندخل، فالغرفة اللي بتتعمل من التطبيق بتفتح للمضيف على طول
                if (j.hostKey) { try { localStorage.setItem(`er4.hostkey.${j.room}`, String(j.hostKey)); } catch { /* ignore */ } }
                navigate(`/call/${j.room}`);
            }
            else setErr(T('معرفتش أفتح المكالمة. جرّب تاني.'));
        })();
    };
    const join = () => {
        const raw = code.trim();
        if (!raw) { setErr(T('اللينك مش واضح. الزق اللينك كامل أو الكود.')); return; }
        const tail = raw.includes('#') ? raw.slice(raw.lastIndexOf('#') + 1) : raw;
        const m = /([a-z0-9]{8,32})/i.exec(tail);
        if (!m) { setErr(T('اللينك مش واضح. الزق اللينك كامل أو الكود.')); return; }
        setErr('');
        navigate(`/call/${m[1]}`);
    };
    const copy = (sid: string) => {
        const room = links[sid];
        if (!room) return;
        void navigator.clipboard.writeText(callLink(room)).then(() => {
            setCopiedId(sid);
            window.setTimeout(() => setCopiedId(''), 1800);
        });
    };
    return <>
        <Group label={T('المكالمة')} icon="1f4f9" heading>
            <Caption>{T('لينك واحد لكل طالب، بيتفتح على نفس الغرفة كل حصة — ابعتهوله مرة واحدة. انت بتدخل من هنا فتبقى المضيف، وهو بيكتب اسمه وتوافق عليه.')}</Caption>
            {students.length ? students.map((st) => <div className="em-actions" key={st.id}>
                <div className="em-input" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span>{st.name}</span>
                    <span dir="ltr" style={{ fontSize: 11, opacity: 0.6 }}>{links[st.id] ? callLink(links[st.id]) : '…'}</span>
                </div>
                <FileButton onClick={() => copy(st.id)}>{copiedId === st.id ? T('اتنسخ') : T('انسخ اللينك')}</FileButton>
                <FileButton onClick={() => { if (links[st.id]) navigate(`/call/${links[st.id]}`); }}>{T('افتح')}</FileButton>
            </div>) : <Caption>{T('ضيف طلبة الأول.')}</Caption>}
        </Group>
        <Group label={T('ميتينج من غير حصة')} icon="1f4f9" heading>
            <Caption>{T('غرفة مكالمة على طول. ابعت اللينك لأي حد يدخل، وانت اللي بتقبل دخوله.')}</Caption>
            <FileButton variant="primary" disabled={busy} onClick={start}>{busy ? T('جاري الفتح…') : T('ميتينج الآن')}</FileButton>
            <div className="em-actions">
                <input className="em-input" dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} placeholder={T('الزق لينك المكالمة أو الكود')} aria-label={T('لينك المكالمة')} onKeyDown={(e) => { if (e.key === 'Enter') join(); }} />
                <FileButton onClick={join}>{T('دخول')}</FileButton>
            </div>
            {err ? <Callout title={T('المكالمة')}>{err}</Callout> : null}
        </Group>
    </>;
}

function Home({ migr, setMigr, plan, setPlan, update, data, schedule, reminders, setReminders, sessionState, setSessionState, checksOn, setChecksOn, onEditGroup, ready }: { ready: boolean; migr: Migr114; setMigr: (v: Migr114) => void; plan: PricePlanState; setPlan: (v: PricePlanState) => void; update: (fn: (d: Data) => Data) => void; data: Data; schedule: Schedule | null; reminders: ReminderMap; setReminders: (v: ReminderMap | ((p: ReminderMap) => ReminderMap)) => void; sessionState: SessionStateMap; setSessionState: (v: SessionStateMap | ((p: SessionStateMap) => SessionStateMap)) => void; checksOn: boolean; setChecksOn: (v: boolean) => void; onEditGroup: (id: string) => void }) {
    const [paymentsOpen, setPaymentsOpen] = useState(false);
    const [timetableLessonOpen, setTimetableLessonOpen] = useState(false);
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
            <div className="em-hello-hi"><>{E(hour < 12 ? '2600' : '1f319')}{Tf('{v0} يا {v1}', { v0: greet, v1: brandName() })}</></div>
            <div className="em-hello-sub">{Tf('{v0} · {v1} · {v2} طالب', { v0: dayName(nowC.date), v1: todayCount > 0 ? Tf('عندك {n} {w} النهاردة', { n: digits(todayCount), w: todayCount === 1 ? T('حصة') : todayCount === 2 ? T('حصتين') : T('حصص') }) : T('مفيش حصص النهاردة'), v2: toArDigits(data.students.length) })}</div>
        </div>
        <NextLessonHero schedule={schedule} data={data} state={sessionState} />
        {!schedule || nowC.date > schedule.lastDate ? null : <SendAllReminders todays={schedule.sessions.filter((x) => x.d === nowC.date).sort((x, y) => x.start - y.start)} groups={data.groups} students={data.students} state={sessionState} />}
        <HomePrayerCard />
        {GUEST ? null : <HomeDuesCard data={data} />}
        {GUEST ? null : <HomeHomeworkCard />}
        {GUEST ? null : <HomeFeedCard />}
        <WeekGrid schedule={schedule} groups={data.groups} students={data.students} onEditGroup={onEditGroup} state={sessionState} setState={setSessionState} reminders={reminders} setReminders={setReminders} onLessonVisibility={(open) => { setTimetableLessonOpen(open); if (open) setPaymentsOpen(false); }} />
        <MigrNotice m={migr} setM={setMigr} update={update} />
        <PricePlanNotice plan={plan} setPlan={setPlan} data={data} update={update} />
        <div style={timetableLessonOpen ? { visibility: 'hidden' } : undefined} inert={timetableLessonOpen}><Payments data={data} update={update} ready={ready} open={paymentsOpen} setOpen={setPaymentsOpen} /></div>
            </>;
}

// أيقونة لينك البوابة: ضغطة تفتح البوابة في المتصفح، وضغطة مطوّلة تنسخ اللينك.
function PortalLinkBtn({ copied, onOpen, onCopy }: { copied: boolean; onOpen: () => void; onCopy: () => void }) {
    const timer = useRef<number | null>(null);
    const long = useRef(false);
    const clear = () => { if (timer.current !== null) { window.clearTimeout(timer.current); timer.current = null; } };
    return <button type="button" className="em-icobtn" aria-label={T('لينك الواجبات')}
        onPointerDown={() => { long.current = false; clear(); timer.current = window.setTimeout(() => { long.current = true; onCopy(); }, 500); }}
        onPointerUp={clear} onPointerCancel={clear} onPointerLeave={clear}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => { clear(); if (long.current) { long.current = false; return; } onOpen(); }}>
        {copied ? <Ic n="check" s={17} /> : <Ic n="link" s={17} />}
    </button>;
}

function Students({ data, update, ready, onSelect }: { data: Data; update: (fn: (d: Data) => Data) => void; ready: boolean; onSelect: (id: string) => void }) {
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [parentPhone, setParentPhone] = useState('');
    const [price, setPrice] = useState('');
    const [payMode, setPayMode] = useState<'lesson' | 'month'>('lesson');
    const [female, setFemale] = useState<boolean | null>(null);
    // الاسم بالإنجليزي بيتكتب لوحده من العربي، وبمجرد ما يعدّله بيده بنبطّل نكتب فيه.
    const [en, setEn] = useState('');
    const [enTouched, setEnTouched] = useState(false);
    const [aDate, setADate] = useState(todayStr());
    const [aTime, setATime] = useState('');
    const [editId, setEditId] = useState('');
    const sloc = useLocation();
    const [showAdd, setShowAdd] = useState(sloc.search.includes('add=1'));
    // لينك البوابة للطالب: بيتنسخ من أيقونة اللينك في كارت الطالب، ودايمًا على دومين البوابة.
    const [copiedId, setCopiedId] = useState('');
    const copyPortal = async (st: Student) => {
        if (!st.groupId) return;
        try {
            const link = await studentPortalLink(st);
            if (!link) return;
            const ok = await copyText(link);
            if (ok) { setCopiedId(st.id); window.setTimeout(() => setCopiedId(''), 1800); }
        } catch { /* مفيش نت */ }
    };
    // لينك جديد: القديم يتوقف، والجديد بيتنسخ على طول عشان يبعته.
    const newPortal = async (st: Student) => {
        if (!st.groupId) return;
        if (!window.confirm(T('أعمل لينك جديد؟ اللينك القديم هيقف ومحدش هيفتح بيه تاني.'))) return;
        try {
            const link = await rotatePortalLink(st);
            if (!link) return;
            const ok = await copyText(link);
            if (ok) { setCopiedId(st.id); window.setTimeout(() => setCopiedId(''), 1800); }
        } catch { /* مفيش نت */ }
    };
    // ضغطة على أيقونة اللينك بتفتح البوابة في المتصفح على صفحة الطالب نفسه.
    const openPortal = async (st: Student) => {
        if (!st.groupId) return;
        try {
            const link = await studentPortalLink(st);
            if (!link) return;
            // في المتصفح بيفتح تاب جديد، وجوّه التطبيق الـ WebView بيرجّع null فبنفتح المتصفح نفسه.
            const w = window.open(link, '_blank');
            if (!w) window.location.href = link;
        } catch { /* مفيش نت */ }
    };
    useEffect(() => { if (sloc.search.includes('add=1')) setShowAdd(true); }, [sloc.search]);
    const [q, setQ] = useState('');
    const [gFilter, setGFilter] = useState('');
    const [eName, setEName] = useState('');
    const dueRows = useMemo(() => computeDues(data, monthStr()).rows, [data]);
    const [eEn, setEEn] = useState('');
    const [eEnTouched, setEEnTouched] = useState(false);
    const [ePkg, setEPkg] = useState('');
    const [ePkgFrom, setEPkgFrom] = useState('');
    const [ePhone, setEPhone] = useState('');
    const [eParent, setEParent] = useState('');
    const [eFemale, setEFemale] = useState<boolean | null>(null);
    const [ePrice, setEPrice] = useState('');
    const [ePay, setEPay] = useState<'lesson' | 'month'>('lesson');
    const [splitFor, setSplitFor] = useState('');
    const [tMine, setTMine] = useState('');
    const [tRest, setTRest] = useState('');
    const groupDows = (g: GroupT) => (g.slots && g.slots.length > 0 ? g.slots.map((x) => x.dow) : dowsFromText(g.day));
    const groupHm = (g: GroupT) => (g.slots && g.slots.length > 0 ? g.slots[0].time : (minsFromText(g.time) > 0 ? hhmm(minsFromText(g.time)) : ''));
    // فصل طالب من مجموعة فيها أكتر من طالب: بيعمل له مجموعة لوحده بنفس الأيام والسعر، وكل واحد بميعاده. مفيش بيانات بتتمسح.
    const splitOut = (st: Student) => {
        update((d) => {
            const g = d.groups.find((x) => x.id === st.groupId);
            if (!g) return d;
            const rest = d.students.filter((x) => x.groupId === g.id && x.id !== st.id);
            const dows = groupDows(g);
            const mk = (hm: string, base: GroupT): GroupT => {
                if (!hm || dows.length === 0) return base;
                const slots = dows.map((dw) => ({ dow: dw, time: hm }));
                const sm = slotSummary(slots);
                return { ...base, slots, day: sm.day, time: sm.time };
            };
            const ng = mk(tMine, { ...g, id: uid(), name: st.name.trim(), priceHistory: g.priceHistory ? g.priceHistory.map((p) => ({ ...p })) : undefined, feeScope: 'each' });
            const oneLeft = rest.length === 1 ? rest[0] : null;
            const groups = d.groups.map((x) => {
                if (x.id !== g.id) return x;
                let r: GroupT = { ...x, feeScope: 'each' };
                if (oneLeft && normAr(r.name) !== normAr(oneLeft.name)) r = { ...r, name: oneLeft.name.trim() };
                return mk(tRest, r);
            });
            // كروت الجدول القديمة باسم المجموعة المشتركة بتتخفى من النهارده، والحصص الجديدة بتظهر باسم كل واحد.
            try { const k = 'er4.retiredcards.v1'; const cur = JSON.parse(localStorage.getItem(k) ?? '[]') as string[]; if (!cur.includes(g.name)) localStorage.setItem(k, JSON.stringify([...cur, g.name])); } catch { /* non-fatal */ }
            return { ...d, groups: [...groups, ng], students: d.students.map((x) => (x.id === st.id ? { ...x, groupId: ng.id } : x)) };
        });
        setSplitFor(''); setEditId('');
    };
    const add = () => {
        const n = name.trim();
        if (!n || female === null) return;
        // حصة خاصة: مفيش اختيار مجموعة. بنربط الطالب بمجموعة بنفس اسمه (موجودة لو فيه، أو بتتعمل تلقائي) عشان التقويم والمدفوعات والتقارير تفضل شغالة.
        update((d) => {
            const hit = d.groups.find((g) => normAr(g.name) === normAr(n));
            const gid = hit ? hit.id : uid();
            const pr = Number(price);
            let base: GroupT = hit ?? { id: gid, name: n, day: '', time: '', fee: 0 };
            // اليوم والميعاد اللي في الفورم بيدخلوا الجدول على طول. مبنلمسش مجموعة فيها طلبة تانيين.
            const hm = aTime.trim();
            const empty = !hit || d.students.filter((x) => x.groupId === gid).length === 0;
            if (hm && aDate && empty) {
                const slots = [{ dow: new Date(`${aDate}T12:00:00`).getDay(), time: hm }];
                const sm = slotSummary(slots);
                base = { ...base, slots, day: sm.day, time: sm.time };
            }
            const priced = pr > 0 && !(base.lessonFee ?? 0) ? withPrice(base, pr, 'each', todayStr()) : base;
            const groups = hit ? d.groups.map((g) => (g.id === gid ? priced : g)) : [...d.groups, priced];
            return { ...d, groups, students: [...d.students, { id: uid(), name: n, en: en.trim() || undefined, phone: phone.trim(), parentPhone: parentPhone.trim(), groupId: gid, female, payMode }] };
        });
        setName(''); setEn(''); setEnTouched(false); setPhone(''); setParentPhone(''); setPrice(''); setPayMode('lesson'); setFemale(null); setATime(''); setShowAdd(false);
    };
    const formBody = <>
                <Field label={T('اسم الطالب')}><input className="em-input" value={name} onChange={(e) => { const v = e.target.value; setName(v); if (!enTouched) setEn(arToEn(v)); }} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} placeholder={T('مثال: يوسف أحمد')} /></Field>
                <Field label={T('الاسم بالإنجليزي')}><input className="em-input" dir="ltr" value={en} onChange={(e) => { setEnTouched(true); setEn(e.target.value); }} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} placeholder="Maryam Mohamed" /></Field>
                <Field label={T('طالب ولا طالبة')}><Seg options={[{ value: 'm', label: T('طالب') }, { value: 'f', label: T('طالبة') }]} value={female === null ? '' : female ? 'f' : 'm'} onChange={(v) => setFemale(v === 'f')} /></Field>
                <Field label={T('رقم موبايل الطالب (اختياري)')}><input className="em-input" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} placeholder="01xxxxxxxxx / @user" /></Field>
                <Field label={T('رقم موبايل ولي الأمر (اختياري)')}><input className="em-input" dir="ltr" value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} placeholder="01xxxxxxxxx / @user" /></Field>
                <div className="em-two">
                    <Field label={T('اليوم')}><input className="em-input" dir="ltr" type="date" value={aDate} onChange={(e) => setADate(e.target.value)} /></Field>
                    <Field label={T('ميعاد الحصة')}><input className="em-input" dir="ltr" type="time" value={aTime} onChange={(e) => setATime(e.target.value)} /></Field>
                </div>
                <Field label={T('سعر الحصة بالجنيه (اختياري)')}><input className="em-input" dir="ltr" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9]/g, ''))} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} placeholder="250" /></Field>
                <Field label={T('بيدفع إزاي')}><Seg options={[{ value: 'lesson', label: T('كل حصة') }, { value: 'month', label: T('آخر الشهر') }]} value={payMode} onChange={(v) => setPayMode(v as 'lesson' | 'month')} /></Field>
                <FileButton variant="primary" disabled={!ready || !name.trim() || female === null} onClick={add}>{T('أضف الطالب')}</FileButton>
    </>;
    const startEdit = (s: Student) => { setEditId(s.id); setEPay(s.payMode ?? 'lesson'); { const pg = groupOf(data, s.groupId); setEPrice(pg && isPrivateGroup(data, pg.id) && (pg.lessonFee ?? 0) > 0 ? String(pg.lessonFee) : ''); } setEName(s.name); setEEn(s.en ?? ''); setEEnTouched(!!s.en); setEPkg(s.pkg ? String(s.pkg.n) : ''); setEPkgFrom(s.pkg?.from ?? todayStr()); setEPhone(s.phone); setEParent(s.parentPhone ?? ''); setEFemale(s.female ?? null); };
    const saveEdit = (s: Student) => {
        if (!eName.trim()) return;
        update((d) => {
            const priv = isPrivateGroup(d, s.groupId);
            const np = Number(ePrice);
            const groups = priv ? d.groups.map((g) => {
                if (g.id !== s.groupId) return g;
                // الحصة الخاصة: اسم المجموعة بيتبع اسم الطالب (التقويم بيطابق بالاسم)، والسعر بيتعدل من هنا.
                let r: GroupT = normAr(g.name) === normAr(s.name) && eName.trim() !== s.name ? { ...g, name: eName.trim() } : g;
                if (np > 0 && np !== (r.lessonFee ?? 0)) r = withPrice(r, np, r.feeScope ?? 'each', todayStr());
                return r;
            }) : d.groups;
            return { ...d, groups, students: d.students.map((x) => (x.id === s.id ? { ...x, name: eName.trim(), en: eEn.trim() || undefined, pkg: Number(ePkg) > 0 ? { n: Math.floor(Number(ePkg)), from: ePkgFrom || todayStr() } : undefined, phone: ePhone.trim(), parentPhone: eParent.trim() || undefined, ...(eFemale !== null ? { female: eFemale } : {}), payMode: ePay } : x)) };
        });
        setEditId('');
    };
    const remove = (id: string) => update((d) => ({ ...d, students: d.students.filter((s) => s.id !== id) }));
    // مسح من كارت الطالب: بيتشال هو ومجموعته الخاصة لو كان لوحده فيها. مفيش تقارير ولا حصص قديمة بتتمسح.
    const delStudent = (s: Student) => {
        void revokePortalStudent(s.id);
        update((d) => {
        const g = d.groups.find((x) => x.id === s.groupId);
        const lone = g ? d.students.filter((x) => x.groupId === g.id).length === 1 : false;
            return { ...d, students: d.students.filter((x) => x.id !== s.id), groups: lone && g ? d.groups.filter((x) => x.id !== g.id) : d.groups };
        });
    };
    const delMsg = (s: Student) => {
        const g = groupOf(data, s.groupId);
        const priv = !!(g && isPrivateGroup(data, g.id));
        const goes = priv ? T('كارت الطالب وحصته الخاصة هيتشالوا من الجدول') : T('كارت الطالب هيتشال من القايمة');
        return Tf('تحذف {v0}؟', { v0: s.name }) + ' ' + goes + '، ' + T('وتقاريره والحصص القديمة بتفضل موجودة.');
    };
    return <>
        <Group label={Tf('الطلبة ({v0})', { v0: data.students.length })} icon="1f393" heading>
            <div className="xs-tools">
                <input className="em-input xs-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={T('دوّر بالاسم')} aria-label={T('بحث باسم الطالب')} />
                {showAdd
                    ? <button type="button" className="xs-add xs-add-close" onClick={() => setShowAdd(false)}>{T('اقفل')}</button>
                    : <button type="button" className="xs-add" aria-label={T('ضيف طالب')} onClick={() => setShowAdd(true)}><Ic n="plus" s={18} /></button>}
            </div>
            {showAdd ? <>{formBody}</> : null}
            {(() => {
                const qn = normAr(q.trim());
                const vis = data.students.filter((s) => !qn || normAr(s.name).includes(qn));
                const known = new Set(data.groups.map((g) => g.id));
                const buckets: { id: string; name: string; list: Student[] }[] = [];
                for (const g of data.groups) {
                    const list = vis.filter((s) => s.groupId === g.id);
                    if (list.length > 0) buckets.push({ id: g.id, name: g.name, list });
                }
                const orphans = vis.filter((s) => !known.has(s.groupId));
                if (orphans.length > 0) buckets.push({ id: '__none', name: T('من غير مجموعة'), list: orphans });
                const shown = gFilter ? buckets.filter((b) => b.id === gFilter) : buckets;
                const row = (s: Student) => {
                    const g = groupOf(data, s.groupId);
                    if (editId === s.id) {
                        return <div key={s.id} className="em-rem">
                            <div className="em-rem-name">{dnS(s)}</div>
                            <Field label={T('اسم الطالب')}><input className="em-input" value={eName} onChange={(e) => { const v = e.target.value; setEName(v); if (!eEnTouched) setEEn(arToEn(v)); }} /></Field>
                            <Field label={T('الاسم بالإنجليزي')}><input className="em-input" dir="ltr" value={eEn} onChange={(e) => { setEEnTouched(true); setEEn(e.target.value); }} placeholder="Maryam Mohamed" /></Field>
                            <Field label={T('طالب ولا طالبة')}><Seg options={[{ value: 'm', label: T('طالب') }, { value: 'f', label: T('طالبة') }]} value={eFemale === null ? '' : eFemale ? 'f' : 'm'} onChange={(v) => setEFemale(v === 'f')} /></Field>
                            <Field label={T('رقم موبايل الطالب')}><input className="em-input" dir="ltr" value={ePhone} onChange={(e) => setEPhone(e.target.value)} placeholder="01xxxxxxxxx / @user" /></Field>
                            <Field label={T('رقم موبايل ولي الأمر')}><input className="em-input" dir="ltr" value={eParent} onChange={(e) => setEParent(e.target.value)} placeholder="01xxxxxxxxx / @user" /></Field>
                            <div className="em-two">
                                <Field label={T('حصص الباقة')}><input className="em-input" dir="ltr" inputMode="numeric" value={ePkg} onChange={(e) => setEPkg(e.target.value.replace(/[^0-9]/g, ''))} placeholder="8" /></Field>
                                <Field label={T('من تاريخ')}><input className="em-input" dir="ltr" type="date" value={ePkgFrom} onChange={(e) => setEPkgFrom(e.target.value)} /></Field>
                            </div>
                            <Field label={T('بيدفع إزاي')}><Seg options={[{ value: 'lesson', label: T('كل حصة') }, { value: 'month', label: T('آخر الشهر') }]} value={ePay} onChange={(v) => setEPay(v as 'lesson' | 'month')} /></Field>
                            {g && isPrivateGroup(data, g.id) ? <Field label={T('سعر الحصة بالجنيه')}><input className="em-input" dir="ltr" inputMode="numeric" value={ePrice} onChange={(e) => setEPrice(e.target.value.replace(/[^0-9]/g, ''))} placeholder="250" /></Field> : null}
                            {g && data.students.filter((x) => x.groupId === g.id).length >= 2 ? <div className="em-block">
                                <FileButton variant="ghost" onClick={() => { setSplitFor(splitFor === s.id ? '' : s.id); setTMine(groupHm(g)); setTRest(groupHm(g)); }}>{T('افصله في حصة لوحده')}</FileButton>
                                {splitFor === s.id ? <>
                                    <Field label={Tf('ميعاد {v0}', { v0: s.name })}><input className="em-input" type="time" dir="ltr" value={tMine} onChange={(e) => setTMine(e.target.value)} /></Field>
                                    {data.students.filter((x) => x.groupId === g.id).length === 2 ? <Field label={Tf('ميعاد {v0}', { v0: data.students.find((x) => x.groupId === g.id && x.id !== s.id)?.name ?? '' })}><input className="em-input" type="time" dir="ltr" value={tRest} onChange={(e) => setTRest(e.target.value)} /></Field> : null}
                                    <FileButton variant="primary" disabled={!ready || !tMine} onClick={() => { if (window.confirm(Tf('تفصل {v0} في حصة لوحده؟', { v0: s.name }))) splitOut(s); }}>{T('افصل دلوقتي')}</FileButton>
                                </> : null}
                            </div> : null}
                            <div className="em-rem-chips">
                                <FileButton variant="primary" disabled={!ready || !eName.trim()} onClick={() => saveEdit(s)}>{T('احفظ التعديل')}</FileButton>
                                <FileButton variant="ghost" onClick={() => setEditId('')}>{T('إلغاء')}</FileButton>
                            </div>
                            <div className="em-rem-danger">
                                <button type="button" className="em-ghost em-del" disabled={!ready} onClick={() => { if (window.confirm(Tf('تحذف {v0} من الطلبة؟ مش هيتأثر أي تقرير أو ميعاد قديم.', { v0: s.name }))) remove(s.id); }}><Ic n="trash" s={16} />{T('حذف الطالب')}</button>
                            </div>
                        </div>;
                    }
                    const subBits: React.ReactNode[] = [];
                    if (g && isPrivateGroup(data, g.id)) subBits.push((priceAt(g, todayStr()) ?? 0) > 0 ? <><bdi>{pounds(priceAt(g, todayStr()) as number)}</bdi>{T(' للحصة')}</> : T('حصة خاصة · السعر لسه'));
                    if (s.payMode) subBits.push(s.payMode === 'month' ? T('بيدفع آخر الشهر') : T('بيدفع كل حصة'));
                    if (s.phone) subBits.push(<bdi dir="ltr">{s.phone}</bdi>);
                    const pkgNode = (() => { const left = pkgLeft(data, s); return left === null ? null : <span className={'em-pkg' + (left <= 2 ? ' is-low' : '')}>{left <= 0 ? T('الباقة خلصت') : Tf('باقي {v0} حصة', { v0: left })}</span>; })();
                    const dueNode = (() => { const r = dueRows[s.id]; const amt = r && r.kind !== 'group' ? (r.due ?? 0) : 0; return amt > 0 ? <span className="em-due">{Tf('مستحق {v0}', { v0: pounds(amt) })}</span> : null; })();
                    const anyBits = subBits.length > 0 || pkgNode !== null || dueNode !== null;
                    return <Item key={s.id} av={<Av st={s} data={data} />} title={<span className="em-stu-top"><Link to="/student" className="file-hover-underline" onClick={() => onSelect(s.id)}>{dnS(s)}</Link><span className="em-stu-acts"><WaPicker targets={waTargets(s)} variant="plain" label={<Ic n="chat" s={17} />} /><button type="button" className="em-icobtn" disabled={!ready} aria-label={T('تعديل')} onClick={() => startEdit(s)}><Ic n="edit" s={17} /></button><PortalLinkBtn copied={copiedId === s.id} onOpen={() => void openPortal(s)} onCopy={() => void copyPortal(s)} /><button type="button" className="em-icobtn" disabled={!ready} aria-label={T('لينك جديد')} onClick={() => void newPortal(s)}><Ic n="refresh" s={17} /></button><button type="button" className="em-icobtn" disabled={!ready} aria-label={T('امسح الطالب')} onClick={() => { if (window.confirm(delMsg(s))) delStudent(s); }}><Ic n="trash" s={17} /></button></span></span>} sub={anyBits ? <span className="xs-meta">{subBits.map((b, k) => <span className="xs-chip" key={k}>{b}</span>)}{pkgNode}{dueNode}</span> : ''} />;
                };
                return <>
                    {shown.length === 0 ? <Caption>{T('مفيش طلبة بالاسم ده.')}</Caption> : shown.map((b) => (
                        <Group key={b.id + (qn ? '|q' : '')} label={b.list.map((x) => dnS(x)).join(' · ') || Tf('{v0} ({v1})', { v0: b.name, v1: b.list.length })} fold {...(qn ? { open: true } : {})}>
                            {b.list.map((s) => row(s))}
                        </Group>
                    ))}
                </>;
            })()}
        </Group>
        <div className="x-pad-bottom" />
    </>;
}

// ملاحظات الطالب: سطور حرة بتتحفظ مع بياناته وبتظهر في ملفه بس، من الأحدث للأقدم.
function StudentNotes({ sid, notes, update }: { sid: string; notes: NoteRec[]; update: (fn: (d: Data) => Data) => void }) {
    const [text, setText] = useState('');
    const mine = notes.filter((n) => n.sid === sid).sort((a, b) => (a.at === b.at ? 0 : a.at < b.at ? 1 : -1));
    const add = () => {
        const t = text.trim();
        if (!t) return;
        update((d) => ({ ...d, notes: [...(d.notes ?? []), { id: uid(), sid, at: new Date().toISOString(), text: t }] }));
        setText('');
    };
    const del = (nid: string) => update((d) => ({ ...d, notes: (d.notes ?? []).filter((n) => n.id !== nid) }));
    return <div className="em-notes">
        <div className="em-sheet-row-label">{T('ملاحظات')}</div>
        <div className="em-notes-new">
            <input className="em-input" value={text} onChange={(e) => setText(e.target.value)} placeholder={T('اكتب ملاحظة عن الطالب')} aria-label={T('ملاحظة جديدة')} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} />
            <FileButton variant="primary" disabled={!text.trim()} onClick={add}>{T('حفظ')}</FileButton>
        </div>
        {mine.length === 0 ? <Caption>{T('مفيش ملاحظات لسه.')}</Caption> : mine.map((n) => <div key={n.id} className="em-note">
            <div className="em-note-head"><bdi>{reportDate(n.at.slice(0, 10))}</bdi><button type="button" className="em-ghost em-note-x" aria-label={T('امسح الملاحظة')} onClick={() => del(n.id)}>{E('274c')}</button></div>
            <div className="em-note-body">{n.text}</div>
        </div>)}
    </div>;
}
function StudentProfile({ data, id, onSelect, schedule, state, update }: { data: Data; id: string; onSelect: (id: string) => void; schedule: Schedule | null; state: SessionStateMap; update: (fn: (d: Data) => Data) => void }) {
    const navigate = useNavigate();
    const student = studentOf(data, id);
    if (!student) {
        return <Group label={T('ملف الطالب')} heading>
            <Seg options={data.students.map((s) => ({ value: s.id, label: dnS(s) }))} value="" onChange={onSelect} />
        </Group>;
    }
    const g = groupOf(data, student.groupId);
    const startedN = g ? heldDates(g, monthStr()).length : 0;
    const payments = data.payments.filter((p) => p.studentId === student.id).sort((a, b) => b.month.localeCompare(a.month));
    const grades = data.grades.filter((gr) => gr.studentId === student.id).reverse();
    const cr = data.course?.[student.id];
    const scoreSum = grades.reduce((s, gr) => s + gr.score, 0);
    const outSum = grades.reduce((s, gr) => s + gr.outOf, 0);
    const money = studentMoney(data, student);
    // سجل الطالب: حصصه من الجدول (الأحدث الأول) وحالة كل حصة والتقرير المحفوظ عليها.
    const todayD = cairoNow().date;
    const reportsAll = loadReports();
    const hist = !g ? [] : schedule ? schedule.sessions
        .filter((x) => x.d <= todayD && groupForCard(x.name, data.groups, data.students)?.id === g.id)
        .sort((a, b) => (a.d === b.d ? b.start - a.start : a.d < b.d ? 1 : -1))
        .slice(0, 30)
        .map((x) => {
            const v = state[sessionKey(x)];
            const rep = Object.keys(reportsAll).some((k) => k.startsWith(`${g.id}|${x.d}|${student.id}|`));
            return { s: x, v, rep };
        }) : [];
    const openReport = (x: RealSession) => {
        try { localStorage.setItem(REPORT_LAST_KEY, JSON.stringify({ groupId: g?.id ?? '', studentId: student.id, date: x.d, time: fmtTime(x.start), cardName: x.name, needGroup: !g })); } catch { /* non-fatal */ }
        navigate('/session-report');
    };
    return <>
        <Group label={T('ملف الطالب')} heading={student.name}>
            <Caption>{g?.name ?? T('من غير مجموعة')}{student.phone ? <>{T('· الطالب:')}<bdi dir="ltr">{student.phone}</bdi></> : null}{student.parentPhone ? <>{T('· ولي الأمر:')}<bdi dir="ltr">{student.parentPhone}</bdi></> : null}</Caption>
            <div className="em-actions"><FileButton onClick={() => navigate('/parent-report')}><Ic n="doc" s={15} />{T('تقرير ولي الأمر')}</FileButton></div>
            <div className="em-stats">
                <Stat num={startedN > 0 ? <bdi>{startedN}</bdi> : '—'} label={<>{E("2705")}{T('حصص بدأت الشهر ده')}</>} />
                <Stat num={outSum ? pct(scoreSum, outSum) : '—'} label={Tf('متوسط الدرجات ({v0} اختبار)', { v0: grades.length })} />
                {cr?.exact ? <Stat num={<bdi>{cr.lessons}</bdi>} label={T('دروس الكورس')} /> : null}
                <Stat num={money.paid > 0 ? <bdi>{pounds(money.paid)}</bdi> : '—'} label={T('اتحصل منه (الإجمالي)')} />
                <Stat num={money.owed > 0 ? <bdi>{pounds(money.owed)}</bdi> : money.groupScope ? '—' : <bdi>{pounds(0)}</bdi>} label={T('فاضل عليه (الإجمالي)')} />
            </div>
            <StudentNotes sid={student.id} notes={data.notes ?? []} update={update} />
            {money.groupScope ? <Caption>{T('المجموعة دي بتتحصل كلها مرة واحدة، فالفاضل عليها بيتحسب على المجموعة في صفحة المدفوعات.')}</Caption> : null}

        </Group>
        <Group label={T('الحصص والتقارير')} heading>
            {hist.length === 0 ? <Caption>{T('لسه مفيش حصص مسجلة للطالب ده.')}</Caption> : hist.map(({ s, v, rep }) => {
                const what = v?.st === 'done' ? (v.paid ? T('اتاخدت · اتدفعت') : T('اتاخدت')) : v?.st === 'cancelled' ? T('اتلغت') : v?.st === 'running' ? T('شغالة دلوقتي') : T('من غير تسجيل');
                return <Item key={sessionKey(s)} title={reportDate(s.d)} sub={<><bdi>{`${fmtTime(s.start)}`}</bdi>{` · ${what}`}{rep ? <> · {T('تقرير محفوظ')}</> : null}</>}>
                    {rep ? <button type="button" className="em-ghost" onClick={() => openReport(s)}><Ic n="doc" s={15} />{T('افتح التقرير')}</button> : null}
                </Item>;
            })}
        </Group>
        <Group label={T('الألعاب')} heading>
            {runsFor(student.id).length === 0 ? <Caption>{T('لسه مفيش ألعاب اتلعبت.')}</Caption> : runsFor(student.id).slice(0, 10).map((r) => (
                <Item key={r.id} title={<>{gameName(r.game)}{r.topic ? ' · ' + r.topic : ''}</>} sub={<><bdi dir="ltr">{r.correct + ' / ' + r.total}</bdi> · {r.date}{r.wrong.length ? <><br />{T('محتاج تدريب:')} {wrongLine(r)}</> : null}</>} />
            ))}
        </Group>
        <Group label={T('المدفوعات شهر بشهر')} heading>
            {payments.length === 0 ? <Caption>{T('لسه مفيش مدفوعات متسجلة له.')}</Caption> : payments.map((p) => (
                <Item key={p.id} title={monthName(p.month)} sub="">
                    <span className={p.paid ? 'em-chip em-chip-ok' : 'em-chip em-chip-bad'}>{p.paid ? <>{T('دفع')}{p.amount > 0 ? <> <bdi>{pounds(p.amount)}</bdi></> : null}</> : <>{T('لسه')}{p.amount > 0 ? <> <bdi>{pounds(p.amount)}</bdi></> : null}</>}</span>
                </Item>
            ))}
        </Group>
        <Group label={T('الدرجات')} heading>
            {grades.length >= 2 ? <ProgressChart points={[...grades].reverse().map((gr) => ({ label: gr.exam, pct: gr.outOf ? (gr.score / gr.outOf) * 100 : 0 }))} /> : null}
            {grades.length >= 2 ? <WaPicker targets={waTargets(student)} text={progressMsg(student, grades)} label={<><Ic n="chat" s={15} />{T('ابعت التقدم واتساب')}</>} /> : null}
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
// اسم قصير لخانة الجدول: «مجموعة السبت» تبقى «السبت»، والاسم القصير يفضل زي ما هو.
function shortName(n: string): string {
    const m = /^مجموعة\s+(.+)$/.exec(n.trim());
    return m && m[1].length >= 3 ? m[1] : n.trim();
}
function slotLine(g: GroupT): string {
    if (g.slots && g.slots.length > 0) return g.slots.map((s) => `${WDAYS()[s.dow]} ${fmtTime(parseHM(s.time))}`).join(' · ');
    return `${g.day}${g.time ? ` ${g.time}` : ''}`;
}
function slotSummary(slots: { dow: number; time: string }[]): { day: string; time: string } {
    const names = slots.map((s) => WDAYS()[s.dow]);
    const day = names.join(T(' و'));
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
    </>;
}
function Groups({ data, update, ready, editRequest, onEditHandled }: { data: Data; update: (fn: (d: Data) => Data) => void; ready: boolean; editRequest?: string; onEditHandled?: () => void }) {
    const navigate = useNavigate();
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
    const [eWa, setEWa] = useState('');
    const [eLink, setELink] = useState('');
    const [ePlace, setEPlace] = useState('');
    const [showPriv, setShowPriv] = useState(false);
    const [openG, setOpenG] = useState<string[]>([]);
    const hiddenPriv = data.groups.filter((g) => isPrivateGroup(data, g.id) && g.id !== editId);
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
        setEWa(g.waGroup ?? '');
        setELink(g.onlineLink ?? '');
        setEPlace(g.place ?? '');
    };
    const saveEdit = (g: GroupT) => {
        if (!eName.trim()) return;
        const hasSlots = eDays.length > 0;
        // مجموعة من غير أيام مسجلة: الاسم والشهرية بيتعدلوا لوحدهم، والجدول يفضل زي ما هو.
        if (hasSlots && !validEdit(eDays, eTimes)) return;
        const slots = hasSlots ? eDays.map((d) => ({ dow: d, time: eTimes[d] })) : g.slots;
        const sum = hasSlots ? slotSummary(slots ?? []) : { day: g.day, time: g.time };
        update((d) => ({ ...d, groups: d.groups.map((x) => (x.id === g.id ? { ...x, name: eName.trim(), day: sum.day, time: sum.time, fee: g.fee, online: eOnline, remMin: eRem || undefined, waGroup: eWa.trim() || undefined, onlineLink: eOnline ? (eLink.trim() || undefined) : undefined, place: eOnline ? undefined : (ePlace.trim() || undefined), slots } : x)).map((x) => { if (x.id !== g.id) return x; const np = eFee === '' ? (g.lessonFee ?? 0) : Number(eFee); const ns = eScope === '' ? g.feeScope : eScope; return np > 0 && (np !== (g.lessonFee ?? 0) || ns !== g.feeScope) ? withPrice(x, np, ns, todayStr()) : x; }) }));
        setEditId('');
    };
    const remove = (id: string) => update((d) => ({ ...d, groups: d.groups.filter((g) => g.id !== id) }));
    return <>
        <Group label={T('ضيف مجموعة')} icon="1f465" fold>
            <Field label={T('اسم المجموعة')}><input className="em-input" value={name} onChange={(e) => setName(e.target.value)} placeholder={T('مثال: تانية ثانوي')} /></Field>
            <DayTimePicker days={days} times={times} onDays={setDays} onTimes={setTimes} />
            <Field label={T('سعر الحصة بالجنيه')}><input className="em-input" dir="ltr" inputMode="numeric" value={fee} onChange={(e) => setFee(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} placeholder="150" /></Field>
            <Field label={T('لو المجموعة فيها أكتر من طالب، السعر ده')}><Seg options={[{ value: 'each', label: T('لكل طالب') }, { value: 'group', label: T('للمجموعة كلها (واحد للكل)') }]} value={scope} onChange={(v) => setScope(v as 'each' | 'group')} /></Field>
            <Field label={T('نوع الحصة')}><Seg options={[{ value: 'off', label: T('حضوري') }, { value: 'on', label: T('أونلاين') }]} value={online ? 'on' : 'off'} onChange={(v) => setOnline(v === 'on')} /></Field>
            <FileButton variant="primary" disabled={!ready || !valid(name, days, times, fee)} onClick={add}>{T('أضف المجموعة')}</FileButton>
        </Group>
        <Group label={Tf('المجموعات ({v0})', { v0: data.groups.length - (showPriv ? 0 : hiddenPriv.length) })} icon="1f465" heading>
            {(() => {
                const todo = PRICE_PLAN_LIVE.map((pl) => ({ pl, g: data.groups.find((g) => g.name === pl.name) })).filter((x): x is { pl: typeof PRICE_PLAN_LIVE[number]; g: GroupT } => Boolean(x.g) && !((x.g as GroupT).lessonFee ?? 0));
                if (todo.length === 0) return null;
                const apply = () => {
                    const msg = todo.map(({ pl, g }) => { const n = heldDates(g, monthStr()).filter((d) => d < todayStr()).length; return Tf('{v0}: {v1}{v2} · حصص بدأت قبل النهارده الشهر ده: {v3}', { v0: pl.name, v1: pl.price, v2: pl.scope ? ' (للمجموعة كلها)' : '', v3: n }); }).join('\n');
                    if (!window.confirm(Tf('السعر ده هيبدأ يتحسب من النهارده ({v0}). الحصص اللي اتسجلت قبل كده مش هتتعاد تسعيرها.\n{v1}\nتكمل؟', { v0: todayStr(), v1: msg }))) return;
                    const back = window.confirm(Tf('تحسب كمان الحصص المسجلة من أول {v0} بنفس السعر؟\nموافق = احسبها · إلغاء = سيبها من غير حساب (الأمان).', { v0: monthName(monthStr()) }));
                    const from = back ? `${monthStr()}-01` : todayStr();
                    update((d) => ({ ...d, groups: d.groups.map((g) => { const t = todo.find((x) => x.g.id === g.id); return t && !(g.lessonFee ?? 0) ? withPrice(g, t.pl.price, t.pl.scope, from) : g; }) }));
                };
                return <FileButton variant="primary" disabled={!ready} onClick={apply}>{<>{E('1f4b0')}{Tf('طبّق أسعار الحصة اللي قلتها ({v0} مجموعة)', { v0: todo.length })}</>}</FileButton>;
            })()}
            {hiddenPriv.length > 0 ? <div className="xg-priv">
                <span className="xg-priv-l">{T('مجموعات الطالب الواحد')}</span>
                <span className="xg-chip"><bdi>{showPriv ? String(hiddenPriv.length) : '+' + hiddenPriv.length}</bdi></span>
                <button type="button" className="xg-btn xg-btn-slim" onClick={() => setShowPriv((v) => !v)}>{showPriv ? T('اخفي') : T('اعرض')}</button>
            </div> : null}
            {data.groups.filter((g) => showPriv || !isPrivateGroup(data, g.id) || g.id === editId).map((g) => {
                const count = data.students.filter((s) => s.groupId === g.id).length;
                if (editId === g.id) {
                    return <div key={g.id} className="em-rem">
                        <div className="em-rem-name">{g.name}</div>
                        <Field label={T('اسم المجموعة')}><input className="em-input" value={eName} onChange={(e) => setEName(e.target.value)} /></Field>
                        <DayTimePicker days={eDays} times={eTimes} onDays={setEDays} onTimes={setETimes} />
                        <Field label={T('سعر الحصة بالجنيه (سيبها فاضية لو مش عايز تغيرها)')}><input className="em-input" dir="ltr" inputMode="numeric" value={eFee} onChange={(e) => setEFee(e.target.value)} placeholder={(g.lessonFee ?? 0) > 0 ? String(g.lessonFee) : T('مش مسجل')} /></Field>
                        <Field label={T('السعر ده')}><Seg options={[{ value: 'each', label: T('لكل طالب') }, { value: 'group', label: T('للمجموعة كلها (واحد للكل)') }]} value={eScope} onChange={(v) => setEScope(v as 'each' | 'group')} /></Field>
                        <Field label={T('تنبيه قبل الحصة')}><Seg options={[{ value: '0', label: T('من غير') }, { value: '10', label: '10' }, { value: '20', label: '20' }, { value: '30', label: '30' }, { value: '60', label: '60' }]} value={String(eRem)} onChange={(v) => setERem(Number(v))} /></Field>
                        <Field label={T('نوع الحصة')}><Seg options={[{ value: 'off', label: T('حضوري') }, { value: 'on', label: T('أونلاين') }]} value={eOnline ? 'on' : 'off'} onChange={(v) => setEOnline(v === 'on')} /></Field>
                        {eOnline
                            ? <Field label={T('لينك الحصة')}><input className="em-input" dir="ltr" value={eLink} onChange={(e) => setELink(e.target.value)} placeholder="https://zoom.us/j/..." /></Field>
                            : <Field label={T('المكان')}><input className="em-input" value={ePlace} onChange={(e) => setEPlace(e.target.value)} /></Field>}
                        <Field label={T('لينك جروب واتساب')}><input className="em-input" dir="ltr" value={eWa} onChange={(e) => setEWa(e.target.value)} placeholder="https://chat.whatsapp.com/..." /></Field>
                        <div className="em-rem-chips">
                            <FileButton variant="primary" disabled={!ready || !eName.trim() || (eDays.length > 0 && !validEdit(eDays, eTimes))} onClick={() => saveEdit(g)}>{T('احفظ التعديل')}</FileButton>
                            <FileButton variant="ghost" onClick={() => setEditId('')}>{T('إلغاء')}</FileButton>
                        </div>
                    </div>;
                }
                const scope = count >= 2 ? (g.feeScope === 'group' ? T('للمجموعة') : g.feeScope === 'each' ? T('لكل طالب') : T('حدد السعر')) : null;
                return <div key={g.id} data-grp={g.id}>
                    <div className="xg-card">
                        <button type="button" className="xg-head" aria-expanded={openG.includes(g.id)} onClick={() => setOpenG((v) => v.includes(g.id) ? v.filter((x) => x !== g.id) : [...v, g.id])}>
                            <span className="xg-name">{g.name}</span>
                            <span className="xg-chips">
                                <span className="xg-chip">{Tf('{v0} طالب', { v0: count })}</span>
                                {g.online ? <span className="xg-chip xg-chip-alt">{T('أونلاين')}</span> : null}
                            </span>
                            <span className={'xg-chev' + (openG.includes(g.id) ? ' is-open' : '')} aria-hidden="true">▾</span>
                        </button>
                        <div className="xg-meta">
                            <span className="xg-when"><Ic n="clock" s={15} />{slotLine(g)}</span>
                            {(g.lessonFee ?? 0) > 0
                                ? <span className="xg-price"><bdi>{pounds(g.lessonFee as number)}</bdi><span className="xg-per">{T('للحصة')}</span>{scope ? <span className={'xg-scope' + (g.feeScope ? '' : ' is-warn')}>{scope}</span> : null}</span>
                                : g.fee > 0
                                    ? <span className="xg-chip">{T('مبلغ قديم')} <bdi>{pounds(g.fee)}</bdi></span>
                                    : <span className="xg-chip xg-chip-none">{T('مفيش سعر')}</span>}
                        </div>
                        {g.waGroup ? <div className="xg-wa">
                            <a className="xg-wa-open" href={g.waGroup} target="_blank" rel="noopener noreferrer"><Ic n="chat" s={17} />{T('جروب واتساب')}</a>
                            <button type="button" className="xg-wa-cp" onClick={() => { void copyText(g.waGroup as string); }}>{T('انسخ اللينك')}</button>
                        </div> : null}
                        {openG.includes(g.id) ? <div className="xg-body">
                            {count === 0
                                ? <span className="xg-empty">{T('المجموعة دي لسه مفيهاش طلبة.')}</span>
                                : data.students.filter((s) => s.groupId === g.id).map((s) => <div className="xg-srow" key={s.id}>
                                    <Av st={s} data={data} />
                                    <span className="xg-sname">{dnS(s)}</span>
                                    {s.phone ? <span className="xg-sph"><bdi dir="ltr">{s.phone}</bdi></span> : null}
                                </div>)}
                        </div> : null}
                        <div className="xg-acts">
                            <button type="button" className="xg-btn xg-btn-main" aria-label={T('واجبات')} title={T('واجبات')} onClick={() => navigate('/portal/' + g.id)}><Ic n="doc" s={22} /></button>
                            <button type="button" className="xg-btn" aria-label={T('تعديل')} title={T('تعديل')} disabled={!ready} onClick={() => startEdit(g)}><Ic n="edit" s={22} /></button>
                            <button type="button" className="xg-btn xg-btn-del" aria-label={T('حذف')} title={T('حذف')} disabled={!ready} onClick={() => remove(g.id)}><Ic n="trash" s={22} /></button>
                        </div>
                    </div>
                    <GroupFiles groupId={g.id} />
                </div>;
            })}
        </Group>
        <div className="x-pad-bottom" />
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
                    <Field label={T('الطالب')}><Seg options={gradeStudents.map((s) => ({ value: s.id, label: dnS(s) }))} value={gStudent || gradeStudents[0].id} onChange={setGStudent} /></Field>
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
                return <Item key={g.id} title={dnS(s)} sub={<>{g.exam} · {groupOf(data, s.groupId)?.name ?? ''}</>}>
                    <span className="em-chip"><bdi>{`${g.score}/${g.outOf}`}</bdi></span>
                </Item>;
            })}
        </Group>
    </>;
}

type DueRow = { n: number; unpaid: number; due: number | null; kind: 'each' | 'legacy' | 'group' | 'none'; pre: number; unit: number | null; before: boolean; parts: { price: number; count: number }[]; recon?: number; cardPaid?: number };
type GroupDue = { parts: { price: number; count: number }[]; group: GroupT; held: number; unpaidHeld: number; pre: number; total: number; allPaid: boolean; paidAmount: number; cardPaid: number; paymentReview: boolean; unpaidLessonKeys: string[]; legacyPaid: number };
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
            const entries = (paid: boolean) => Object.entries(HELD_STATE).flatMap(([key, state]) => {
                if (state?.st !== 'done' || (state.paid === true) !== paid) return [];
                const [day, name] = key.split('|');
                if (!day.startsWith(month) || groupForCard(name ?? '', data.groups, data.students)?.id !== g.id) return [];
                const amount = priceAt(g, day);
                return amount === null ? [] : [{ key, amount }];
            });
            const unpaid = entries(false);
            const credit = groupCredit(unpaid, entries(true), (data.groupPayments ?? []).filter((x) => x.groupId === g.id && x.month === month));
            const legacyPaid = studs.filter((st) => data.payments.find((pp) => pp.studentId === st.id && pp.month === month)?.paid).length;
            const gp2 = priced.map((d) => priceAt(g, d) as number);
            groups.push({ parts: [...new Set(gp2)].map((price) => ({ price, count: gp2.filter((x) => x === price).length })), group: g, held: heldS.filter((d) => priceAt(g, d) !== null).length, unpaidHeld: dueDates.length, pre: heldS.length - heldS.filter((d) => priceAt(g, d) !== null).length, ...credit, allPaid: !credit.paymentReview && credit.total > 0 && credit.paidAmount >= credit.total, unpaidLessonKeys: unpaid.map((x) => x.key), legacyPaid });
            studs.forEach((st) => { rows[st.id] = { n: dates.length, unpaid: dueDates.length, due: null, kind: 'group', pre: 0, unit: null, before: false, parts: [] }; });
        } else {
            studs.forEach((st) => {
                const att = dates;
                const pr = att.filter((d) => priceAt(g, d) !== null);
                if (started && scopeOk) {
                    const lp = data.payments.find((pp) => pp.studentId === st.id && pp.month === month);
                    const recon = lp && lp.amount > 0 && lp.paidDue === undefined ? lp.amount : undefined;
                    const prices = dueDates.filter((d) => priceAt(g, d) !== null).map((d) => priceAt(g, d) as number);
                    const cardPaid = heldPaidDates(g, month).filter((d) => priceAt(g, d) !== null).reduce((t, d) => t + (priceAt(g, d) as number), 0);
                    rows[st.id] = { n: att.length, unpaid: dueDates.length, due: prices.reduce((t, x) => t + x, 0), kind: 'each', pre: att.length - pr.length, unit: pr.length && pr.every((x) => priceAt(g, x) === priceAt(g, pr[0])) ? (priceAt(g, pr[0]) as number) : null, before: false, parts: [...new Set(prices)].map((price) => ({ price, count: prices.filter((x) => x === price).length })) , recon, cardPaid};
                    return;
                }
                const p = data.payments.find((pp) => pp.studentId === st.id && pp.month === month);
                const bef = ents.length > 0 && !started;
                rows[st.id] = p && p.amount > 0 ? { n: att.length, unpaid: dueDates.length, due: p.amount, kind: 'legacy', pre: 0, unit: null, before: bef, parts: [] } : { n: att.length, unpaid: dueDates.length, due: null, kind: 'none', pre: 0, unit: null, before: bef, parts: [] };
            });
        }
    });
    // الإعفاء بيتشال من المستحق في كل حساب للشهر — ومش بيتحسب إنه اتحصل ولا بيتضاف للمدفوع.
    (data.waivers ?? []).filter((w) => w.month === month).forEach((w) => {
        const r = rows[w.studentId];
        if (!r || r.due === null || r.due === undefined) return;
        rows[w.studentId] = { ...r, due: Math.max(0, r.due - w.amount) };
    });
    return { rows, groups };
}

/** رصيد الطالب على طول الوقت: اتحصل منه كام وفاضل عليه كام، بالشهور وبالحصص (سعر يوم الحصة). */
function studentMoney(data: Data, st: Student): { paid: number; owed: number; groupScope: boolean } {
    const months = new Set<string>([monthStr()]);
    data.payments.filter((p) => p.studentId === st.id).forEach((p) => months.add(p.month));
    Object.keys(HELD_STATE).forEach((k) => months.add((k.split('|')[0] ?? '').slice(0, 7)));
    let paid = 0, owed = 0, groupScope = false;
    months.forEach((m) => {
        if (!m) return;
        const r = computeDues(data, m).rows[st.id];
        const p = data.payments.find((pp) => pp.studentId === st.id && pp.month === m);
        if (!r) return;
        if (r.kind === 'group') { groupScope = true; if (p?.paid) paid += p.paidDue ?? p.amount ?? 0; return; }
        const col = p?.paid && r.recon === undefined ? Math.min(r.due ?? 0, p.paidDue ?? (r.due ?? 0)) : 0;
        // اللي اتحصل فعلاً: المبلغ المسجل في الشهر لو أكبر من المحسوب بالحصص (شهور قديمة مبلغها ثابت).
        paid += (r.cardPaid ?? 0) + col;
        owed += Math.max(0, (r.due ?? 0) - col);
    });
    return { paid, owed, groupScope };
}

/** رقم بيكبر من صفر للقيمة: حركة قصيرة ٥٥٠ مللي، وبتحترم إعداد «تقليل الحركة». */
function useCountUp(target: number, ms = 550): number {
    const [v, setV] = useState(0);
    useEffect(() => {
        const reduce = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduce) { setV(target); return; }
        let raf = 0;
        const t0 = performance.now();
        const step = (t: number) => {
            const p = Math.min(1, (t - t0) / ms);
            setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
            if (p < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
        return () => cancelAnimationFrame(raf);
    }, [target, ms]);
    return v;
}

/** رقم فلوس بعدّ تصاعدي. */
function MoneyNum({ v }: { v: number }) {
    return <bdi>{pounds(useCountUp(v))}</bdi>;
}

function Payments({ data, update, ready, open, setOpen }: { data: Data; update: (fn: (d: Data) => Data) => void; ready: boolean; open: boolean; setOpen: (open: boolean) => void }) {
    const months = [...new Set(data.payments.map((p) => p.month))].sort();
    // الشهر الافتراضي هو الشهر الحالي — مش آخر شهر فيه دفعات (ده اللي كان بيخلي «الشهر مش مظبوط»).
    // اختياره بيتحفظ، وبنستخدمه بس طول ما لسه فيه بيانات؛ لو مفيش، بنرجع للشهر الحالي.
    const monthHasData = (m: string) => months.includes(m) || data.sessions.some((x) => (x.date ?? '').startsWith(m));
    const [month, setMonth] = useState<string>(() => {
        let stored = '';
        try { stored = localStorage.getItem(PAY_MONTH_KEY) ?? ''; } catch { /* ignore */ }
        if (/^\d{4}-\d{2}$/.test(stored) && monthHasData(stored)) return stored;
        return monthStr();
    });
    const pickMonth = (m: string) => {
        setMonth(m);
        try { localStorage.setItem(PAY_MONTH_KEY, m); } catch { /* ignore */ }
    };
    const dues = computeDues(data, month);
    const rows = data.students.map((s) => {
        const g = groupOf(data, s.groupId);
        const p = data.payments.find((pp) => pp.studentId === s.id && pp.month === month);
        return { student: s, group: g, payment: p, d: dues.rows[s.id] ?? { n: 0, unpaid: 0, due: null, kind: 'none' as const } };
    });
    const colOf = (r: { payment?: Payment; d: DueRow }) => (r.payment?.paid && r.d.kind !== 'group' && r.d.recon === undefined ? Math.min(r.d.due ?? 0, r.payment.paidDue ?? (r.d.due ?? 0)) : 0);
    const cardCollected = (r: { d: DueRow }) => (r.d.kind === 'each' ? (r.d.cardPaid ?? 0) : 0);
    // المجموع مش الأكبر: الحصص المتعلّمة مدفوعة من الكارت مش داخلة في «المطلوب»، فدفعة الشهر المسجلة
    // جنبها بتخص حصص تانية — جمعهم صح. ونفس الحصة مرتين ماب تتعدّش مرتين لأن المطلوب بيبقى صفر وقتها.
    const collected = rows.reduce((t, r) => t + colOf(r) + cardCollected(r), 0) + dues.groups.reduce((t, x) => t + x.cardPaid + x.paidAmount, 0);
    const remaining = rows.filter((r) => r.d.kind !== 'group' && r.d.recon === undefined).reduce((t, r) => t + Math.max(0, (r.d.due ?? 0) - colOf(r)), 0) + dues.groups.reduce((t, x) => t + (x.paymentReview ? 0 : Math.max(0, x.total - x.paidAmount)), 0);
    const unpricedLessons = data.groups.map((g) => ({ g, dates: heldUnpaidDates(g, month).filter((date) => priceAt(g, date) === null) })).filter((x) => x.dates.length > 0);
    const unpriced = unpricedLessons.reduce((n, x) => n + x.dates.length, 0);
    const missingScopeGroups = new Set(data.groups.filter((g) => rows.some((r) => r.d.kind === 'none' && r.group?.id === g.id) && heldUnpaidDates(g, month).some((date) => priceAt(g, date) !== null)).map((g) => g.id));
    const missingScope = missingScopeGroups.size > 0;
    const fullyPaid = (r: { payment?: Payment; d: DueRow }) => Boolean(r.payment?.paid && (r.payment.paidDue ?? r.d.due ?? 0) >= (r.d.due ?? 0));
    const visibleRows = rows.filter((r) => r.d.recon !== undefined || (r.d.kind !== 'group' && (r.d.kind !== 'none' || (r.group && missingScopeGroups.has(r.group.id))) && r.d.unpaid > 0 && !fullyPaid(r)));
    const visibleGroupDues = dues.groups.filter((x) => !x.paymentReview && x.unpaidHeld > 0 && x.total > 0 && x.total - x.paidAmount > 0);
    const unmatchedCards = [...new Set(Object.entries(HELD_STATE).filter(([k, v]) => v?.st === 'done' && !groupForCard(k.split('|')[1] ?? '', data.groups, data.students)).map(([k]) => k.split('|')[1]))].map((n) => ({ name: n, count: Object.entries(HELD_STATE).filter(([k, v]) => v?.st === 'done' && k.split('|')[1] === n && k.split('|')[0].startsWith(month)).length })).filter((x) => x.count > 0);
    const reconN = rows.filter((r) => r.d.recon !== undefined).length;
    const groupReview = dues.groups.filter((x) => x.paymentReview);
    const unknown = unpriced + reconN + groupReview.length + (missingScope ? 1 : 0);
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

    // تفاصيل الكارتين: اللي اتحصل واللي لسه مطلوب.
    const [det, setDet] = useState<'' | 'in' | 'out'>('');
    useEffect(() => { if (!open) setDet(''); }, [open]);
    const [pDraft, setPDraft] = useState<Record<string, string>>({});
    const [pScope, setPScope] = useState<Record<string, 'each' | 'group'>>({});
    const collectedRows = rows.filter((r) => colOf(r) + cardCollected(r) > 0);
    const groupPaidRows = dues.groups.filter((x) => x.cardPaid + x.paidAmount > 0);
    const oweRows = rows.filter((r) => r.d.kind !== 'group' && r.d.recon === undefined && Math.max(0, (r.d.due ?? 0) - colOf(r)) > 0);
    const groupOwe = dues.groups.filter((x) => !x.paymentReview && x.total - x.paidAmount > 0);
    const reconRows = rows.filter((r) => r.d.recon !== undefined);
    const savePrice = (g: GroupT, from: string) => {
        const v = Number(String(pDraft[g.id] ?? '').replace(/[^\d.]/g, ''));
        if (!Number.isFinite(v) || v <= 0) return;
        const scope = pScope[g.id] ?? (data.students.filter((x) => x.groupId === g.id).length >= 2 ? 'each' : undefined);
        update((d) => ({ ...d, groups: d.groups.map((x) => (x.id === g.id ? withPrice(x, v, scope, from) : x)) }));
        setPDraft((p2) => { const n = { ...p2 }; delete n[g.id]; return n; });
    };
    const setGroupPaid = (groupId: string, paid: boolean) => update((d) => {
        const gps = d.groupPayments ?? [];
        const ex = gps.find((x) => x.groupId === groupId && x.month === month);
        const group = dues.groups.find((x) => x.group.id === groupId);
        if (!group || group.paymentReview) return d;
        const amount = paid ? group.total : undefined;
        const lessonKeys = paid ? group.unpaidLessonKeys : undefined;
        return { ...d, groupPayments: ex ? gps.map((x) => (x.id === ex.id ? { ...x, paid, amount, lessonKeys } : x)) : [...gps, { id: uid(), groupId, month, paid, amount, lessonKeys }] };
    });
    const setPaid = (studentId: string, paid: boolean) => update((d) => {
        const existingP = d.payments.find((pp) => pp.studentId === studentId && pp.month === month);
        const snap = paid && dues.rows[studentId]?.kind === 'each' ? dues.rows[studentId].due ?? 0 : undefined;
        if (existingP) return { ...d, payments: d.payments.map((pp) => pp.id === existingP.id ? { ...pp, paid, paidDue: snap } : pp) };
        return { ...d, payments: [...d.payments, { id: uid(), studentId, month, amount: 0, paid, paidDue: snap }] };
    });
    // تذكير الدفع بقى جوه صف الطالب في مدفوعات الشهر، جنب «دفع».
    const remindBtn = (r: (typeof rows)[number]) => {
        const amt = r.d.kind !== 'group' ? Math.max(0, (r.d.due ?? 0) - colOf(r)) : 0;
        const targets = parentTargets(r.student);
        return amt > 0 && targets.length > 0 ? <WaPicker targets={targets} text={payMsg(r.student.name, amt)} label={<><Ic n="chat" s={15} />{T('تذكير بالدفع')}</>} /> : null;
    };
    return <>
        <Group label={T('مدفوعات الشهر')} icon="1f4b3" heading fold controlledOpen={open} onToggle={setOpen}>
            <Field label={T('الشهر')}><input className="em-input" dir="ltr" type="month" value={month} onChange={(e) => { if (e.target.value) pickMonth(e.target.value); }} /></Field>
            <div className="x-money"><div className="em-stats">
                <Stat onTap={() => setDet('in')} num={<MoneyNum v={collected} />} label={T('اتحصلت')} />
                <Stat onTap={() => setDet('out')} num={remaining === 0 && unknown > 0 ? T('غير محسوبة') : <MoneyNum v={remaining} />} label={<>{T('لسه مطلوبة')}{unpriced ? <> · {Tf('{v0} حصة من غير سعر', { v0: digits(unpriced) })}</> : null}{reconN + groupReview.length ? <> · {Tf('{v0} محتاج مراجعة', { v0: digits(reconN + groupReview.length) })}</> : null}{missingScope ? <> · {T('نوع السعر مش محدد')}</> : null}</>} />
            </div></div>
            <CopyButton text={buildReport(data, month)} label={T('انسخ التقرير')} variant="primary" />
            {unmatchedCards.map((u) => <Callout key={u.name} title={T('كارت مش مربوط بمجموعة')}>كارت «{u.name}»: {u.count} حصة بدأت الشهر ده ومش متحسبة، لأن الاسم مش مطابق لمجموعة. قولي هو أنهي مجموعة وأربطه.</Callout>)}
            {groupReview.map((x) => <Callout key={x.group.id} title={x.group.name}>{T('دفعة المجموعة محتاجة مراجعة')}</Callout>)}
            {visibleGroupDues.map((x) => <Item key={x.group.id} title={Tf('{v0} (سعر للمجموعة كلها)', { v0: x.group.name })} sub={<><bdi>{x.held + x.pre}</bdi> حصة بدأت · {x.parts.length ? <>{T('محسوبة')}<bdi>{x.unpaidLessonKeys.length}</bdi> حصة، {unitWords(x.parts)} · الإجمالي <bdi>{pounds(x.total)}</bdi> <Eq parts={x.parts} total={x.total} /></> : T('لسه مفيش حصة محسوبة')} في {monthName(month)} · إجمالي المجموعة، من غير توزيع على الطلبة{x.pre > 0 ? <>{T('· مستبعدة')}<bdi>{x.pre}</bdi>{T('(قبل بدء الحساب بالحصة)')}</> : null}{x.allPaid && x.total > x.paidAmount ? <> · اتدفع {pounds(x.paidAmount)} وزادت بعده {pounds(x.total - x.paidAmount)}</> : null}{x.legacyPaid > 0 ? <> · في سجلات دفع قديمة للطلبة ({x.legacyPaid}) محفوظة لوحدها ومش محسوبة هنا</> : null}</>}>
                <Seg options={[{ value: 'y', label: T('المجموعة دفعت') }, { value: 'n', label: T('لسه') }]} value={x.allPaid ? 'y' : 'n'} disabled={!ready || x.total === 0} onChange={(v) => setGroupPaid(x.group.id, v === 'y')} />
            </Item>)}
            {unpricedLessons.map((x) => <Item key={'unpriced-' + x.g.id} title={x.g.name} sub={<>{Tf('{v0} حصة من غير سعر', { v0: digits(x.dates.length) })} · {x.dates.map((dd) => reportDate(dd)).join(' · ')}</>} />)}
            {data.students.length === 0 ? <Caption>{T('ضيف طلبة الأول.')}</Caption> : visibleRows.length === 0 && visibleGroupDues.length === 0 && unknown === 0 && unmatchedCards.length === 0 ? <Caption>{T('مفيش حصص متاخدة ولسه متسجلتش مدفوعة في الشهر ده ✅')}</Caption> : visibleRows.map((r) => (
                <Item key={r.student.id} av={<Av st={r.student} data={data} />} title={r.student.name} sub={<><span className="em-sub-row">{r.group?.name ?? T('من غير مجموعة')}{r.student.payMode ? <> · {r.student.payMode === 'month' ? T('بيدفع آخر الشهر') : T('بيدفع كل حصة')}</> : null}</span>{r.d.kind === 'each' ? <>{T('بدأت')}<bdi>{r.d.n}</bdi>{T('حصة · محسوبة')}<bdi>{r.d.parts.reduce((t, x) => t + x.count, 0)}</bdi>{T(' حصة')}{r.d.parts.length ? <>{T('، ')}{unitWords(r.d.parts)} · {r.d.recon !== undefined ? T('قيمة الحصص قبل تسوية المبلغ القديم') : T('المطلوب')} <bdi>{pounds(r.d.due ?? 0)}</bdi> <Eq parts={r.d.parts} total={r.d.due ?? 0} /></> : T(' · لسه مفيش حصة محسوبة')}{r.payment && r.payment.amount > 0 && r.payment.paidDue === undefined ? <>{T('· مبلغ شهري قديم متسجل للشهر ده')}<bdi>{pounds(r.payment.amount)}</bdi>{r.payment.paid ? T(' (اتدفع)') : ''}{T(' · راجعه تحت، مفيش مبلغ نهائي')}</> : null}{r.d.pre > 0 ? <>{T('· مستبعدة')}<bdi>{r.d.pre}</bdi>{T('(قبل بدء الحساب بالحصة)')}</> : null}{r.payment?.paid && (r.payment.paidDue ?? r.d.due ?? 0) < (r.d.due ?? 0) ? <>{Tf(' · اتدفع {v0} وزادت بعده {v1}', { v0: pounds(r.payment.paidDue ?? 0), v1: pounds((r.d.due ?? 0) - (r.payment.paidDue ?? 0)) })}</> : null}</> : r.d.kind === 'group' ? <>{T('بدأت')}<bdi>{r.d.n}</bdi>{T('حصة · محسوبة ضمن إجمالي المجموعة')}</> : r.d.kind === 'legacy' ? <><bdi>{pounds(r.d.due ?? 0)}</bdi> {r.d.before ? T('· شهر قبل حساب الحصص: المبلغ الشهري القديم محفوظ زي ما هو، مش بالحصة') : T('(شهرية قديمة محفوظة)')}</> : r.d.before ? <>{T('قبل بدء الحساب بالحصة · مفيش مبلغ متسجل للشهر ده')}</> : (r.group && priceEntries(r.group).length > 0) ? <>{T('السعر محدد، اختار: لكل طالب ولا للمجموعة كلها')}</> : <bdi>{T('السعر غير محدد')}</bdi>}</>}>
                    {r.d.kind === 'group'
                        ? (r.payment?.paid ? <span className="em-chip">{T('سجل قديم: دفع')}</span> : null)
                        : r.d.recon !== undefined
                            ? <div><Callout title={T('محتاج مراجعة')}>{T('متسجل مبلغ شهري قديم')}<bdi>{pounds(r.d.recon)}</bdi>{r.payment?.paid ? T(' (اتدفع)') : ''} {T('لنفس الشهر اللي بقى بالحصة. مش معروف لو المبلغ ده دفع الحصص دي ولا لا، فمفيش مبلغ نهائي مطلوب ولا مدفوع هنا.')}</Callout><FileButton variant="ghost" disabled={!ready} onClick={() => resolveRecon(r.student.id)}>{T('احسب الحصص لوحدها (المبلغ القديم مش هيتخصم)')}</FileButton></div>
                            : r.payment?.reconDone && !r.payment.paid
                            ? <div><div className="em-pay-actions"><Seg options={[{ value: 'y', label: T('دفع') }, { value: 'n', label: T('لسه') }]} value="n" disabled={!ready} onChange={(v) => setPaid(r.student.id, v === 'y')} />{remindBtn(r)}</div><FileButton variant="ghost" disabled={!ready} onClick={() => undoRecon(r.student.id)}>{T('تراجع عن التسوية')}</FileButton></div>
                            : <div className="em-pay-actions"><Seg options={[{ value: 'y', label: T('دفع') }, { value: 'n', label: T('لسه') }]} value={r.payment?.paid ? 'y' : 'n'} disabled={!ready} onChange={(v) => setPaid(r.student.id, v === 'y')} />{remindBtn(r)}</div>}
                </Item>
            ))}
        </Group>
        {open && det === 'in' ? <div className="em-sheet-overlay em-sheet-center" role="dialog" aria-modal="true" aria-label={T('اللي اتحصل')} onClick={() => setDet('')}>
            <div className="em-sheet em-sheet-pay" onClick={(e) => e.stopPropagation()}>
                <div className="em-sheet-grip" />
                <div className="em-sheet-head">
                    <div>
                        <div className="em-sheet-title">{Tf('اتحصّل في {v0}', { v0: monthName(month) })}</div>
                        <div className="em-sheet-sub"><bdi>{pounds(collected)}</bdi> · {Tf('{v0} طالب', { v0: digits(collectedRows.length) })}</div>
                    </div>
                    <button type="button" className="em-ghost em-sheet-x" aria-label={T('قفل')} onClick={() => setDet('')}>✕</button>
                </div>
                {collectedRows.length === 0 && groupPaidRows.length === 0 ? <Caption>{T('مفيش فلوس متسجلة كمدفوعة في الشهر ده.')}</Caption> : null}
                {collectedRows.map((r) => (
                    <Item key={r.student.id} title={r.student.name} sub={<>{r.group?.name ?? T('من غير مجموعة')}{r.d.parts.length ? <> · {unitWords(r.d.parts)}</> : null}{r.d.n > 0 ? <> · <bdi>{digits(r.d.n)}</bdi> {T('حصة')}</> : null}</>}>
                        <bdi>{pounds(colOf(r) + cardCollected(r))}</bdi>
                    </Item>
                ))}
                {groupPaidRows.map((x) => (
                    <Item key={x.group.id} title={x.group.name} sub={<>{T('سعر للمجموعة كلها')} · <bdi>{digits(x.held)}</bdi> {T('حصة')}</>}>
                        <bdi>{pounds(x.cardPaid + x.paidAmount)}</bdi>
                    </Item>
                ))}
                <Caption>{T('المبلغ ده اللي متسجل إنه اتدفع فعلاً، مش المطلوب.')}</Caption>
            </div>
        </div> : null}
        {open && det === 'out' ? <div className="em-sheet-overlay em-sheet-center" role="dialog" aria-modal="true" aria-label={T('لسه مطلوبة')} onClick={() => setDet('')}>
            <div className="em-sheet em-sheet-pay" onClick={(e) => e.stopPropagation()}>
                <div className="em-sheet-grip" />
                <div className="em-sheet-head">
                    <div>
                        <div className="em-sheet-title">{Tf('لسه مطلوبة في {v0}', { v0: monthName(month) })}</div>
                        <div className="em-sheet-sub">{remaining === 0 && unknown > 0 ? T('غير محسوبة') : <bdi>{pounds(remaining)}</bdi>}</div>
                    </div>
                    <button type="button" className="em-ghost em-sheet-x" aria-label={T('قفل')} onClick={() => setDet('')}>✕</button>
                </div>
                {unpriced > 0 ? <div className="em-note">{T('حصص بدأت ومفيش لها سعر، فمش داخلة في الحساب — حدد السعر من تحت.')}</div> : null}
                {groupReview.map((x) => <Callout key={x.group.id} title={x.group.name}>{T('دفعة المجموعة محتاجة مراجعة')}</Callout>)}
                {oweRows.length > 0 ? <div className="em-sheet-sub">{T('مين عليه فلوس')}</div> : null}
                {oweRows.map((r) => (
                    <Item key={r.student.id} title={r.student.name} sub={<>{r.group?.name ?? T('من غير مجموعة')}{r.d.parts.length ? <> · {unitWords(r.d.parts)}</> : null}</>}>
                        <bdi>{pounds(Math.max(0, (r.d.due ?? 0) - colOf(r)))}</bdi>
                    </Item>
                ))}
                {groupOwe.map((x) => (
                    <Item key={x.group.id} title={x.group.name} sub={<>{T('سعر للمجموعة كلها')} · {T('اتدفع')} <bdi>{pounds(x.paidAmount)}</bdi> {T('من')} <bdi>{pounds(x.total)}</bdi></>}>
                        <bdi>{pounds(Math.max(0, x.total - x.paidAmount))}</bdi>
                    </Item>
                ))}
                {oweRows.length === 0 && groupOwe.length === 0 && unknown === 0 ? <Caption>{T('كله متحسب ومفيش حد عليه حاجة الشهر ده')}</Caption> : null}
                {unpricedLessons.length > 0 ? <>
                    <div className="em-sheet-sub">{T('حصص من غير سعر')}</div>
                    {unpricedLessons.map((x) => (
                        <Item key={x.g.id} title={x.g.name} sub={<><bdi>{digits(x.dates.length)}</bdi> {T('حصة من غير سعر')} · {x.dates.map((dd) => reportDate(dd)).join(' · ')}</>}>
                            <div className="em-pay-actions">
                                <input className="em-input" inputMode="numeric" placeholder={T('سعر الحصة')} value={pDraft[x.g.id] ?? ''} onChange={(e) => setPDraft({ ...pDraft, [x.g.id]: e.target.value })} />
                                {data.students.filter((st) => st.groupId === x.g.id).length >= 2 ? <Seg options={[{ value: 'each', label: T('لكل طالب') }, { value: 'group', label: T('للمجموعة') }]} value={pScope[x.g.id] ?? 'each'} onChange={(v) => setPScope({ ...pScope, [x.g.id]: v as 'each' | 'group' })} /> : null}
                                <FileButton variant="secondary" disabled={!ready || !String(pDraft[x.g.id] ?? '').trim()} onClick={() => savePrice(x.g, x.dates[0])}>{T('حدد السعر')}</FileButton>
                            </div>
                        </Item>
                    ))}
                </> : null}
                {reconRows.length > 0 ? <div className="em-note">{Tf('{v0} طالب عندهم مبلغ شهري قديم محتاج مراجعة، وملهمش مبلغ نهائي هنا — راجعهم في القايمة تحت.', { v0: digits(reconRows.length) })}</div> : null}
            </div>
        </div> : null}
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
    lines.push(`تقرير شهر ${monthName(month)} — ${brandName()}${brandPhone() ? ` — ${brandPhone()}` : ''}`);
    lines.push('');
    r.rows.forEach((row) => lines.push(`◾ ${row.name} (${row.count} طالب): ${row.expected === 0 ? 'السعر غير محدد' : `اتحصل ${row.collected} من ${row.expected} جنيه`} — ${row.att}`));
    lines.push('');
    lines.push(r.totalExpected === 0 ? T('الإجمالي: السعر غير محدد لأي مجموعة لسه') : `الإجمالي: اتحصل ${r.totalCollected} من ${r.totalExpected} جنيه — المتبقي ${r.totalExpected - r.totalCollected} جنيه`);
    if (r.unpaid.length) {
        lines.push('');
        lines.push(T('اللي لسه ما دفعش:'));
        r.unpaid.forEach((u) => lines.push(`- ${u.name} (${u.group}): ${u.amount} جنيه`));
    }
    return stripEmoji(lines.join('\n'));
}


function SyncCard() {
    const [code, setCode] = useState('');
    const [made, setMade] = useState('');
    const [msg, setMsg] = useState('');
    const [busy, setBusy] = useState(false);
    const [cfg, setCfgState] = useState(syncCfg());
    const [g, setG] = useState(getDriveCfg());
    const [play, setPlay] = useState(true);
    useEffect(() => { if (isNative) void playServicesOk().then(setPlay).catch(() => undefined); }, []);
    const [gbusy, setGbusy] = useState(false);
    const refresh = () => setCfgState(syncCfg());
    const google = async () => {
        setGbusy(true); setMsg(T('بيتصل…'));
        const r = await driveConnect(() => (window.confirm(T('في نسخة على درايف. موافق = نزّلها على الجهاز ده (بيانات الجهاز الحالية هتتبدّل). إلغاء = ارفع بيانات الجهاز ده مكانها.')) ? 'remote' : 'local'));
        setGbusy(false);
        if (r === 'pulled') { window.location.reload(); return; }
        setMsg(r === 'pushed' ? T('المزامنة اشتغلت مع جوجل.') : r === 'auth' ? T('جوجل مش راضي يسجّل الدخول.') : T('مفيش اتصال.'));
        setG(getDriveCfg());
    };
    const gsync = async () => {
        setMsg(T('بيتصل…'));
        const r = await drivePush();
        setMsg(r === 'pushed' ? T('تمّ.') : r === 'same' ? T('مفيش جديد.') : r === 'auth' ? T('جوجل مش راضي يسجّل الدخول.') : T('مفيش اتصال.'));
    };
    const go = async (raw?: string) => {
        const v = normCode(raw ?? code);
        if (v.length < 6) { setMsg(T('كود المزامنة لازم يكون ٦ حروف أو أكتر.')); return; }
        setBusy(true); setMsg(T('بيتصل…'));
        const r = await syncConnect(v, () => (window.confirm(T('في نسخة محفوظة على النت. موافق = حمّلها على الجهاز ده (بيانات الجهاز الحالية هتتبدّل). إلغاء = ارفع بيانات الجهاز ده مكانها.')) ? 'remote' : 'local'));
        setBusy(false);
        if (r === 'ok-pulled') { window.location.reload(); return; }
        if (r === 'ok-pushed') { setMade(v); setCode(''); setMsg(T('المزامنة اشتغلت. بياناتك اتشفّرت واترفعت.')); refresh(); return; }
        setMsg(r === 'wrong' ? T('الكود غلط.') : r === 'locked' ? T('محاولات كتير غلط. استنى ١٥ دقيقة.') : T('مفيش نت دلوقتي.'));
        setCode(''); refresh();
    };
    const make = () => { const c = newSyncCode(); setMade(''); setCode(c); void go(c); };
    return <Group label={T('زامن بين الأجهزة')} icon="1f310" heading>
        {cfg ? <>
            <FileButton variant="ghost" onClick={() => { void syncOnce(() => 'local').then((r) => { setMsg(r === 'offline' ? T('مفيش نت دلوقتي.') : T('تمّ.')); refresh(); }); }}>{T('زامن دلوقتي')}</FileButton>
            <FileButton variant="ghost" onClick={() => { if (window.confirm(T('توقف المزامنة على الجهاز ده؟ البيانات هتفضل عليه.'))) { syncDisconnect(); setMade(''); refresh(); } }}>{T('أوقف المزامنة')}</FileButton>
        </> : <>
            <input className="em-input" type="text" dir="ltr" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder={T('كود المزامنة')} />
            <Caption>{T('الكود ده بيخلي جهاز تاني يفتح نفس البيانات.')}</Caption>
            <FileButton variant="primary" disabled={busy || !code.trim()} onClick={() => void go()}>{T('فعّل المزامنة')}</FileButton>
            <FileButton variant="ghost" disabled={busy} onClick={make}>{T('اعمل كود')}</FileButton>
        </>}
        {isNative ? (!play ? <Caption>{T('مفيش خدمات جوجل على الموبايل — المزامنة بالكود شغالة.')}</Caption> : g ? <>
            <FileButton variant="ghost" onClick={() => void gsync()}>{T('زامن مع جوجل دلوقتي')}</FileButton>
            <FileButton variant="ghost" onClick={() => { driveDisconnect(); void import('./sync-drive').then((m) => m.googleSignOut()); setG(null); }}>{T('افصل جوجل')}</FileButton>
            {g.email ? <Caption><span dir="ltr">{g.email}</span></Caption> : null}
        </> : <>
            <FileButton variant="primary" disabled={gbusy} onClick={() => void google()}>{T('سجّل بجوجل')}</FileButton>
        </>) : null}
        {made ? <>
            <div className="em-sync-made" dir="ltr">{made}</div>
            <Caption>{T('احفظ الكود ده')}</Caption>
            <CopyButton text={made} label={T('انسخ الكود')} />
        </> : null}
        {msg ? <Caption>{msg}</Caption> : null}
    </Group>;
}

function AyahToolsCard() {
    const [surahs, setSurahs] = useState<string[] | null>(null);
    const [counts, setCounts] = useState<Record<number, number> | null>(null);
    const [s, setS] = useState(1);
    const [a, setA] = useState('1');
    const [msg, setMsg] = useState('');
    useEffect(() => {
        if (!isNative || surahs) return;
        void import('./quran.json').then((m) => {
            const q = m.default as unknown as { sn: string[]; p: (string | number)[][][] };
            const c: Record<number, number> = {};
            q.p.forEach((pg) => pg.forEach((row) => { const su = Number(row[0]); const ay = Number(row[1]); if (su > 0) c[su] = Math.max(c[su] || 0, ay); }));
            setSurahs(q.sn); setCounts(c);
        }).catch(() => undefined);
    }, [surahs]);
    if (!isNative) return null;
    const max = (counts && counts[s]) || 0;
    const pick = async () => {
        const n = Math.min(Math.max(1, Number(a) || 1), max || 1);
        const ok = await ayahSeek(s, n);
        setMsg(ok ? Tf('الكارت بقى على {v0} · آية {v1}', { v0: (surahs || [])[s - 1] || '', v1: toArDigits(n) }) : T('مش شغال دلوقتي.'));
    };
    const reset = async () => {
        if (!window.confirm(T('عدّاد النهاردة وعدّاد الكل يرجعوا صفر. الصفحات والختمات والمتابعة وكل حاجة تانية زي ما هي.'))) return;
        await ayahResetCounter();
        setMsg(T('عدّاد الآيات اتصفّر.'));
    };
    return <Group label={T('الآيات')} icon="1f4d6" heading>
        <Field label={T('ابدأ من آية')}>
            <select className="em-input" value={String(s)} onChange={(e) => { setS(Number(e.target.value)); setA('1'); }}>
                {(surahs || []).map((n, i) => <option key={i} value={String(i + 1)}>{toArDigits(i + 1)} · {n}</option>)}
            </select>
        </Field>
        <Field label={T('رقم الآية')}><input className="em-input" dir="ltr" inputMode="numeric" value={a} onChange={(e) => setA(e.target.value)} placeholder={max ? Tf('١ – {v0}', { v0: toArDigits(max) }) : ''} /></Field>
        <FileButton variant="primary" onClick={() => void pick()}>{T('ابدأ من هنا')}</FileButton>
        <FileButton variant="ghost" onClick={() => void reset()}>{T('صفّر عدّاد الآيات')}</FileButton>
        {msg ? <Caption>{msg}</Caption> : null}
    </Group>;
}

/** شاشة وضع الهدوء: بتتفتح من الضغط الطويل على أيقونة البرنامج، وبيتحدد فيها مدة السكوت. */
function QuietPage() {
    const [st, setSt] = useState<{ on: boolean; left: number }>({ on: false, left: 0 });
    const read = () => { void quietStatus().then(setSt).catch(() => undefined); };
    useEffect(() => { read(); const t = window.setInterval(read, 15000); return () => window.clearInterval(t); }, []);
    const pick = (m: number) => { void setQuiet(true, m).then(setSt).catch(() => undefined); };
    const stop = () => { void setQuiet(false).then(setSt).catch(() => undefined); };
    const opts: { m: number; l: string }[] = [
        { m: 15, l: T('١٥ د') }, { m: 30, l: T('٣٠ د') }, { m: 60, l: T('ساعة') }, { m: 120, l: T('ساعتين') }, { m: 240, l: T('٤ ساعات') },
    ];
    return <div className="em-set2">
        <Header title={T('وضع الهدوء')} />
        <section className="em-card em-quiet">
            <div className={'em-quiet-state' + (st.on ? ' is-on' : '')}>{st.on ? T('مقفول') + ' · ' + T('باقي') + ' ' + digits(st.left) + ' ' + T('د') : T('مفتوح')}</div>
            <div className="em-quiet-grid">{opts.map((o) => <button key={o.m} type="button" className="em-btn" onClick={() => pick(o.m)}>{o.l}</button>)}</div>
            {st.on ? <button type="button" className="em-ghost" onClick={stop}>{T('إلغاء الهدوء')}</button> : null}
        </section>
    </div>;
}

function BackupRestore({ data, update, ready }: { data: Data; update: (fn: (d: Data) => Data) => void; ready: boolean }) {
    const exportText = JSON.stringify({ v: 1, ...data, reports: loadReports() });
    const [restoreText, setRestoreText] = useState('');
    const [status, setStatus] = useState('');
    const [pending, setPending] = useState<Data | null>(null);
    const [showJson, setShowJson] = useState(false);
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
                certs: Array.isArray(candidate.certs) ? candidate.certs as CertRec[] : [],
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
    return <>
        <Group label={T('خد نسخة احتياطية')} icon="1f4be" heading fold>
            <CopyButton text={exportText} label={T('انسخ النسخة الاحتياطية')} variant="primary" />
            <FileButton variant="ghost" onClick={() => setShowJson((v) => !v)}>{T('نص النسخة')}</FileButton>
            {showJson ? <textarea className="em-report em-code" readOnly value={exportText} rows={6} dir="ltr" /> : null}
        </Group>
        <Group label={T('رجّع من نسخة')} icon="267b" heading fold>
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
// مواعيد حصص عماد الحقيقية — بتتجاب مشفرة من السيرفر بعد فتح التطبيق بكود الدخول،
// ومبتتخزنش جوه ملفات التطبيق نفسها.
type RealSession = { d: string; name: string; start: number; end: number; online?: boolean };
type Schedule = { updated: string; coveredUntil: string; lastDate: string; sessions: RealSession[] };
// نسخة المواعيد المحفوظة جوه التطبيق نفسه — بتشتغل أوفلاين، وبتتحدث من السيرفر أول ما يبقى فيه نت.
const BUNDLED_SCHEDULE: Schedule = { updated: '', coveredUntil: '', lastDate: '', sessions: [] };
/** اسم عماد بس بيبدأ بـ Herr في الهيدر (عرض بس). أي اسم تاني بيظهر زي ما صاحبه كتبه. */
function herrName(n: string): string { return n.trim(); }
function cairoNow(): { date: string; mins: number } {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    return { date: `${get('year')}-${get('month')}-${get('day')}`, mins: (Number(get('hour')) % 24) * 60 + Number(get('minute')) };
}
function arMsgTime(mins: number): string {
    const h24 = Math.floor(mins / 60), m = mins % 60, h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const ad = (n: string) => n.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
    return `${ad(String(h12))}${m ? ':' + ad(String(m).padStart(2, '0')) : ''} ${h24 < 12 ? 'صباحًا' : h24 === 12 ? 'ظهرًا' : h24 < 17 ? 'عصرًا' : 'مساءً'}`;
}
function fmtTime(mins: number, forceLang?: Lang): string {
    const h24 = Math.floor(mins / 60);
    const m = mins % 60;
    const lang = forceLang ?? getLang();
    const mmPad = String(m).padStart(2, '0');
    if (lang === 'de') return `${h24}:${mmPad}`;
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
function NextLessonCountdown({ schedule, groups, students }: { schedule: Schedule | null; groups: GroupT[]; students: Student[] }) {
    const [now, setNow] = useState(() => cairoNow());
    useEffect(() => { const t = setInterval(() => setNow(cairoNow()), 30000); return () => clearInterval(t); }, []);
    const list = upcomingSessions(schedule, groups, students, [], 9, true).map((x) => x.s)
        .filter((x) => x.d > now.date || (x.d === now.date && x.end > now.mins))
        .sort((a, b) => (a.d === b.d ? a.start - b.start : a.d < b.d ? -1 : 1));
    const nx = list[0];
    if (!nx) return <Group label={T('الحصة الجاية')} icon="23f0" heading><Caption>{T('مفيش حصة جاية متسجلة في الأيام الجاية.')}</Caption></Group>;
    const dayDiff = Math.round((new Date(`${nx.d}T12:00:00`).getTime() - new Date(`${now.date}T12:00:00`).getTime()) / 86400000);
    const mins = dayDiff * 1440 + nx.start - now.mins;
    const live = mins <= 0;
    let txt: string;
    if (live) txt = T('ميعادها دلوقتي');
    else if (mins < 60) txt = Tf('بعد {v0} دقيقة', { v0: toArDigits(mins) });
    else if (mins < 1440) txt = Tf('بعد {v0} ساعة و{v1} دقيقة', { v0: toArDigits(Math.floor(mins / 60)), v1: toArDigits(mins % 60) });
    else txt = Tf('بعد {v0} يوم و{v1} ساعة', { v0: toArDigits(Math.floor(mins / 1440)), v1: toArDigits(Math.floor((mins % 1440) / 60)) });
    return <Group label={T('الحصة الجاية')} icon="23f0" heading>
        <Item title={nx.name} sub={<><bdi>{`${dayName(nx.d)} · ${fmtTime(nx.start)} - ${fmtTime(nx.end)}`}</bdi>{(groupForCard(nx.name, groups, students)?.online ?? nx.online) ? T(' · أونلاين') : ''}</>}><span className="em-chip">{txt}</span></Item>
        {(() => {
            const g2 = groupForCard(nx.name, groups, students);
            const studs = g2 ? students.filter((x) => x.groupId === g2.id) : [];
            const seen = new Set<string>();
            const tg = studs.flatMap((x) => waTargets(x)).filter((t) => (seen.has(t.num) ? false : (seen.add(t.num), true)));
            const names = studs.length ? studs.map((x) => `*${x.name}*`).join(' و') : `*${nx.name}*`;
            const when = dayDiff === 0 ? 'انهاردة' : dayDiff === 1 ? 'بكرة' : `يوم ${dayName(nx.d)}`;
            const eve = dayDiff === 0 ? now.mins >= 720 : true;
            const text = `السلام عليكم ورحمة الله وبركاته\n${eve ? 'مساء' : 'صباح'} الخير\nأخبار حضرتك ايه\nان شاء الله في ميعادنا ${when} الساعة ${arMsgTime(nx.start)}`;
            return <div className="em-actions em-acts-icons">
                <WaPicker targets={tg} text={text} label={<Ic n="chat" s={19} />} aria={T('تذكير بميعاد الحصة')} />
                <CopyButton text={text} label={<Ic n="copy" s={19} />} aria={T('انسخ رسالة الميعاد')} />
            </div>;
        })()}
    </Group>;
}
function plainTime(mins: number): string {
    const h = Math.floor(mins / 60), m = mins % 60;
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${String(m).padStart(2, '0')} ${h < 12 ? 'صباحًا' : h < 16 ? 'ظهرًا' : 'مساءً'}`;
}
// شاشة واحدة: كل تذكيرات حصص النهارده. كل زرار بيفتح واتساب والرسالة جاهزة وعماد هو اللي بيدوس إرسال، ومفيش حاجة بتتبعت لوحدها ولا بتترفع.
function SendAllReminders({ todays, groups, students, state }: { todays: RealSession[]; groups: GroupT[]; students: Student[]; state: SessionStateMap }) {
    const [open, setOpen] = useState(false);
    const [done, setDone] = useState<Record<string, 'opened' | 'sent'>>({});
    const rows: { key: string; label: string; num: string; text: string }[] = [];
    const used = new Set<string>();
    for (const s of todays) {
        if (state[sessionKey(s)]?.st === 'cancelled') continue;
        const g = groupForCard(s.name, groups, students);
        const studs = g ? students.filter((x) => x.groupId === g.id) : [];
        const names = studs.map((x) => dnS(x)).join(' و') || s.name;
        const text = lessonMsg(s, studs, g, state[sessionKey(s)]?.zoom);
        const nums: string[] = [];
        for (const x of studs) for (const n of splitNums(x.parentPhone)) if (!nums.includes(n)) nums.push(n);
        if (nums.length === 0) rows.push({ key: sessionKey(s) + '-none', label: names, num: '', text });
        for (const n of nums) { const k = sessionKey(s) + '-' + n; if (used.has(k)) continue; used.add(k); rows.push({ key: k, label: names, num: n, text }); }
    }
    if (rows.length === 0) return null;
    const next = rows.find((r) => r.num && !done[r.key]);
    const go = (r: { key: string; num: string; text: string }) => { setDone((d) => ({ ...d, [r.key]: d[r.key] === 'sent' ? 'sent' : 'opened' })); window.open(waLink(r.num, r.text), '_blank'); };
    return <div className="em-block">
        <button type="button" className="em-ghost em-wa" onClick={() => setOpen(!open)}><Ic n="chat" s={15} />{T('ابعت كل تذكيرات النهارده')}</button>
        {open ? <div className="em-actions" role="group">
            {next ? <button type="button" className="em-ghost em-wa" onClick={() => go(next)}><Ic n="chat" s={15} />{T('افتح التالي')}: {next.label}</button> : rows.filter((r) => r.num).every((r) => done[r.key] === 'sent') ? <Caption>{T('خلصت كلها ✅')}</Caption> : null}
            {rows.map((r) => r.num
                ? <div key={r.key} className="em-actions" role="group">
                    <button type="button" className="em-ghost" onClick={() => go(r)}>{done[r.key] === 'sent' ? '✅ ' : done[r.key] === 'opened' ? '↗ ' : ''}{r.label} · <bdi dir="ltr">{plainTime(todays.find((s) => r.key.startsWith(sessionKey(s)))?.start ?? 0)}</bdi></button>
                    {done[r.key] === 'opened' ? <button type="button" className="em-ghost" onClick={() => setDone((d) => ({ ...d, [r.key]: 'sent' }))}>{T('تم الإرسال')}</button> : null}
                </div>
                : <Caption key={r.key}>{r.label}: {T('مفيش رقم')}</Caption>)}
        </div> : null}
    </div>;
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
                            {st?.st === 'done' && !st.paid && !monthPayCard(s.name, groups, students) ? <button type="button" className="em-ghost" onClick={() => { if (window.confirm(Tf('تسجّل إن حصة {v0} اليوم اتدفعت؟ ده تسجيل عندك بس من غير مبلغ، ومفيش رسالة بتتبعت.', { v0: s.name }))) setSt({ paid: true }); }}>{T('اتدفعت')}{E('2705')}</button> : null}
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
                                const text = `السلام عليكم ورحمة الله وبركاته يا فندم 👋\nتذكير بسعر حصة ${who} يوم ${reportDate(s.d)} الساعة ${fmtTime(s.start)}: *${price} جنيه*${tail}.\n\nمع تحيات: *${brandName()}* 🇩🇪`;
                                return <><WaPicker targets={tg} text={text} label={<><Ic n="chat" s={15} />{T('رسالة سعر الحصة')}</>} /><CopyButton text={text} label={T('انسخ رسالة السعر')} /></>;
                            })()}
                            <Link className="em-ghost" to="/session-report" onClick={goReport}><Ic n="doc" s={15} />{T('اكتب التقرير')}</Link>
                            {st?.st !== undefined ? <button type="button" className="em-ghost" onClick={clear}>{T('تراجع عن الحالة')}</button> : null}
                        </div> : null}
                    </div>;
                })}
        {!stale && todays.length > 0 ? <SendAllReminders todays={todays} groups={groups} students={students} state={state} /> : null}
        <Caption>{Tf('متزامنة مع تقويمك بتوقيت القاهرة · آخر تحديث {v0} · مغطاة لحد {v1}', { v0: fmtUpdated(schedule.updated), v1: dayName(schedule.coveredUntil) })}</Caption>
    </Group>;
}
// تعديل أيام/مواعيد مجموعة من التطبيق بيغير حصصها الجاية فعلًا: بيشيل مواعيدها الجاية
// من التسجيل ويولدها من جديد بالأيام والساعات اللي عماد اختارها — والتنبيهات بتتبع التغيير.
// تعديل ليوم واحد بس من غير ما الجدول الأسبوعي يتغير: بيستبدل حصص اليوم ده بالقائمة اللي عماد قالها. الأسماء بتتطابق مع مجموعاتك وطلابك.
// فاضي بقصد: التعديل اليدوي القديم ليوم 5 ديسمبر كان فيه أسماء طلبة متجمّدة في الكود، وشيلناه.
// أي تعديل جديد بيتسجل في بيانات المستخدم نفسه، مش في الكود.
const DAY_OVERRIDES: Record<string, { who: string[]; start: number }[]> = {};
function applyDayOverrides(base: Schedule | null, data: Data): Schedule | null {
    if (!base) return base;
    let out = base;
    for (const [date, specs] of Object.entries(DAY_OVERRIDES)) {
        if (base.lastDate < date) continue;
        const has = (s: Student, w: string) => normAr(s.name).includes(normAr(w)) || normAr(s.en ?? '').includes(normAr(w));
        const sess: RealSession[] = [];
        for (const sp of specs) {
            const g = data.groups.find((x) => { const st = data.students.filter((y) => y.groupId === x.id); return sp.who.every((w) => st.some((y) => has(y, w))); });
            const parts = g ? [{ name: g.name, online: g.online }] : sp.who.map((w) => { const st = data.students.find((y) => has(y, w)); const gg = st ? data.groups.find((x) => x.id === st.groupId) : undefined; return { name: gg?.name ?? w, online: gg?.online }; });
            for (const pt of parts) if (!sess.some((q) => q.name === pt.name && q.start === sp.start)) sess.push({ d: date, name: pt.name, start: sp.start, end: sp.start + 60, ...(pt.online ? { online: true } : {}) });
        }
        out = { ...out, sessions: [...out.sessions.filter((x) => x.d !== date), ...sess].sort((a, b) => (a.d === b.d ? a.start - b.start : a.d < b.d ? -1 : 1)) };
    }
    return out;
}
function applyGroupSlots(schedule0: Schedule | null, groups: GroupT[]): Schedule | null {
    if (!schedule0) return schedule0;
    let retired: string[] = [];
    try { const v = JSON.parse(localStorage.getItem('er4.retiredcards.v1') ?? '[]'); if (Array.isArray(v)) retired = v; } catch { /* ignore */ }
    const today0 = cairoNow().date;
    const schedule: Schedule = retired.length > 0 ? { ...schedule0, sessions: schedule0.sessions.filter((x) => !retired.includes(x.name) || x.d < today0) } : schedule0;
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
    const text = `السلام عليكم ورحمة الله وبركاته يا فندم 👋\nمعلش هتأخر على حصة ${names || (g?.name ?? '')} حوالي ${toArDigits(mins)} دقيقة، وهوصل إن شاء الله 🙏\nشكرًا لتفهم حضرتك 🌷\n\nمع تحيات: *${brandName()}* 🇩🇪`;
    return <Group label={T('متأخر على حصة؟')} icon="23f0" heading>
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
                const text = `السلام عليكم ورحمة الله وبركاته يا فندم 👋\nحبيت أفكر حضرتك بمستحقات شهر ${monthName(m)} لـ ${noun}*${s.name}*${p.amount > 0 ? ` (${pounds(p.amount)})` : ''} 🌟\nولو حضرتك دفعتها بالفعل ياريت تطمني، وشكرًا لحضرتك 🙏\n\nمع تحيات: *${brandName()}* 🇩🇪`;
                return <Item key={p.id} title={dnS(s)} sub={<>{groupOf(data, s.groupId)?.name ?? ''} · {p.amount > 0 ? <><bdi>{pounds(p.amount)}</bdi> </> : null}{T('لسه ما اتحصلتش')}</>}>
                    <WaPicker targets={waTargets(s)} text={text} label={<><Ic n="chat" s={15} />WhatsApp</>} />
                    <CopyButton text={text} label={T('انسخ تذكير')} />
                </Item>;
            })}
    </Group>;
}

/** كل طالب عليه فلوس الشهر ده: المستحق المسجل في المدفوعات، أو المحسوب من الحصص — الأكبر، عشان ما يتعدّش مرتين. */
function duesRows(data: Data) {
    const m = monthStr();
    return data.students.map((st) => {
        const sm = studentMoney(data, st);
        const pay = data.payments.find((p) => p.studentId === st.id && p.month === m);
        const registered = pay && !pay.paid && pay.amount > 0 ? pay.amount : 0;
        const waivedRec = (data.waivers ?? []).find((w) => w.studentId === st.id && w.month === m);
        const owedRaw = Math.max(sm.owed, registered);
        const owed = waivedRec ? 0 : owedRaw;
        return { st, owed, owedRaw, waived: !!waivedRec, group: groupOf(data, st.groupId), registered: registered > 0 };
    }).filter((r) => r.owed > 0).sort((a, b) => b.owed - a.owed);
}
function duesText(st: Student, owed: number): string {
    const noun = st.female === undefined ? '' : st.female ? 'الطالبة ' : 'الطالب ';
    return `السلام عليكم ورحمة الله وبركاته يا فندم 👋\nحبيت أفكر حضرتك بمستحقات شهر ${monthName(monthStr())} لـ ${noun}*${st.name}* (${pounds(owed)}) 🌟\nولو حضرتك دفعتها بالفعل ياريت تطمني، وشكرًا لحضرتك 🙏\n\nمع تحيات: *${brandName()}* 🇩🇪`;
}
/** كارت في الرئيسية: أول كارت، عشان الشاشة تبقى على بعد دوسة واحدة. */
function HomeDuesCard({ data }: { data: Data }) {
    const rows = duesRows(data);
    if (rows.length === 0) return null;
    const total = rows.reduce((s, r) => s + r.owed, 0);
    return <Link className="em-dues-card" to="/dues" onClick={() => leaveThrough()}>
        <img className="em-ico" src="icons/1f4b0.png" alt="" />
        <span className="em-dues-card-t">{T('مين عليه فلوس')}</span>
        <span className="em-dues-card-v">{toArDigits(rows.length)} · <bdi>{pounds(total)}</bdi></span>
        <span className="em-dues-card-arrow" aria-hidden="true">‹</span>
    </Link>;
}
// طابور تذكير واحد لكل اللي عليهم فلوس الشهر: «افتح التالي» بيفتح واتساب ولي الأمر والرسالة جاهزة،
// وبيعلّم مين اتبعت ومين لسه — عماد هو اللي بيدوس إرسال، مفيش حاجة بتتبعت لوحدها.
function DuesQueue({ rows, month }: { rows: { st: Student; owed: number }[]; month: string }) {
    const [open, setOpen] = useState(false);
    const [done, setDone] = useState<Record<string, 'opened' | 'sent'>>({});
    const list = rows.filter((r) => splitNums(r.st.parentPhone).length > 0);
    if (list.length === 0) return null;
    const next = list.find((r) => done[r.st.id] !== 'sent');
    const sentN = list.filter((r) => done[r.st.id] === 'sent').length;
    const go = (r: { st: Student; owed: number }) => {
        setDone((d) => ({ ...d, [r.st.id]: d[r.st.id] === 'sent' ? 'sent' : 'opened' }));
        window.open(waLink(splitNums(r.st.parentPhone)[0], duesText(r.st, r.owed)), '_blank');
    };
    return <Group label={T('تذكير الكل')} heading>
        <Caption>{Tf('{v0} مستني · {v1} اتبعت', { v0: String(list.length - sentN), v1: String(sentN) })}</Caption>
        {next ? <FileButton variant="primary" onClick={() => go(next)}><Ic n="chat" s={15} />{T('افتح التالي')}: {dnS(next.st)}</FileButton> : <Caption>{T('خلصت كلها ✅')}</Caption>}
        <FileButton onClick={() => setOpen(!open)}>{open ? T('اقفل القايمة') : T('كل الأسماء')}</FileButton>
        {open ? list.map((r) => <div key={r.st.id} className="em-actions" role="group">
            <button type="button" className="em-ghost" onClick={() => go(r)}>{done[r.st.id] === 'sent' ? '✅ ' : done[r.st.id] === 'opened' ? '↗ ' : ''}{dnS(r.st)} · <bdi>{pounds(r.owed)}</bdi></button>
            {done[r.st.id] === 'opened' ? <button type="button" className="em-ghost" onClick={() => setDone((d) => ({ ...d, [r.st.id]: 'sent' }))}>{T('تم الإرسال')}</button> : null}
        </div>) : null}
        <Caption>{month}</Caption>
    </Group>;
}

function DuesPage({ data, update }: { data: Data; update: (fn: (d: Data) => Data) => void }) {
    const m = monthStr();
    const rows = duesRows(data);
    const total = rows.reduce((s, r) => s + r.owed, 0);
    const [undo, setUndo] = useState<{ kind: 'paid' | 'waived'; name: string; amount: number; paymentId?: string; prev?: Payment | null; waiverId?: string } | null>(null);
    // «تم الدفع»: بيسجل دفع حقيقي بالمبلغ المستحق وبيشيل الصف من اللي عليه فلوس.
    const markPaid = (st: Student, owed: number) => {
        if (!window.confirm(Tf('تسجّل إن {v0} دفع {v1} لشهر {v2}؟ المبلغ هيتحسب متحصّل.', { v0: st.name, v1: pounds(owed), v2: monthName(m) }))) return;
        const prev = data.payments.find((pp) => pp.studentId === st.id && pp.month === m) ?? null;
        const id = prev ? prev.id : uid();
        update((d) => {
            const exists = d.payments.some((pp) => pp.studentId === st.id && pp.month === m);
            return exists
                ? { ...d, payments: d.payments.map((pp) => (pp.studentId === st.id && pp.month === m ? { ...pp, paid: true, amount: owed, paidDue: owed } : pp)) }
                : { ...d, payments: [...d.payments, { id, studentId: st.id, month: m, amount: owed, paid: true, paidDue: owed }] };
        });
        setUndo({ kind: 'paid', name: st.name, amount: owed, paymentId: id, prev });
    };
    // «إعفاء»: بيتشال المبلغ من المستحق من غير ما يتسجل إنه دفع.
    const waive = (st: Student, owed: number) => {
        if (!window.confirm(Tf('تعفي {v0} من {v1} لشهر {v2}؟ المبلغ مش هيتسجل إنه دفع.', { v0: st.name, v1: pounds(owed), v2: monthName(m) }))) return;
        const id = uid();
        update((d) => ({ ...d, waivers: [...(d.waivers ?? []), { id, studentId: st.id, month: m, amount: owed, at: new Date().toISOString() }] }));
        setUndo({ kind: 'waived', name: st.name, amount: owed, waiverId: id });
    };
    const undoLast = () => {
        if (!undo) return;
        if (undo.kind === 'paid') {
            const prev = undo.prev;
            update((d) => ({
                ...d,
                payments: prev
                    ? d.payments.map((pp) => (pp.id === prev.id ? prev : pp))
                    : d.payments.filter((pp) => pp.id !== undo.paymentId),
            }));
        } else {
            update((d) => ({ ...d, waivers: (d.waivers ?? []).filter((w) => w.id !== undo.waiverId) }));
        }
        setUndo(null);
    };
    return <>
        <div className="em-dues-back"><Link className="em-ghost" to="/" onClick={() => leaveThrough()}>‹ {T('الرئيسية')}</Link></div>
        <Group label={T('مين عليه فلوس')} icon="1f4b0" heading>
            <div className="em-dues-head">
                <span className="em-dues-total"><bdi>{pounds(total)}</bdi></span>
                <span className="em-dues-sub">{Tf('{v0} طالب عليهم فلوس لشهر {v1}', { v0: toArDigits(rows.length), v1: monthName(m) })}</span>
            </div>
            {rows.length === 0 ? <Caption>{Tf('مفيش حد عليه فلوس لشهر {v0} ✅', { v0: monthName(m) })}</Caption> : null}
        </Group>
        {rows.length ? <DuesQueue rows={rows} month={monthName(m)} /> : null}
        {rows.length ? <Group label={T('الطلبة')} heading>
            {rows.map(({ st, owed, group, registered }) => <div key={st.id} className="em-dues-row">
                <div className="em-dues-main">
                    <strong>{dnS(st)}</strong>
                    <span className="em-item-sub">{[group?.name ?? '', registered ? T('مستحقات مسجّلة') : T('من الحصص')].filter(Boolean).join(' · ')}</span>
                </div>
                <bdi className="em-dues-amt">{pounds(owed)}</bdi>
                <div className="em-dues-acts">
                    <WaPicker targets={waTargets(st)} text={duesText(st, owed)} label={<><Ic n="chat" s={15} />{T('تذكير')}</>} />
                    <FileButton variant="secondary" onClick={() => markPaid(st, owed)}>{T('تم الدفع')}</FileButton>
                    <FileButton variant="ghost" onClick={() => waive(st, owed)}>{T('إعفاء')}</FileButton>
                </div>
            </div>)}
        </Group> : null}
        {undo ? <Group label={T('آخر حركة')} heading>
            <Caption>{undo.kind === 'paid' ? Tf('اتسجل إن {v0} دفع {v1}.', { v0: undo.name, v1: pounds(undo.amount) }) : Tf('{v0} اتعفى من {v1} — مش متسجل إنه دفع.', { v0: undo.name, v1: pounds(undo.amount) })}</Caption>
            <FileButton variant="ghost" onClick={undoLast}>{T('تراجع')}</FileButton>
        </Group> : null}
    </>;
}

function reportDate(iso: string): string {
    const d = new Date(iso + 'T12:00:00');
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${WDAYS()[d.getDay()]} (${dd}/${mm}/${d.getFullYear()})`;
}

type ReportDraft = { groupId: string; studentId: string; secondId: string; duo: boolean; duoKind: 'ff' | 'mm' | 'fm' | null; date: string; time: string; timeTouched: boolean; covered: string; nextHw: string; prevHw: string; perf: string; perfLevel: string; gameIds: string[]; savedAt: number };
const REPORTS_KEY = 'er4.reports.v1';
const DRAFTS_G = 'er4.spielen.drafts';
const PUBS_G = 'er4.spielen.published';
const HIDDEN_G = 'er4.spielen.hiddenReady';
const REPORT_LAST_KEY = 'er4.reports.last';
function loadReports(): Record<string, ReportDraft> { try { const v = JSON.parse(localStorage.getItem(REPORTS_KEY) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } }
function saveReports(m: Record<string, ReportDraft>) { try { localStorage.setItem(REPORTS_KEY, JSON.stringify(m)); } catch { /* storage full — non-fatal */ } }
function loadLast(): { groupId?: string; studentId?: string; secondId?: string; duo?: boolean; duoKind?: 'ff' | 'mm' | 'fm' | null; date?: string; time?: string; cardName?: string; needGroup?: boolean } { try { const v = JSON.parse(localStorage.getItem(REPORT_LAST_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }

// حضور الطلبة في حصة واحدة: مفتاحه المجموعة + اليوم، وبيسجل لكل طالب حاضر ولا غايب.
// ده مالوش علاقة بحالة المجموعة ولا بالحصص اللي اتلغت — الحالة بتفضل زي ما هي.
const ATT_KEY = 'er4.att.v1';
type AttMap = Record<string, Record<string, 'in' | 'out'>>;
function loadAtt(): AttMap { try { const v = JSON.parse(localStorage.getItem(ATT_KEY) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? (v as AttMap) : {}; } catch { return {}; } }
function saveAtt(m: AttMap) { try { localStorage.setItem(ATT_KEY, JSON.stringify(m)); } catch { /* ignore */ } }
export function attFor(groupId: string, date: string): Record<string, 'in' | 'out'> {
    if (!groupId || !date) return {};
    return loadAtt()[`${groupId}|${date}`] ?? {};
}
function setAttFor(groupId: string, date: string, v: Record<string, 'in' | 'out'>) {
    if (!groupId || !date) return;
    const m = loadAtt();
    const k = `${groupId}|${date}`;
    if (Object.keys(v).length) m[k] = v; else delete m[k];
    saveAtt(m);
}

/** وقت التذكير الافتراضي: قبل حصة المجموعة الجاية بمدة تنبيه المجموعة (افتراضي ساعة)، وإلا بكرة ٦ مساءً. */
function hwDefaultAt(data: Data, groupId: string): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    const fmt = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const g = groupOf(data, groupId);
    let sched: Schedule | null = null;
    try { const c = localStorage.getItem('er4.schedule'); if (c) sched = JSON.parse(c) as Schedule; } catch { /* ignore */ }
    if (!sched) sched = BUNDLED_SCHEDULE;
    const next = upcomingSessions(sched, data.groups, data.students, [], 14, true)
        .find((x) => (groupForCard(x.s.name, data.groups, data.students)?.id ?? '') === groupId);
    if (next && g) {
        const [y, mo, da] = next.s.d.split('-').map(Number);
        const at = new Date(y, mo - 1, da, Math.floor(next.s.start / 60), next.s.start % 60, 0);
        const before = new Date(at.getTime() - (g.remMin ?? 60) * 60 * 1000);
        if (before.getTime() > Date.now()) return fmt(before);
    }
    const t = new Date(); t.setDate(t.getDate() + 1); t.setHours(18, 0, 0, 0);
    return fmt(t);
}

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
    const [hwAt, setHwAt] = useState('');
    const [hwMsg, setHwMsg] = useState('');
    const hwAtValue = hwAt || hwDefaultAt(data, groupId);
    const [prevHw, setPrevHw] = useState('');
    const [perf, setPerf] = useState('');
    const [perfLevel, setPerfLevel] = useState('');
    // لعبة منشورة تتضاف للتقرير — من ٣ مصادر: مسودات spielen المنشورة، كتالوج السيرفر المتخزن،
    // والألعاب الأقدم اللي اتعملت مع بعض على Files (لينكات ثابتة متاحة لأي حد معاها).
    type GameDraft = { id: string; title: string; pub?: string };
    type Pick = { id: string; title: string; link: string };
    // ألعاب الموقع الجاهزة (كل سباق جديد بيظهر هنا لوحده): من القائمة اللي بتتحمّل من الموقع، أو النسخة المدمجة لو مفيش نت.
    const [siteGames, setSiteGames] = useState<{ id: string; title: string }[]>(GUEST ? [] : BUILTIN_GAMES);
    useEffect(() => {
        if (GUEST) return;
        void fetch('https://deutsch-spielen.er4-mgr.workers.dev/presets.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j: unknown) => {
            if (Array.isArray(j) && j.length) setSiteGames((j as { id?: unknown; title?: unknown }[]).filter((x) => typeof x?.id === 'string' && typeof x?.title === 'string').map((x) => ({ id: x.id as string, title: x.title as string })));
        }).catch(() => { /* offline: built-in list */ });
    }, []);
    // الألعاب اللي اتمسحت من قسم الألعاب مابينفعش تفضل في اختيار التقرير — نفس قايمة المخفي.
    const hiddenReadyIds = ((): string[] => { try { const v = JSON.parse(localStorage.getItem(HIDDEN_G) || '[]'); return Array.isArray(v) ? v.map((x) => String(x)) : []; } catch { return []; } })();
    const legacy: Pick[] = GUEST ? [] : [...siteGames.filter((g) => !hiddenReadyIds.includes(g.id)).map((g) => ({ id: `site-${g.id}`, title: g.title, link: `https://deutsch-spielen.er4-mgr.workers.dev/g/${g.id}` })), ...LEGACY_GAMES.map((g) => ({ id: `legacy-${g.url}`, title: g.title, link: g.url }))];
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
        { value: 'excellent', label: T('ممتاز 🌟'), variants: [
            { f: 'ما شاء الله، مستواها النهاردة ممتاز وفاهمة الدرس ومستوعباه كويس جدًا.', m: 'ما شاء الله، مستواه النهاردة ممتاز وفاهم الدرس ومستوعبه كويس جدًا.', d: 'ما شاء الله، مستواهم النهاردة ممتاز وفاهمين الدرس ومستوعبينه كويس جدًا.' },
            { f: 'ما شاء الله عليها، أداء ممتاز النهاردة في الحصة، ربنا يزيدها من فضله.', m: 'ما شاء الله عليه، أداء ممتاز النهاردة في الحصة، ربنا يزيده من فضله.', d: 'ما شاء الله عليهم، أداء ممتاز النهاردة في الحصة، ربنا يزيدهم من فضله.' },
            { f: 'كانت حصة ممتازة النهاردة ما شاء الله، ومستواها فيها هايل.', m: 'كانت حصة ممتازة النهاردة ما شاء الله، ومستواه فيها هايل.', d: 'كانت حصة ممتازة النهاردة ما شاء الله، ومستواهم فيها هايل.' },
            { f: 'ما شاء الله، أداء رائع النهاردة في الحصة.', m: 'ما شاء الله، أداء رائع النهاردة في الحصة.', d: 'ما شاء الله، أداء رائع النهاردة في الحصة.' },
            { f: 'ربنا يبارك فيها، حصة ممتازة النهاردة ومستواها يفرّح.', m: 'ربنا يبارك فيه، حصة ممتازة النهاردة ومستواه يفرّح.', d: 'ربنا يبارك فيهم، حصة ممتازة النهاردة ومستواهم يفرّح.' },
            { f: 'مستواها النهاردة ممتاز ما شاء الله، وإن شاء الله تكمل بنفس المستوى.', m: 'مستواه النهاردة ممتاز ما شاء الله، وإن شاء الله يكمل بنفس المستوى.', d: 'مستواهم النهاردة ممتاز ما شاء الله، وإن شاء الله يكملوا بنفس المستوى.' },
        ] },
        { value: 'verygood', label: T('كويس جدًا 👍'), variants: [
            { f: 'مستواها النهاردة كويس جدًا والحمد لله.', m: 'مستواه النهاردة كويس جدًا والحمد لله.', d: 'مستواهم النهاردة كويس جدًا والحمد لله.' },
            { f: 'الحمد لله أداء كويس جدًا النهاردة في الحصة.', m: 'الحمد لله أداء كويس جدًا النهاردة في الحصة.', d: 'الحمد لله أداء كويس جدًا النهاردة في الحصة.' },
            { f: 'ما شاء الله حصة كويسة جدًا النهاردة، وإن شاء الله بالمراجعة تبقى ممتازة.', m: 'ما شاء الله حصة كويسة جدًا النهاردة، وإن شاء الله بالمراجعة يبقى ممتاز.', d: 'ما شاء الله حصة كويسة جدًا النهاردة، وإن شاء الله بالمراجعة يبقوا ممتازين.' },
            { f: 'ما شاء الله، حصة كويسة جدًا النهاردة ومستواها مطمّن.', m: 'ما شاء الله، حصة كويسة جدًا النهاردة ومستواه مطمّن.', d: 'ما شاء الله، حصة كويسة جدًا النهاردة ومستواهم مطمّن.' },
            { f: 'الحمد لله، مستواها النهاردة كويس جدًا وفاهمة اللي اتشرح.', m: 'الحمد لله، مستواه النهاردة كويس جدًا وفاهم اللي اتشرح.', d: 'الحمد لله، مستواهم النهاردة كويس جدًا وفاهمين اللي اتشرح.' },
            { f: 'أداء كويس جدًا النهاردة بحمد الله، وربنا يزيدها.', m: 'أداء كويس جدًا النهاردة بحمد الله، وربنا يزيده.', d: 'أداء كويس جدًا النهاردة بحمد الله، وربنا يزيدهم.' },
        ] },
        { value: 'good', label: T('كويس'), variants: [
            { f: 'مستواها النهاردة كويس، ومحتاجة مراجعة بسيطة على اللي اتشرح.', m: 'مستواه النهاردة كويس، ومحتاج مراجعة بسيطة على اللي اتشرح.', d: 'مستواهم النهاردة كويس، ومحتاجين مراجعة بسيطة على اللي اتشرح.' },
            { f: 'أداء كويس النهاردة والحمد لله، ومحتاجة تدريب أكتر على اللي اتشرح.', m: 'أداء كويس النهاردة والحمد لله، ومحتاج تدريب أكتر على اللي اتشرح.', d: 'أداء كويس النهاردة والحمد لله، ومحتاجين تدريب أكتر على اللي اتشرح.' },
            { f: 'كانت حصة كويسة النهاردة، وبالمراجعة إن شاء الله المستوى هيبقى أحسن.', m: 'كانت حصة كويسة النهاردة، وبالمراجعة إن شاء الله المستوى هيبقى أحسن.', d: 'كانت حصة كويسة النهاردة، وبالمراجعة إن شاء الله المستوى هيبقى أحسن.' },
            { f: 'مستواها النهاردة كويس، وشوية تدريب كمان هيفرق معاها.', m: 'مستواه النهاردة كويس، وشوية تدريب كمان هيفرق معاه.', d: 'مستواهم النهاردة كويس، وشوية تدريب كمان هيفرق معاهم.' },
            { f: 'الحمد لله مستواها كويس النهاردة، ومحتاجة نكمّل عليه بالمراجعة.', m: 'الحمد لله مستواه كويس النهاردة، ومحتاج نكمّل عليه بالمراجعة.', d: 'الحمد لله مستواهم كويس النهاردة، ومحتاجين نكمّل عليه بالمراجعة.' },
            { f: 'كانت حصة كويسة النهاردة، ومع المذاكرة هتبقى أحسن إن شاء الله.', m: 'كانت حصة كويسة النهاردة، ومع المذاكرة هيبقى أحسن إن شاء الله.', d: 'كانت حصة كويسة النهاردة، ومع المذاكرة هيبقوا أحسن إن شاء الله.' },
        ] },
        { value: 'review', label: T('محتاج مراجعة 💪'), variants: [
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
    const closing = `مع تحيات: *${brandName()}* 🇩🇪`;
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
    // حفظ التقرير في الموبايل ورفعه للبوابة، من غير أي رسالة. بيرجع false لو التقرير مش كامل.
    const persistDraft = (): boolean => {
        if (loadedKey !== draftKey) return false;
        if (!groupId || !student || (duo && !second)) return false;
        const has = covered || nextHw || prevHw || perf || gameIds.length || timeTouched;
        if (!has) return false;
        const m = loadReports();
        m[draftKey] = { groupId, studentId: student?.id ?? '', secondId: second?.id ?? '', duo, duoKind, date, time, timeTouched, covered, nextHw, prevHw, perf, perfLevel, gameIds, savedAt: Date.now() };
        saveReports(m);
        const games = pickedGames.map((g) => ({ title: g.title, link: g.link }));
        void pushReport(student, date, reportText, games);
        if (duo && second) void pushReport(second, date, reportText, games);
        setSavedTick((n) => n + 1);
        return true;
    };
    const saveNow = () => {
        if (loadedKey !== draftKey) return;
        if (!groupId) { setSaveMsg(T('اختار المجموعة الأول وبعدها احفظ التقرير.')); return; }
        if (!student || (duo && !second)) { setSaveMsg(T('اختار الطالب الأول وبعدها احفظ التقرير.')); return; }
        const has = covered || nextHw || prevHw || perf || gameIds.length || timeTouched;
        if (!has) { setSaveMsg(T('املا حاجة في التقرير الأول وبعدها احفظه.')); return; }
        persistDraft();
        const back = loadReports()[draftKey];
        setSaveMsg(back ? Tf('✅ اتحفظ تقرير حصة {v0}{v1} — هتلاقيه تحت في «تقارير محفوظة».', { v0: reportDate(date), v1: time ? ' · ' + time : '' }) : T('معرفتش أحفظ التقرير — مساحة التخزين على الموبايل مش متاحة.'));
    };
    // «ابعت» بيحفظ التقرير كمان، عشان مش محتاج تدوس «احفظ» الأول.
    const sendAndSave = () => { persistDraft(); };
    const openSaved = (d: ReportDraft) => { setStudentPicked(true); setSecondPicked(true); setGroupId(d.groupId); setStudentId(d.studentId); setSecondId(d.secondId); setDuo(d.duo); setDuoKind(d.duoKind); setDate(d.date); };
    const deleteSaved = (k: string) => { const m = loadReports(); delete m[k]; saveReports(m); if (k === draftKey) { setCovered(''); setNextHw(''); setPrevHw(''); setPerf(''); setPerfLevel(''); setGameIds([]); setTimeTouched(false); } setSavedTick((n) => n + 1); };
    // لينك بوابة كل طالب (من البوابة نفسها)؛ لو لسه مجاش أو مفيش كود، السطر مبيظهرش.
    const [portalLinks, setPortalLinks] = useState<Record<string, string>>({});
    const linkIds = [student?.id, duo ? second?.id : undefined].filter((x): x is string => !!x);
    const linkKey = linkIds.join(',');
    useEffect(() => {
        let live = true;
        for (const st of [student, duo ? second : undefined]) {
            if (!st) continue;
            void studentPortalLink(st).then((l) => { if (live && l) setPortalLinks((m) => (m[st.id] === l ? m : { ...m, [st.id]: l })); }).catch(() => { /* offline: no link line */ });
        }
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [linkKey]);
    const lines: string[] = [];
    lines.push(greeting);
    // لينكات صفحات الطلبة على البورتال: أول حاجة بعد السلام، عشان ولي الأمر يشوفها على طول.
    for (const who of [student, duo ? second : undefined]) {
        const lk = who ? portalLinks[who.id] ?? '' : '';
        if (lk) lines.push(`صفحة ${(who?.name ?? '').trim().split(/\s+/)[0]} على البورتال: ${lk}`);
    }
    lines.push(`حبيت أبلغ حضرتك بتقرير حصة الألماني ${duo && duoKind !== 'fm' ? noun.replace(/^ال/, 'لل') : `لـ ${noun}`} ${namesText} 🇩🇪:`);
    lines.push(`📅 اليوم: ${reportDate(date)}`);
    lines.push(`⏰ الساعة: ${time || '...'}`);
    // الحضور من شيت الحصة: لو الطالب معلّم حاضر/غايب في الحصة دي، السطر ده بيظهر في التقرير اللي بيتابع لولي الأمر.
    const attNow = student ? attFor(groupId, date)[student.id] : undefined;
    if (attNow === 'in') lines.push('🟢 الحضور: حاضر في الحصة');
    if (attNow === 'out') lines.push('🔴 الحضور: غايب عن الحصة');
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
    if (student) {
        const gr = runsFor(student.id, date);
        if (gr.length) {
            const fem = !!student.female;
            const vb = fem ? 'جاوبت صح' : 'جاوب صح';
            const need = fem ? 'ومحتاجة تدريب على' : 'ومحتاج تدريب على';
            const one = (r: GameRun) => {
                const nm = '«' + gameName(r.game) + '»' + (r.topic ? ' مع ' + r.topic : '');
                const score = vb + ' ' + r.correct + ' من ' + r.total;
                const train = !r.wrong.length ? 'وكلها صح' : r.game === 'satz' ? need + ' ' + wrongLine(r) : need + ' الكلمات: ' + r.wrong.slice(0, 5).join('، ');
                return nm + '، ' + score + '، ' + train;
            };
            lines.push('');
            lines.push(gr.length === 1 ? 'اتعملت في الحصة لعبة ' + one(gr[0]) + '.' : 'اتعملت في الحصة ألعاب: ' + gr.map(one).join('، و') + '.');
        }
    }
    lines.push('');
    lines.push(closing);
    // الإيموجي بتتشال من نص الرسالة زي باقي نصوص البرنامج (الجهاز مش دايمًا بيرسمها)
    const reportText = stripEmoji(lines.join('\n'));
    // في تقرير الاتنين: أرقام الاتنين كلهم باسم صاحب كل رقم — مفيش افتراض إن ولي الأمر واحد، وإنت اللي بتختار.
    const reportTargets: WaTarget[] = ((): WaTarget[] => {
        if (!student) return [];
        if (!duo || !second) return waTargets(student);
        const byNum = new Map<string, { who: string; names: string[] }>();
        for (const st of [student, second]) for (const t of waTargets(st)) { const e = byNum.get(t.num); if (e) e.names.push(st.name); else byNum.set(t.num, { who: t.who, names: [st.name] }); }
        const out: WaTarget[] = [...byNum].map(([num, e]) => ({ num, who: `${e.who} — ${e.names.join(' و')}` }));
        return out;
    })();
    const hwWaText = (() => {
        const names = [student, second].filter(Boolean) as Student[];
        const body = names.length > 1
            ? names.map((s) => `• ${s.name}: ${nextHw.trim()}`).join('\n')
            : nextHw.trim();
        return `📝 تذكير بالواجب\n${body}`;
    })();
    return <>
        <Group label={T('تقرير الحصة')} heading>
            {needGroup && !groupId ? <Callout title={T('اختار المجموعة بنفسك')} tone="warning">{Tf('الحصة «{v0}» اسمها مش مطابق لمجموعة واحدة بعينها، فمفيش مجموعة اتحددت لوحدها. اختار المجموعة والطالب من تحت (التاريخ والساعة جايين من الحصة).', { v0: last.cardName ?? '' })}</Callout> : null}
            {needStudent && groupId ? <Callout title={T('اختار الطالب بنفسك')} tone="warning">{T('المجموعة دي فيها أكتر من طالب، ومفيش طالب اتحدد لوحده. اختار الطالب (أو «اتنين» للأخوات) قبل ما تكتب أو تحفظ.')}</Callout> : null}
            <Field label={T('المجموعة')}><Seg options={data.groups.map((gr) => ({ value: gr.id, label: gr.name }))} value={groupId} onChange={pickGroup} /></Field>
            {groupStudents.length > 0 ? <Field label={T('الطالب')}><Seg options={groupStudents.map((s) => ({ value: s.id, label: dnS(s) }))} value={student?.id ?? ''} onChange={pickStudent} /></Field> : <Caption>{T('مفيش طلبة في المجموعة دي.')}</Caption>}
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
            <Field label={T('اللي اتشرح النهاردة في الحصة')}>
                <Seg options={[{ value: 'حلينا البوكليت كله', label: T('حلينا البوكليت كله') }, { value: 'تم شرح درس اليوم ومراجعته', label: T('شرح درس ومراجعته') }, { value: 'تم حل جزء من الوحدة', label: T('حل جزء من الوحدة') }, { value: 'مراجعة اللي فات', label: T('مراجعة اللي فات') }]} value="" onChange={setCovered} />
                <input className="em-input" value={covered} onChange={(e) => setCovered(e.target.value)} placeholder={T('أو اكتب اللي اتشرح بنفسك')} />
            </Field>
            <Field label={T('الواجب المطلوب للمرة الجاية')}>
                <Seg options={[{ value: 'لا يوجد واجب', label: T('لا يوجد واجب') }, { value: 'الجزء التالي من الوحدة', label: T('الجزء التالي من الوحدة') }, { value: 'مراجعة وتحضير للامتحان', label: T('مراجعة وتحضير للامتحان') }]} value="" onChange={setNextHw} />
                <input className="em-input" value={nextHw} onChange={(e) => setNextHw(e.target.value)} placeholder={T('أو اكتب الواجب بنفسك — سيبه فاضي لو مفيش')} />
            </Field>
            <Field label={T('تذكير بالواجب')}>
                <input className="em-input" dir="ltr" type="datetime-local" value={hwAtValue} onChange={(e) => setHwAt(e.target.value)} />
                <FileButton variant="ghost" disabled={!nextHw.trim() || !hwAtValue} onClick={() => {
                    const at = new Date(hwAtValue);
                    const names = [student, second].filter(Boolean) as Student[];
                    setHwMsg('...');
                    void scheduleHomeworkReminder(names.map((s) => ({ name: s.name.trim().split(/\s+/)[0], text: nextHw.trim() })), at).then(setHwMsg).catch(() => setHwMsg(''));
                }}>{T('سجّل التذكير')}</FileButton>
                {hwMsg ? <Caption>{hwMsg}</Caption> : null}
                {student && nextHw.trim() ? <WaPicker targets={reportTargets} text={hwWaText} label={<><Ic n="chat" s={15} />{T('تذكير واتساب')}</>} /> : null}
            </Field>
            <Field label={T('حل الواجب السابق (اختياري)')}>
                <Seg options={[{ value: 'تم الحل بالكامل 👍', label: T('تم الحل بالكامل 👍') }, { value: 'حل جزء من الواجب', label: T('حل جزء منه') }, { value: 'لم يحل الواجب', label: T('لم يحل') }]} value="" onChange={(v) => setPrevHw(`• حالة الحل: ${v}`)} />
                <textarea className="em-report" rows={2} value={prevHw} onChange={(e) => setPrevHw(e.target.value)} placeholder="• الواجب كان: مراجعة وتحضير للامتحان
• حالة الحل: تم الحل بالكامل 👍" />
            </Field>
            <Field label={T('مستوى وأداء الطالب اليوم')}>
                {mode === null ? <Caption>{T('اختار النوع الأول عشان الاقتراحات تطلع بصيغة صح.')}</Caption> : <Seg options={perfOptions.map((o) => ({ value: o.value, label: o.label }))} value="" onChange={pickPerf} />}
                <textarea className="em-report" rows={3} value={perf} onChange={(e) => { setPerf(e.target.value); setPerfLevel(''); }} placeholder={T('ما شاء الله مستواها هايل وفاهمة الدرس...')} />
                {perfLevel && perf ? <button type="button" className="em-ghost em-cycle" onClick={cyclePerf}>{T('🔄 صيغة تانية')}</button> : null}
            </Field>
            <Field label={T('لعبة تتبعت مع التقرير (اختياري)')}>
                {pubGames.length > 0 ? <div className="em-seg" role="group" aria-label={T('ألعاب التقرير')}>
                    <button type="button" className={'em-seg-btn' + (gameIds.length === 0 ? ' is-on' : '')} onClick={() => setGameIds([])}>{T('بدون لعبة')}</button>
                    {pubGames.map((g) => <button key={g.id} type="button" aria-pressed={gameIds.includes(g.id)} className={'em-seg-btn' + (gameIds.includes(g.id) ? ' is-on' : '')} onClick={() => toggleGame(g.id)}>{gameIds.includes(g.id) ? `✓ ${gameIds.indexOf(g.id) + 1} · ` : ''}{g.title}</button>)}
                </div> : <Caption>{T('مفيش لعبة منشورة لسه.')}</Caption>}
            </Field>
            <Caption>{T('نص التقرير الجاهز للنسخ:')}</Caption>
            <textarea className="em-report" readOnly value={reportText} rows={12} />
            <CopyButton text={reportText} label={T('انسخ تقرير الحصة')} variant="primary" />
            <FileButton variant="secondary" onClick={saveNow}>{E('1f4be')}{T('احفظ التقرير')}</FileButton>
            {saveMsg ? <Caption>{saveMsg}</Caption> : null}
            {PORTAL_PUSH === 'button' && student ? <FileButton variant="secondary" onClick={() => { sendAndSave(); setSaveMsg(T('اترفع لصفحة الطالب ✅')); }}>{E('1f310')}{T('ارفع لصفحة الطالب')}</FileButton> : null}
            {student ? <span style={{ display: 'contents' }} onClickCapture={PORTAL_PUSH === 'send' ? sendAndSave : undefined}><WaPicker targets={reportTargets} text={reportText} label={<><Ic n="chat" s={15} />{T('ابعتها واتساب')}</>} /></span> : null}
        </Group>
        {student ? (() => { const runs = runsFor(student.id, date); return runs.length ? <Group label={T('لعبة اتلعبت في الحصة دي')} heading>
            {runs.map((r) => <Item key={r.id} title={<>{gameName(r.game)}{r.topic ? ' · ' + r.topic : ''}</>} sub={<><bdi dir="ltr">{r.correct + ' / ' + r.total}</bdi>{r.wrong.length ? <><br />{T('محتاج تدريب:')} {wrongLine(r)}</> : null}</>} />)}
        </Group> : null; })() : null}
        <Group label={T('تقارير محفوظة')} heading>
            {savedList.length === 0 ? <Caption>{T('لسه مفيش تقارير محفوظة.')}</Caption> : savedList.map(([k, d]) => {
                const st = data.students.find((x) => x.id === d.studentId);
                const st2 = d.duo ? data.students.find((x) => x.id === d.secondId) : undefined;
                return <Item key={k} title={`${st?.name ?? T('طالب متمسوح')}${st2 ? ' و' + st2.name : ''} — ${groupOf(data, d.groupId)?.name ?? ''}`} sub={`${reportDate(d.date)}${d.time ? ' · ' + d.time : ''}`}>
                    <span className="em-item-actions">
                        <button type="button" className="em-ghost" onClick={() => openSaved(d)}>{T('افتح وعدّل')}</button>
                        <button type="button" className="em-ghost em-del" onClick={() => deleteSaved(k)}>{T('امسح')}</button>
                    </span>
                </Item>;
            })}
        </Group>
        <ReportsWipe onWiped={() => setSavedTick((n) => n + 1)} />
    </>;
}


/** نسخة احتياطية من كل التقارير بعدين مسحها. المسح مش بيشتغل غير لما النسخة تتنسخ فعلًا. */
function ReportsWipe({ onWiped }: { onWiped: () => void }) {
    const [json, setJson] = useState('');
    const [copied, setCopied] = useState(0);
    const [msg, setMsg] = useState('');
    const [file, setFile] = useState('');
    const count = Object.keys(loadReports()).length;
    const backup = () => {
        const m = loadReports();
        const n = Object.keys(m).length;
        const text = JSON.stringify({ v: 1, kind: 'er4.reports', at: new Date().toISOString(), count: n, reports: m }, null, 1);
        setJson(text);
        setMsg('');
        setFile('');
        const fname = `er4-reports-${todayStr()}.json`;
        void shareText(fname, text).then((ok) => setFile(ok ? fname : ''));
        void navigator.clipboard.writeText(text)
            .then(() => { setCopied(n); setMsg(Tf('اتنسخت نسخة احتياطية فيها {v0} تقرير — احتفظ بها قبل المسح.', { v0: n })); })
            .catch(() => { setMsg(T('انسخ النص اللي تحت الأول.')); });
    };
    const wipe = () => {
        if (!copied) return;
        if (!window.confirm(Tf('تمسح {v0} تقرير من البرنامج؟ النسخة الاحتياطية اللي نسختها هي اللي ترجعها لو حبيت.', { v0: count }))) return;
        const n = Object.keys(loadReports()).length;
        try {
            localStorage.setItem('er4.reports.v1', '{}');
            localStorage.removeItem('er4.reports.last');
            setMsg(Tf('اتمسح {v0} تقرير. تقارير البورتال زي ما هي.', { v0: n }));
            setCopied(0);
            setJson('');
            onWiped();
        } catch { setMsg(T('حصلت مشكلة، مفيش حاجة اتمسحت.')); }
    };
    return <Group label={T('مسح التقارير')} heading>
        <Caption>{T('خد نسخة احتياطية الأول، وبعدها امسح كل التقارير من البرنامج.')}</Caption>
        <FileButton variant="ghost" onClick={backup}>{T('نسخة احتياطية من التقارير')}</FileButton>
        {json ? <textarea className="em-report em-code" readOnly value={json} rows={5} dir="ltr" /> : null}
        {json ? <CopyButton text={json} label={T('انسخ النسخة الاحتياطية')} /> : null}
        {file ? <Caption>{Tf('جهزت الملف {v0} — اختار من مشاركة أندرويد «حفظ في الملفات» أو Drive.', { v0: file })}</Caption> : null}
        <FileButton variant="ghost" disabled={!copied || !count} onClick={wipe}>{T('امسح كل التقارير')}</FileButton>
        {msg ? <Caption>{msg}</Caption> : null}
    </Group>;
}


/** «ابدأ من جديد»: نسخة كاملة من كل حاجة على الجهاز ← نسخ/ملف ← تأكيد ← مسح بيانات الطلبة كلها، والمجموعات تفضل بأسعار 200 جنيه للحصة لكل طالب. */
const RESET_EXPORT_SKIP = ['er4.sync.cfg', 'er4.gsync.cfg', 'er4-key.b64'];
const RESET_WIPE = ['er4-manager.v1', 'er4.sessionstate.v1', 'er4.tempsessions.v1', 'er4.reports.v1', 'er4.reports.last', 'er4.spielen.drafts', 'er4.spielen.published', 'er4.spielen.hiddenReady', 'er4.priceplan.v1', 'er4.migr.v114', 'er4.group.files', 'er4.att.v1', 'er4.pkg.alerts.v1', 'er4.due.alerts.v1'];

function FreshStart({ data }: { data: Data }) {
    const [json, setJson] = useState('');
    const [copied, setCopied] = useState(false);
    const [file, setFile] = useState('');
    const [msg, setMsg] = useState('');
    const [busy, setBusy] = useState(false);
    const [report] = useState(() => { try { return localStorage.getItem('er4.reset.report') ?? ''; } catch { return ''; } });
    const [restoreTxt, setRestoreTxt] = useState('');
    const [rmsg, setRmsg] = useState('');
    // بنعدّ صفوف الطلبة اللي لسه موجودين بس. صفوف الطلبة اللي اتمسحوا بتتعدّ لوحدها («قديمة»)
    // عشان الأرقام ما تطلعش متناقضة (٠ طالب و٣ دفعات).
    const liveIds = () => new Set(data.students.map((x) => x.id));
    const counts = () => {
        let games = 0;
        [DRAFTS_G, PUBS_G, HIDDEN_G].forEach((k) => { try { const v = JSON.parse(localStorage.getItem(k) || '[]'); games += Array.isArray(v) ? v.length : 0; } catch { /* ignore */ } });
        const ids = liveIds();
        const reps = Object.keys(loadReports());
        return {
            students: data.students.length, sessions: data.sessions.length, grades: data.grades.filter((g) => ids.has(g.studentId)).length,
            homework: data.homework.length, payments: data.payments.filter((x) => ids.has(x.studentId)).length + (data.groupPayments ?? []).length,
            reports: reps.filter((k) => ids.has(loadReports()[k].studentId)).length, games,
            old: data.payments.filter((x) => !ids.has(x.studentId)).length + reps.filter((k) => !ids.has(loadReports()[k].studentId)).length,
        };
    };
    // نسخ النسخة الكاملة: بنجرّب الحافظة، ولو رفضت (بيحصل على أندرويد) بنكمّل بالطريقة القديمة.
    // المسح بيتفتح لما النسخة تتنسخ فعلًا أو تتحفظ كملف — مش على محاولة نسخ واحدة ممكن تفشل بصمت.
    const copyOut = async (text: string, sections: number) => {
        let ok = false;
        try { await navigator.clipboard.writeText(text); ok = true; } catch { /* WebView: fallback below */ }
        if (!ok) {
            try {
                const ta = document.createElement('textarea');
                ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
                document.body.appendChild(ta); ta.focus(); ta.select();
                ok = document.execCommand('copy'); ta.remove();
            } catch { ok = false; }
        }
        if (ok) { setCopied(true); setMsg(Tf('النسخة الكاملة جاهزة ({v0} قسم) — احتفظ بها قبل المسح.', { v0: String(sections) })); }
        else setMsg(T('انسخ النص اللي تحت الأول.'));
    };
    const backup = () => {
        const keys: Record<string, string> = {};
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k || !k.startsWith('er4') || RESET_EXPORT_SKIP.includes(k)) continue;
            keys[k] = localStorage.getItem(k) ?? '';
        }
        const text = JSON.stringify({ v: 1, kind: 'er4.full', at: new Date().toISOString(), keys }, null, 1);
        setJson(text);
        setMsg('');
        setFile('');
        try { localStorage.removeItem('er4.reset.report'); } catch { /* ignore */ }
        const fname = `er4-full-${todayStr()}.json`;
        void shareText(fname, text).then((ok) => setFile(ok ? fname : ''));
        void copyOut(text, Object.keys(keys).length);
    };
    const wipe = () => {
        if ((!copied && !file) || busy) return;
        const c = counts();
        if (!window.confirm(Tf('تمسح كل بيانات الطلبة؟ {v0} طالب و{v1} حصة و{v2} دفعة و{v3} تقرير هيتشالوا. مجموعاتك وجدولك هيفضلوا، والسعر هيبقى 200 جنيه للحصة لكل طالب.', { v0: c.students, v1: c.sessions, v2: c.payments, v3: c.reports }))) return;
        setBusy(true);
        try {
            RESET_WIPE.forEach((k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } });
            try { indexedDB.deleteDatabase('er4-groupfiles'); } catch { /* ignore */ }
            const from = todayStr();
            const fresh: Data = {
                course: {},
                students: [], sessions: [], homework: [], grades: [], payments: [], groupPayments: [],
                groups: data.groups.map((g) => ({ ...g, fee: 0, lessonFee: 200, feeScope: 'each' as const, priceHistory: [{ from, price: 200, scope: 'each' as const }] })),
            };
            localStorage.setItem('er4-manager.v1', JSON.stringify(fresh));
            localStorage.setItem('er4.reset.report', Tf('اتمسح: {v0} طالب · {v1} حصة · {v2} درجة · {v3} واجب · {v4} دفعة · {v5} تقرير · {v6} لعبة. ومجموعاتك بقت 200 جنيه للحصة لكل طالب من {v7}.', { v0: c.students, v1: c.sessions, v2: c.grades, v3: c.homework, v4: c.payments, v5: c.reports, v6: c.games, v7: from }));
            window.location.reload();
        } catch {
            setBusy(false);
            setMsg(T('حصلت مشكلة، مفيش حاجة اتمسحت.'));
        }
    };
    // نسخة داخلية: البرنامج بيحتفظ بصورة كاملة من البيانات أول ما الميزة دي نزلت. زرار واحد بيرجّعها.
    const [pre] = useState<{ at: string; data: Data } | null>(() => {
        try {
            const raw = localStorage.getItem('er4.backup.preprivate.v1');
            const o = raw ? (JSON.parse(raw) as { at?: string; data?: Data }) : null;
            return o && o.data && Array.isArray(o.data.students) && Array.isArray(o.data.groups) ? { at: o.at ?? '', data: o.data } : null;
        } catch { return null; }
    });
    const [srv] = useState<{ when: string; students: number; groups: number } | null>(() => {
        try {
            const o = JSON.parse(localStorage.getItem('er4.restore.v1') ?? 'null') as { when?: string; students?: number; groups?: number } | null;
            return o && o.when ? { when: o.when, students: Number(o.students ?? 0), groups: Number(o.groups ?? 0) } : null;
        } catch { return null; }
    });
    const [srvMsg, setSrvMsg] = useState('');
    const restoreServer = () => {
        const tk = (() => { try { return localStorage.getItem('er4.token') ?? ''; } catch { return ''; } })();
        if (!tk) { setSrvMsg(T('مفيش تسجيل دخول على الجهاز — اختار ملف النسخة تحت.')); return; }
        setSrvMsg('...');
        void fetch(`${WORKER_URL}/plan`, { headers: { Authorization: `Bearer ${tk}` } })
            .then((r) => (r.ok ? r.json() : null))
            .then((pl) => {
                const rst = (pl as { restore?: { at?: string; data?: Data } } | null)?.restore;
                if (!rst || !rst.data || !Array.isArray(rst.data.students) || rst.data.students.length === 0) { setSrvMsg(T('مفيش نسخة محفوظة على النت.')); return; }
                if (!window.confirm(Tf('هيترجع: {v0} طالب و{v1} مجموعة من النسخة المحفوظة. البيانات الحالية هتتستبدل. تكمل؟', { v0: String(rst.data.students.length), v1: String(rst.data.groups.length) }))) { setSrvMsg(''); return; }
                try {
                    localStorage.setItem('er4-manager.v1', JSON.stringify(rst.data));
                    localStorage.setItem('er4.restore.v1', JSON.stringify({ at: rst.at ?? '', students: rst.data.students.length, groups: rst.data.groups.length, when: new Date().toISOString() }));
                    localStorage.setItem('er4.reset.report', T('اتسترجع من النسخة المحفوظة. البرنامج هيعيد التحميل.'));
                } catch { /* ignore */ }
                window.location.reload();
            })
            .catch(() => setSrvMsg(T('مفيش نت دلوقتي.')));
    };
    const googleAuth = async (): Promise<{ token: string; data: Data | null } | null> => {
        const r = await googleSignInToken();
        if (!r || !r.idToken) { setSrvMsg(T('مش عرفت أسجّل بجوجل.')); return null; }
        try {
            const res = await fetch(`${WORKER_URL}/auth/google`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id_token: r.idToken }) });
            const j = (await res.json().catch(() => null)) as { token?: string; data?: Data | null; link?: { at?: string; data?: Data } } | null;
            if (!res.ok || !j || !j.token) { setSrvMsg(T('تسجيل جوجل مرفوض.')); return null; }
            try { localStorage.setItem('er4.token', j.token); } catch { /* ignore */ }
            const d = (j.data && Array.isArray(j.data.students)) ? j.data : ((j.link && j.link.data && Array.isArray(j.link.data.students)) ? j.link.data : null);
            return { token: j.token, data: d };
        } catch { setSrvMsg(T('مفيش نت دلوقتي.')); return null; }
    };
    const restoreGoogle = async () => {
        setSrvMsg('...');
        const a = await googleAuth();
        if (!a) return;
        if (!a.data) { setSrvMsg(T('مفيش نسخة على حساب جوجل.')); return; }
        if (!window.confirm(Tf('هيترجع: {v0} طالب و{v1} مجموعة من حساب جوجل. البيانات الحالية هتتستبدل. تكمل؟', { v0: String(a.data.students.length), v1: String(a.data.groups.length) }))) { setSrvMsg(''); return; }
        try {
            localStorage.setItem('er4-manager.v1', JSON.stringify(a.data));
            localStorage.setItem('er4.reset.report', T('اتسترجع من حساب جوجل. البرنامج هيعيد التحميل.'));
        } catch { /* ignore */ }
        window.location.reload();
    };
    const saveGoogle = async () => {
        setSrvMsg('...');
        const a = await googleAuth();
        if (!a) return;
        try {
            const res = await fetch(`${WORKER_URL}/me/data`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${a.token}` }, body: JSON.stringify({ data }) });
            const j = (await res.json().catch(() => null)) as { ok?: boolean; students?: number; groups?: number } | null;
            setSrvMsg(res.ok && j && j.ok ? Tf('اتحفظ على حساب جوجل: {v0} طالب و{v1} مجموعة.', { v0: String(j.students ?? 0), v1: String(j.groups ?? 0) }) : T('مش عرفت أحفظ على حساب جوجل.'));
        } catch { setSrvMsg(T('مفيش نت دلوقتي.')); }
    };
    const restoreFileRef = useRef<HTMLInputElement | null>(null);
    const importRestore = (f: File) => {
        setSrvMsg('...');
        const rd = new FileReader();
        rd.onload = () => {
            try {
                const rawTxt = String(rd.result ?? '').trim().replace(/^\uFEFF/, '');
                const o = JSON.parse(rawTxt) as { kind?: string; keys?: Record<string, string>; data?: Data } & Partial<Data>;
                // النسخة الكاملة فيها كل الأقسام (تقارير، حالات الحصص، الحضور...) — بترجع كلها، مش الطلبة بس.
                if (o?.kind === 'er4.full' && o.keys && typeof o.keys === 'object') {
                    const secs = Object.keys(o.keys).length;
                    if (!window.confirm(Tf('هيترجع النسخة الكاملة ({v0} قسم) من الملف. البيانات الحالية هتتستبدل. تكمل؟', { v0: String(secs) }))) { setSrvMsg(''); return; }
                    Object.entries(o.keys).forEach(([k, v]) => { if (typeof v === 'string') { try { localStorage.setItem(k, v); } catch { /* ignore */ } } });
                    localStorage.setItem('er4.reset.report', T('اتسترجع من الملف. البرنامج هيعيد التحميل.'));
                    window.location.reload();
                    return;
                }
                const d = (o && o.data ? o.data : (o as Data));
                if (!d || !Array.isArray(d.students) || !Array.isArray(d.groups)) { setSrvMsg(T('الملف مش نسخة صالحة.')); return; }
                if (!window.confirm(Tf('هيترجع: {v0} طالب و{v1} مجموعة من الملف. البيانات الحالية هتتستبدل. تكمل؟', { v0: String(d.students.length), v1: String(d.groups.length) }))) { setSrvMsg(''); return; }
                localStorage.setItem('er4-manager.v1', JSON.stringify(d));
                localStorage.setItem('er4.reset.report', T('اتسترجع من الملف. البرنامج هيعيد التحميل.'));
                window.location.reload();
            } catch { setSrvMsg(T('الملف مش مقروء.')); }
        };
        rd.readAsText(f);
    };
    const restoreInner = () => {
        if (!pre) return;
        if (!window.confirm(Tf('هيترجع: {v0} طالب و{v1} مجموعة من النسخة الداخلية. البيانات الحالية هتتستبدل. تكمل؟', { v0: String(pre.data.students.length), v1: String(pre.data.groups.length) }))) return;
        try {
            localStorage.setItem('er4-manager.v1', JSON.stringify(pre.data));
            localStorage.setItem('er4.reset.report', T('اتسترجع من النسخة الداخلية. البرنامج هيعيد التحميل.'));
        } catch { /* ignore */ }
        window.location.reload();
    };
    const restore = () => {
        const t = restoreTxt.trim();
        if (!t) return;
        try {
            const o = JSON.parse(t) as { kind?: string; keys?: Record<string, string> };
            if (o?.kind !== 'er4.full' || !o.keys || typeof o.keys !== 'object') { setRmsg(T('دي مش نسخة كاملة من البرنامج.')); return; }
            Object.entries(o.keys).forEach(([k, v]) => { if (typeof v === 'string') { try { localStorage.setItem(k, v); } catch { /* ignore */ } } });
            localStorage.setItem('er4.reset.report', T('اتسترجع. البرنامج هيعيد التحميل.'));
            window.location.reload();
        } catch {
            setRmsg(T('النص مش مفهوم.'));
        }
    };
    return <Group label={T('ابدأ من جديد')} icon="267b" heading fold>
        <Caption>{T('نسخة كاملة الأول، وبعدها امسح كل بيانات الطلبة. مفيش مسح قبل ما النسخة تتنسخ.')}</Caption>
        <FileButton variant="ghost" onClick={backup}>{T('نسخة كاملة من كل البيانات')}</FileButton>
        {json ? <textarea className="em-report em-code" readOnly value={json} rows={4} dir="ltr" /> : null}
        {json ? <CopyButton text={json} label={T('انسخ النسخة الكاملة')} onDone={() => { setCopied(true); setMsg(Tf('النسخة الكاملة جاهزة ({v0} قسم) — احتفظ بها قبل المسح.', { v0: String(Object.keys(jsonKeys(json)).length) })); }} /> : null}
        {file ? <Caption>{Tf('جهزت الملف {v0} — اختار من مشاركة أندرويد «حفظ في الملفات» أو Drive.', { v0: file })}</Caption> : null}
        {msg ? <Caption>{msg}</Caption> : null}
        {counts().old > 0 ? <Caption>{Tf('فيه {v0} صف قديم لطلبة اتمسحوا (دفعات أو تقارير). مش محسوب في الأرقام اللي فوق، وزرار المسح بيمسحه برضه.', { v0: counts().old })}</Caption> : null}
        {(!copied && !file) ? <Caption>{T('زرار المسح بيتفتح بعد ما النسخة تتنسخ أو تتحفظ كملف.')}</Caption> : null}
        <FileButton variant="ghost" disabled={(!copied && !file) || busy} onClick={wipe}>{T('امسح كل البيانات وابدأ من جديد')}</FileButton>
        {report ? <Callout title={T('آخر مرة')}>{report}</Callout> : null}
        <Group label={T('استرجاع نسخة')} heading>
            {srv ? <Caption>{Tf('آخر استرجاع من السيرفر: {v0} — {v1} طالب و{v2} مجموعة.', { v0: srv.when.slice(0, 10), v1: String(srv.students), v2: String(srv.groups) })}</Caption> : null}
            {pre ? <><Caption>{Tf('فيه نسخة داخلية من الجهاز بتاريخ {v0} فيها {v1} طالب و{v2} مجموعة.', { v0: pre.at.slice(0, 10), v1: String(pre.data.students.length), v2: String(pre.data.groups.length) })}</Caption>
                <FileButton variant="secondary" onClick={restoreInner}>{T('رجّع النسخة الداخلية')}</FileButton></> : null}
            <FileButton variant="secondary" onClick={restoreServer}>{T('استرجع من السيرفر')}</FileButton>
            <FileButton variant="secondary" onClick={() => void restoreGoogle()}>{T('استرجع من حساب جوجل')}</FileButton>
            <FileButton variant="ghost" onClick={() => void saveGoogle()}>{T('احفظ على حساب جوجل')}</FileButton>
            <FileButton variant="secondary" onClick={() => restoreFileRef.current?.click()}>{T('اختار ملف النسخة')}</FileButton>
            <input ref={restoreFileRef} type="file" accept=".json,.txt,application/json,text/plain,text/*" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) importRestore(f); e.currentTarget.value = ''; }} />
            {srvMsg ? <Caption>{srvMsg}</Caption> : null}
            <Caption>{T('الصق نسخة كاملة هنا لو حبيت ترجّع اللي اتمسح.')}</Caption>
            <textarea className="em-input" value={restoreTxt} onChange={(e) => setRestoreTxt(e.target.value)} rows={3} dir="ltr" placeholder={T('الصق النسخة هنا')} />
            <FileButton variant="ghost" disabled={!restoreTxt.trim()} onClick={restore}>{T('استرجع')}</FileButton>
            {rmsg ? <Caption>{rmsg}</Caption> : null}
        </Group>
    </Group>;
}

/** عدد أقسام النسخة الكاملة من نصها. */
const jsonKeys = (text: string): Record<string, string> => { try { const o = JSON.parse(text) as { keys?: Record<string, string> }; return o?.keys && typeof o.keys === 'object' ? o.keys : {}; } catch { return {}; } };

/** نسخة احتياطية من الألعاب بعدين مسحها. المسح مش بيشتغل غير لما النسخة تتنسخ فعلًا. */
function GamesWipe({ onWiped }: { onWiped: () => void }) {
    const [json, setJson] = useState('');
    const [copied, setCopied] = useState(0);
    const [msg, setMsg] = useState('');
    const [file, setFile] = useState('');
    const read = (k: string): unknown => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };
    // بنعدّ ألعابه هو بس (المسودات والمنشور على الجهاز). الألعاب الجاهزة من الموقع مش من ضمن العدّ ولا بتتمسح من هنا.
    const count = [DRAFTS_G, PUBS_G].reduce((n: number, k) => n + (Array.isArray(read(k)) ? (read(k) as unknown[]).length : 0), 0);
    const backup = () => {
        const data = { v: 1, kind: 'er4.games', at: new Date().toISOString(), drafts: read(DRAFTS_G), published: read(PUBS_G), hidden: read(HIDDEN_G) };
        const n = [data.drafts, data.published, data.hidden].reduce((a: number, x) => a + (Array.isArray(x) ? (x as unknown[]).length : 0), 0);
        const text = JSON.stringify(data, null, 1);
        setJson(text);
        setMsg('');
        setFile('');
        const fname = `er4-games-${todayStr()}.json`;
        void shareText(fname, text).then((ok) => setFile(ok ? fname : ''));
        void navigator.clipboard.writeText(text)
            .then(() => { setCopied(n); setMsg(Tf('اتنسخت نسخة احتياطية فيها {v0} لعبة — احتفظ بها قبل المسح.', { v0: n })); })
            .catch(() => { setMsg(T('انسخ النص اللي تحت الأول.')); });
    };
    const wipe = () => {
        if (!copied) return;
        if (!window.confirm(Tf('تمسح {v0} لعبة من البرنامج؟ النسخة الاحتياطية اللي نسختها هي اللي ترجعها لو حبيت.', { v0: count }))) return;
        const n = count;
        try {
            localStorage.setItem(DRAFTS_G, '[]');
            localStorage.setItem(PUBS_G, '[]');
            setMsg(Tf('اتمسح {v0} لعبة. الألعاب المنشورة على النت زي ما هي.', { v0: n }));
            setCopied(0);
            setJson('');
            onWiped();
        } catch { setMsg(T('حصلت مشكلة، مفيش حاجة اتمسحت.')); }
    };
    return <Group label={T('مسح الألعاب')} heading>
        <Caption>{T('خد نسخة احتياطية الأول، وبعدها امسح كل الألعاب من البرنامج.')}</Caption>
        <Caption>{T('بيمسح ألعابك المحفوظة على الموبايل وليستة المنشورة على الجهاز. الألعاب الجاهزة اللي من الموقع مش بتتمسح من هنا — امسحها من الزرار اللي على الكارت نفسه.')}</Caption>
        {count === 0 ? <Caption>{T('مفيش ألعاب محفوظة على الموبايل تتمسح — الألعاب الجاهزة بتتشال من الكارت نفسه.')}</Caption> : null}
        <FileButton variant="ghost" onClick={backup}>{T('نسخة احتياطية من الألعاب')}</FileButton>
        {json ? <textarea className="em-report em-code" readOnly value={json} rows={5} dir="ltr" /> : null}
        {json ? <CopyButton text={json} label={T('انسخ النسخة الاحتياطية')} onDone={() => { setCopied(count); setMsg(Tf('اتنسخت نسخة احتياطية فيها {v0} لعبة — احتفظ بها قبل المسح.', { v0: count })); }} /> : null}
        {file ? <Caption>{Tf('جهزت الملف {v0} — اختار من مشاركة أندرويد «حفظ في الملفات» أو Drive.', { v0: file })}</Caption> : null}
        <FileButton variant="ghost" disabled={!copied || !count} onClick={wipe}>{T('امسح كل الألعاب')}</FileButton>
        {msg ? <Caption>{msg}</Caption> : null}
    </Group>;
}

// أول تشغيل في نسخة الضيف: الاسم (واختياري رقم الواتساب) اللي بيظهر في الهيدر وفي رسايل أولياء الأمور.
async function askFirstRunPerms(): Promise<void> {
    // نسخة الضيف: أول تشغيل بيسأل مرة واحدة على إذن الإشعارات، لأن خدمات الصوت بتحتاجه.
    try {
        const { LocalNotifications } = await import('@capacitor/local-notifications');
        await LocalNotifications.requestPermissions();
    } catch { /* web or refused */ }
    try {
        const { ayahOverlay, ayahOpenOverlay } = await import('./native');
        if (!(await ayahOverlay())) await ayahOpenOverlay();
    } catch { /* web or refused */ }
}

function GuestWelcome({ onSave }: { onSave: (name: string, phone: string, subject: string) => void }) {
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [subject, setSubject] = useState('');
    const [gbusy, setGbusy] = useState(false);
    const [gmsg, setGmsg] = useState('');
    // تسجيل بحساب جوجل من أول تشغيل: لو على الحساب نسخة قديمة بنجيبها فوراً بدل ما يدور عليها في الإعدادات.
    // على الويب بنقرا رجوع جوجل من الـhash الأول (التوكن بيرجع هناك)، وبعدين نكمل المزامنة عادي.
    const googleIn = () => {
        setGbusy(true);
        setGmsg('...');
        void (async () => {
            try {
                const { driveConnect, webGoogleReturn, webGooglePending } = await import('./sync-drive');
                const back = webGooglePending();
                if (back) {
                    const ok = await webGoogleReturn();
                    // رجعنا من جوجل بس التوكن مش سليم — منعملش تحويل تاني عشان مايلفّش على الفاضي.
                    if (!ok) { setGmsg(T('الدخول لجوجل ماحصلش — جرب تاني.')); setGbusy(false); return; }
                }
                const r = await driveConnect(() => 'remote', true);
                if (r === 'pulled') { window.location.reload(); return; }
                if (r === 'missing') setGmsg(T('مفيش نسخة على الحساب ده — اكتب اسمك وابدأ.'));
                else if (r === 'auth') setGmsg(T('الدخول لجوجل ماحصلش — جرب تاني.'));
                else setGmsg(T('مفيش نت — جرب تاني.'));
            } catch { setGmsg(T('حصلت مشكلة — جرب تاني.')); }
            setGbusy(false);
        })();
    };
    // رجع من صفحة جوجل؟ نكمل لوحدنا على طول.
    useEffect(() => { void (async () => { const m = await import('./sync-drive'); if (m.webGooglePending()) googleIn(); })(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
    return <FileCard lang={getLang()} dir={getLang() === 'ar' ? 'rtl' : 'ltr'}>
        <Header title="ER4" fact={T('أول تشغيل')} />
        <Group label={T('اسمك في البرنامج')} icon="1f4dd" heading>
            <input className="em-input" value={name} onChange={(e) => setName(e.target.value)} placeholder={T('الاسم اللي يظهر في البرنامج')} />
            <input className="em-input" dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={T('رقم واتساب (اختياري)')} />
            <input className="em-input" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={T('المادة اللي بتدرّسها')} />
            <FileButton variant="primary" disabled={!name.trim()} onClick={() => onSave(name, phone, subject)}>{T('يلا نبدأ')}</FileButton>
            <FileButton variant="ghost" disabled={gbusy} onClick={googleIn}>{T('تسجيل بحساب جوجل')}</FileButton>
            {gmsg ? <Caption>{gmsg}</Caption> : null}
        </Group>
    </FileCard>;
}

// إشعار تحديث كإشعار موبايل عادي (مفيش أي بانر جوه التطبيق). مرة واحدة لكل نسخة.
function UpdateNotify() {
    useEffect(() => {
        if (!isNative) return;
        let live = true;
        const run = async () => {
            const av = await probeUpdate().catch(() => null);
            if (!live || !av) return;
            const seen = (() => { try { return localStorage.getItem('er4.upd.notified') ?? ''; } catch { return ''; } })();
            if (seen === av.version) return;
            try {
                await LocalNotifications.createChannel({ id: 'updates', name: T('تحديثات التطبيق'), importance: 4, visibility: 1 }).catch(() => undefined);
                const perm = await LocalNotifications.checkPermissions();
                if (perm.display !== 'granted') return;
                await LocalNotifications.schedule({ notifications: [{ id: 8990001, title: T('في تحديث جديد'), body: T('دوس عشان تحدّث التطبيق'), channelId: 'updates', smallIcon: 'ic_stat_notify' }] });
                localStorage.setItem('er4.upd.notified', av.version);
            } catch { /* ignore */ }
        };
        void run();
        return () => { live = false; };
    }, []);
    return null;
}

// كارت «في تحديث جديد» جوه التطبيق: زرار بينزّل ويشغّل التحديث (أو يفتح رابط النسخة الجديدة لو محتاجة APK).
function UpdateCard({ onGo }: { onGo: () => Promise<string> }) {
    const [av, setAv] = useState<Awaited<ReturnType<typeof probeUpdate>>>(null);
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState('');
    const [hide, setHide] = useState(false);
    const [pct, setPct] = useState(-1);
    const [link, setLink] = useState('');
    const [perm, setPerm] = useState(false);
    useEffect(() => { void probeUpdate().then(setAv).catch(() => setAv(null)); }, []);
    const goApk = async () => {
        if (!av || !av.apkUrl) return;
        setBusy(true);
        setPct(0);
        setMsg('');
        onInstallResult((ok, message, reason) => {
            setBusy(false);
            if (ok) { setMsg(T('اتثبت. اقفل البرنامج وافتحه عشان تشتغل النسخة الجديدة.')); setHide(true); return; }
            // شاشة التثبيت مفتحتش أو أندرويد رفض: التطبيق يقول السبب والخطوات بدل جملة مبهمة.
            const f = installFailText(reason, message);
            setMsg(f.msg);
            setPerm(f.perm);
        });
        const r = await installApkBest(av.apkUrl, av.version, av.sha256, av.installed ?? '', setPct);
        setMsg(r.msg);
        setLink(r.url ?? '');
        setPerm(!!r.perm);
        // لو التثبيت بدأ، بنسيب الزرار مشغول لحد ما نتيجة شاشة التثبيت ترجع.
        if (!r.ok) setBusy(false);
    };
    // صفحات خلصت من كارت الآية بتتحسب في الورد أول ما التطبيق يفتح.
    useEffect(() => { void mergeAyahPages().catch(() => undefined); }, []);
    if (!av || hide) return null;
    return <div className="em-updcard" role="status">
        <div className="em-updcard-t">{T('في تحديث جديد')}</div>
        {av.installed ? <div className="em-updcard-v">{T('المثبت')} <bdi dir="ltr">{av.installed}</bdi></div> : null}
        <div className="em-updcard-b">
            {av.needsApk
                ? (av.apkUrl ? <FileButton variant="primary" disabled={busy} onClick={() => void goApk()}>{busy ? (pct > 0 ? <>{T('بيحدّث…')} <bdi dir="ltr">{pct}%</bdi></> : T('بيحدّث…')) : T('تحديث دلوقتي')}</FileButton> : null)
                : <FileButton variant="primary" disabled={busy} onClick={() => { setBusy(true); void onGo().then((m) => { setMsg(m); setBusy(false); }); }}>{busy ? T('بيحدّث…') : T('تحديث دلوقتي')}</FileButton>}
            <button type="button" className="em-ghost" onClick={() => setHide(true)}>{T('بعدين')}</button>
        </div>
        {msg ? <Caption>{msg}</Caption> : null}
        {perm ? <button type="button" className="em-ghost" onClick={() => void openInstallSettings()}>{T('افتح إذن التثبيت')}</button> : null}
        {link ? <a className="em-ghost" href={link}>{T('افتح اللينك')}</a> : null}
    </div>;
}

const WORKER_URL = 'https://er4-push.er4-mgr.workers.dev'; // filled at deploy, e.g. https://er4-push.<sub>.workers.dev

const ACCENTS = [
    { id: 'navy', name: T('كحلي'), color: '#1d4e74' },
    { id: 'gold', name: T('ذهبي'), color: '#8a6d1c' },
    { id: 'green', name: T('أخضر'), color: '#0f7a4d' },
    { id: 'purple', name: T('بنفسجي'), color: '#6d3bbf' },
    { id: 'maroon', name: T('عنابي'), color: '#a83232' },
    { id: 'teal', name: T('تيل'), color: '#37838d' },
    { id: 'rose', name: T('وردي'), color: '#c2417a' },
];
const TEXT_SIZES = [{ id: 's', z: 0.92, name: 'صغير' }, { id: 'm', z: 1, name: 'عادي' }, { id: 'l', z: 1.12, name: 'كبير' }, { id: 'xl', z: 1.25, name: 'كبير جدًا' }];
const TEXT_FONTS = [{ id: 'std', name: 'عادي' }, { id: 'round', name: 'مدوّر' }, { id: 'classic', name: 'كلاسيكي' }, { id: 'clear', name: 'واضح' }];


/** ملفات المجموعة: بتتخزن على الموبايل، وبتتبعت بالمشاركة (واتساب وغيره). */
function GroupFiles({ groupId }: { groupId: string }) {
    const [files, setFiles] = useState(() => listFiles(groupId));
    const [busy, setBusy] = useState('');
    const send = async (id: string) => {
        const f = files.find((x) => x.id === id);
        if (!f) return;
        setBusy(id);
        const b = await getFile(id);
        if (b) await shareFile(f.name, f.mime, stripDataUrl(await blobToBase64(b)));
        setBusy('');
    };
    return <div className="gf">
        {files.map((f) => <div key={f.id} className="gf-row">
            <span className="gf-n">{f.name}</span>
            <button type="button" className="em-ghost" disabled={busy === f.id} onClick={() => void send(f.id)}>{T('ابعتها')}</button>
            <button type="button" className="gf-x" aria-label={T('امسح')} onClick={() => { void deleteFile(f.id); setFiles(listFiles(groupId)); }}>✕</button>
        </div>)}
    </div>;
}

/** بحث سريع في الطلبة (اسم أو رقم) والمجموعات. */
function SearchPage({ data, onPickStudent, onPickGroup }: { data: Data; onPickStudent: (id: string) => void; onPickGroup: (id: string) => void }) {
    const [q, setQ] = useState('');
    const term = q.trim();
    const students = term ? data.students.filter((s) => s.name.includes(term) || (s.phone ?? '').includes(term) || (s.parentPhone ?? '').includes(term)) : [];
    const groups = term ? data.groups.filter((g) => g.name.includes(term) || (g.day ?? '').includes(term)) : [];
    return <Group label={T('بحث')} heading>
        <input className="em-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={T('اسم أو رقم')} autoFocus />
        {students.map((s) => <button key={s.id} type="button" className="em-ghost" onClick={() => onPickStudent(s.id)}>{s.name}{s.phone ? ` · ${s.phone}` : ''}</button>)}
        {groups.map((g) => <button key={g.id} type="button" className="em-ghost" onClick={() => onPickGroup(g.id)}>{g.name}</button>)}
    </Group>;
}

/** تذكير أذكار الصباح والمساء كإشعار موبايل (مفيش أي حاجة جوه التطبيق). */
async function syncAdhkar(on: boolean, am: string, pm: string): Promise<void> {
    if (!isNative) return;
    const ids = Array.from({ length: 16 }, (_, i) => ({ id: 8950000 + i }));
    await LocalNotifications.cancel({ notifications: ids }).catch(() => undefined);
    if (!on) return;
    const perm = await LocalNotifications.requestPermissions().catch(() => null);
    if (!perm || perm.display !== 'granted') return;
    try { await LocalNotifications.createChannel({ id: 'adhkar', name: T('تذكير الأذكار'), importance: 5, visibility: 1, vibration: true }); } catch { /* older Android */ }
    const list: { id: number; title: string; body: string; channelId: string; schedule: { at: Date; allowWhileIdle: boolean }; smallIcon: string }[] = [];
    for (let i = 0; i < 7; i++) {
        for (const [key, t] of [['am', am], ['pm', pm]] as const) {
            const [h, m] = t.split(':').map(Number);
            if (!Number.isFinite(h) || !Number.isFinite(m)) continue;
            const d = new Date();
            d.setDate(d.getDate() + i);
            d.setHours(h, m, 0, 0);
            if (d.getTime() <= Date.now() + 60000) continue;
            if (list.length >= 16) break;
            list.push({ id: 8950000 + list.length, title: key === 'am' ? T('أذكار الصباح') : T('أذكار المساء'), body: T('أذكار الصباح والمساء'), channelId: 'adhkar', schedule: { at: d, allowWhileIdle: true }, smallIcon: 'ic_stat_notify' });
        }
    }
    if (list.length) await LocalNotifications.schedule({ notifications: list }).catch(() => undefined);
}

function AdhkarReminder() {
    const [on, setOn] = useLocalState<boolean>('er4.adhkar.on', false);
    const [am, setAm] = useLocalState<string>('er4.adhkar.am', '06:30');
    const [pm, setPm] = useLocalState<string>('er4.adhkar.pm', '17:30');
    useEffect(() => { void syncAdhkar(on, am, pm); }, [on, am, pm]);
    return <Group label={T('تذكير الأذكار')} icon="1f514" heading>
        <SetRow label={T('الإشعار')} on={on} onTap={() => setOn(!on)} />
        <Field label={T('الصبح')}><input type="time" className="em-input" value={am} onChange={(e) => setAm(e.target.value)} /></Field>
        <Field label={T('المساء')}><input type="time" className="em-input" value={pm} onChange={(e) => setPm(e.target.value)} /></Field>
    </Group>;
}

const backupPayload = (data: Data): string => JSON.stringify({ v: 1, ...data, reports: loadReports(), at: new Date().toISOString() });

/** نسخة تلقائية في الفولدر اللي المستخدم اختاره (بيشتغل مع فولدر Drive). */
function AutoBackup({ data }: { data: Data }) {
    const [on] = useLocalState<boolean>('er4.backup.auto', false);
    useEffect(() => {
        if (!on || !isNative || GUEST) return;
        const t = window.setTimeout(() => { void writeBackup(backupPayload(data)); }, 9000);
        return () => window.clearTimeout(t);
    }, [on, data]);
    return null;
}

function BackupAuto({ data }: { data: Data }) {
    const [on, setOn] = useLocalState<boolean>('er4.backup.auto', false);
    const [st, setSt] = useState<{ ok: boolean; name: string; last: number }>({ ok: false, name: '', last: 0 });
    const [msg, setMsg] = useState('');
    useEffect(() => { void backupStatus().then(setSt); }, []);
    if (GUEST) return null;
    return <Group label={T('نسخة تلقائية')} icon="1f4be" heading fold>
        <FileButton variant="secondary" onClick={() => void (async () => { const r = await pickBackupFolder(); setSt(await backupStatus()); setMsg(r.ok ? '' : T('مفيش فولدر')); })()}>{st.ok ? st.name : T('اختار فولدر')}</FileButton>
        <div className="ib-row">
            <span className="ib-lbl">{T('النسخ التلقائي')}</span>
            <div className="ib-seg" role="group">
                <button type="button" className={on ? 'is-on' : ''} onClick={() => setOn(true)}>{T('شغال')}</button>
                <button type="button" className={!on ? 'is-on' : ''} onClick={() => setOn(false)}>{T('مش شغال')}</button>
            </div>
        </div>
        <FileButton variant="ghost" onClick={() => void (async () => { const ok = await writeBackup(backupPayload(data)); setMsg(ok ? T('اتحفظت') : T('ماحفظتش')); setSt(await backupStatus()); })()}>{T('انسخ دلوقتي')}</FileButton>
        {msg ? <Caption>{msg}</Caption> : null}
    </Group>;
}


/** استيراد نسخة Glück: ملف أو نص، ومراجعة قبل الإضافة. البيانات بتفضل على الجهاز ده. */
function GluckImportCard({ data, update }: { data: Data; update: (fn: (d: Data) => Data) => void }) {
    const [text, setText] = useState('');
    const [preview, setPreview] = useState<{ students: number; groups: number; oldStudents: number; oldGroups: number; skipped: { lessons: number; payments: number }; next: Data } | null>(null);
    const [msg, setMsg] = useState('');
    const fileRef = useRef<HTMLInputElement | null>(null);
    const review = (raw: string) => {
        setMsg('');
        const root = extractJson(raw);
        if (!root) { setPreview(null); setMsg(T('الملف مش مقروء')); return; }
        const m = mapGluck(root);
        const groups: GroupT[] = [];
        const byName = new Map<string, string>(data.groups.map((g) => [g.name.trim(), g.id]));
        let oldGroups = 0;
        let oldStudents = 0;
        for (const g of m.groups) {
            const name = g.name.trim();
            if (!name) continue;
            if (byName.has(name)) { oldGroups += 1; continue; }
            const slots = (g.slots ?? []).filter((x) => x.time);
            const sum = slots.length ? slotSummary(slots) : { day: g.day ?? '', time: g.time ?? '' };
            const lessonFee = g.lessonFee ?? g.fee ?? 0;
            const id = uid();
            byName.set(name, id);
            groups.push({ id, name, day: sum.day, time: sum.time, fee: g.monthlyFee ?? 0, online: g.online, slots: slots.length ? slots : undefined, lessonFee, feeScope: 'each', priceHistory: lessonFee > 0 ? [{ from: todayStr(), price: lessonFee, scope: 'each' }] : undefined });
        }
        const haveStudent = new Set(data.students.map((s) => s.name.trim().toLowerCase()));
        const students: Student[] = [];
        for (const st of m.students) {
            const name = st.name.trim();
            if (!name) continue;
            if (haveStudent.has(name.toLowerCase())) { oldStudents += 1; continue; }
            haveStudent.add(name.toLowerCase());
            students.push({ id: uid(), name, phone: st.phone ?? '', parentPhone: st.parentPhone, groupId: (st.group ? byName.get(st.group.trim()) : undefined) ?? '', female: st.female, payMode: st.payMode });
        }
        const next: Data = { ...data, students: [...data.students, ...students], groups: [...data.groups, ...groups] };
        setPreview({ students: students.length, groups: groups.length, oldStudents, oldGroups, skipped: m.skipped, next });
        if (!students.length && !groups.length) setMsg(T('مفيش بيانات مفهومة'));
    };
    return <Group label={T('استورد من Glück')} icon="1f4e5" heading>
        <input ref={fileRef} type="file" hidden accept=".json,.txt,application/json,text/plain" onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void f.text().then((t) => { setText(t); review(t); });
            e.target.value = '';
        }} />
        <FileButton variant="secondary" onClick={() => fileRef.current?.click()}>{T('اختار ملف النسخة')}</FileButton>
        <textarea className="em-report em-code" dir="ltr" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="JSON" />
        <FileButton variant="ghost" disabled={!text.trim()} onClick={() => review(text)}>{T('راجع')}</FileButton>
        {preview ? <Caption>{Tf('جديد: {v0} طالب · {v1} مجموعة', { v0: String(preview.students), v1: String(preview.groups) })}</Caption> : null}
        {preview && (preview.oldStudents || preview.oldGroups) ? <Caption>{Tf('موجود قبل كده: {v0} طالب · {v1} مجموعة', { v0: String(preview.oldStudents), v1: String(preview.oldGroups) })}</Caption> : null}
        {preview && (preview.skipped.lessons || preview.skipped.payments) ? <Caption>{T('الحصص والدفعات مش بتتضاف')}</Caption> : null}
        {preview && (preview.students || preview.groups) ? <FileButton variant="primary" onClick={() => { const n = preview.next; update(() => n); setPreview(null); setText(''); setMsg(T('اتضافت')); }}>{T('ضيف البيانات')}</FileButton> : null}
        {msg ? <Caption>{msg}</Caption> : null}
    </Group>;
}

/** بيمسح كل حصص المدرسة مرة واحدة (الحصص الخصوصية والطلبة مبيتأثروش). */
function SchoolClearCard() {
    const [msg, setMsg] = useState('');
    return <Group label={T('جدول المدرسة')} icon="1f393" heading>
        <FileButton variant="ghost" onClick={() => {
            if (!window.confirm(T('تمسح جدول المدرسة كله؟'))) return;
            try { localStorage.setItem('er4.school.v2', '[]'); localStorage.setItem('er4.school.v1', '[]'); setMsg(T('اتمسح')); } catch { setMsg(T('حصلت مشكلة')); }
        }}>{T('امسح جدول المدرسة كله')}</FileButton>
        {msg ? <Caption>{msg}</Caption> : null}
    </Group>;
}

function PortalRoute({ students, groups }: { students: Data['students']; groups: Data['groups'] }) {
    const { gid } = useParams();
    return <PortalPage students={students} groups={groups} focus={gid ?? ''} />;
}

export function App() {
    const loc = useLocation();
    const navigate = useNavigate();
    const [profile, setProfile] = useState(() => {
        const p = brandProfile();
        // جهاز قديم عليه بيانات ومحفظش الاسم: بيفضل زي ما هو. أي تركيب جديد بيبدأ من غير اسم ويسأل صاحبه.
        return p;
    });
    const [fabOpen, setFabOpen] = useState(false);
    const [tempPick, setTempPick] = useState(false);
    // ميتينج الآن: غرفة على طول، ومفتاحها بيتحفظ على الجهاز فبتفتح للمضيف من غير أي سؤال.
    const quickMeeting = async () => {
        try {
            const r = await fetch(`${WORKER_URL}/call/new`, { method: 'POST' });
            const j = (await r.json()) as { room?: string; hostKey?: string } | null;
            if (!j || !j.room) return;
            if (j.hostKey) { try { localStorage.setItem(`er4.hostkey.${j.room}`, String(j.hostKey)); } catch { /* ignore */ } }
            navigate(`/call/${j.room}`);
        } catch { /* مفيش نت */ }
    };
    // لينك داخلي جاي من اختصار الضغط الطويل على أيقونة البرنامج (شاشة الهدوء).
    useEffect(() => {
        // الاختصارات: شاشة + قسم جوه العبادة + باب جوه حصن المسلم.
        const open = (r: string, sec?: string, ch?: string) => {
            if (!r) return;
            try { if (sec) localStorage.setItem('er4.ibada.sec', JSON.stringify(sec)); if (ch) localStorage.setItem('er4.pendingChapter', ch); } catch { /* ignore */ }
            navigate('/' + r);
            if (sec) window.setTimeout(() => window.dispatchEvent(new CustomEvent('er4-tour-sec', { detail: sec })), 280);
            if (ch) window.setTimeout(() => window.dispatchEvent(new CustomEvent('er4-hisn-open', { detail: ch })), 460);
        };
        const take = () => { try {
            const r = localStorage.getItem('er4.pendingRoute') ?? '';
            const sec = localStorage.getItem('er4.pendingSec') ?? '';
            const ch = localStorage.getItem('er4.pendingChapter') ?? '';
            // بنستنى أول رسمة تخلص، وإلا الراوتر بيرجّع للرئيسية.
            if (r) { localStorage.removeItem('er4.pendingRoute'); localStorage.removeItem('er4.pendingSec'); window.setTimeout(() => open(r, sec || undefined, ch || undefined), 350); }
        } catch { /* ignore */ } };
        take();
        const h = (e: Event) => { const d = (e as CustomEvent).detail; if (typeof d === 'string') open(d); };
        window.addEventListener('er4-open', h);
        return () => window.removeEventListener('er4-open', h);
    }, [navigate]);
    useEffect(() => { document.querySelector('.em-nav a.active, .em-nav a[aria-current="page"]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, [loc.pathname]);
    // أول تشغيل على الموبايل: نسأل مرة واحدة على الإشعارات والظهور فوق التطبيقات (من غير كلام زيادة).
    useEffect(() => {
        if (!isNative || GUEST) return;
        try { if (localStorage.getItem('er4.perms.v1') === '1') return; localStorage.setItem('er4.perms.v1', '1'); } catch { return; }
        void askFirstRunPerms();
    }, []);
    // التنقل بين التابات بالسحب الأفقي، بنفس ترتيب الشريط السفلي (يمين = اللي بعده، شمال = اللي قبله).
    const pathRef = useRef(loc.pathname);
    pathRef.current = loc.pathname;
    const swipe = useRef<{ x: number; y: number; t: number } | null>(null);
    useEffect(() => {
        const tabs = ['/', '/students', '/portal', ...(GUEST ? [] : ['/games']), '/course', '/ibada', '/settings'];
        const inScroller = (el: HTMLElement | null) => {
            for (let n = el; n; n = n.parentElement) {
                const cs = getComputedStyle(n);
                if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && n.scrollWidth > n.clientWidth + 4) return true;
            }
            return false;
        };
        const onStart = (e: TouchEvent) => {
            swipe.current = null;
            if (e.touches.length !== 1) return;
            const el = e.target as HTMLElement | null;
            if (document.querySelector('.em-fab-sheet, .em-sheet-overlay, .em-sheet, .em-drawer, [role="dialog"], [aria-modal="true"]')) return;
            if (el && el.closest('input, textarea, select, [contenteditable="true"], .em-nav, [data-noswipe]')) return;
            if (inScroller(el)) return;
            const t = e.touches[0];
            swipe.current = { x: t.clientX, y: t.clientY, t: Date.now() };
        };
        const onEnd = (e: TouchEvent) => {
            const s = swipe.current;
            swipe.current = null;
            if (!s || !e.changedTouches.length) return;
            const t = e.changedTouches[0];
            const dx = t.clientX - s.x;
            const dy = t.clientY - s.y;
            if (Date.now() - s.t > 800) return;
            if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.7) return;
            const i = tabs.indexOf(pathRef.current);
            if (i < 0) return;
            const j = dx > 0 ? i + 1 : i - 1;
            if (j < 0 || j >= tabs.length) return;
            navigate(tabs[j]);
        };
        const onCancel = () => { swipe.current = null; };
        window.addEventListener('touchstart', onStart, { passive: true });
        window.addEventListener('touchend', onEnd, { passive: true });
        window.addEventListener('touchcancel', onCancel, { passive: true });
        return () => {
            window.removeEventListener('touchstart', onStart);
            window.removeEventListener('touchend', onEnd);
            window.removeEventListener('touchcancel', onCancel);
        };
    }, [navigate]);
    const [ota, setOta] = useState<OtaStatus | null>(null);
    const [otaBusy, setOtaBusy] = useState(false);
    const [apkLink, setApkLink] = useState('');
    const [permNeed, setPermNeed] = useState(false);
    const [otaInfo, setOtaInfo] = useState<OtaInfo>({ line: '', stagedId: null });
    const [otaErr, setOtaErr] = useState('');
    const [updLog, setUpdLog] = useState<string[]>([]);
    const [updDet, setUpdDet] = useState(false);
    const [updAvail, setUpdAvail] = useState(false);
    const [availErr, setAvailErr] = useState('');
    const refreshAvail = async () => {
        try { const a = await probeUpdate(); setUpdAvail(!!a); setAvailErr(''); }
        catch (e) { setUpdAvail(false); setAvailErr(String((e as Error)?.message ?? e).slice(0, 80)); }
    };
    const refreshOtaInfo = async () => { setOtaInfo(await describeOta()); setOtaErr(otaError()); setUpdLog(updLines()); };
    useEffect(() => { void refreshOtaInfo(); }, []);
    useEffect(() => { void refreshAvail(); }, []);
    const resetOta = async () => { setOtaBusy(true); setOta(await resetToBuiltIn()); await refreshOtaInfo(); void refreshAvail(); setOtaBusy(false); };
    // زرار «تحديث» الواحد: بيشوف فيه جديد، ولو محتاج APK بينزّله ويثبّته بنفسه، ولو تحديث ويب بيعمل زي الأول.
    const runUpdate = async () => {
        setOtaBusy(true);
        setOta(null);
        updStart();
        let okEnd = false;
        const av = await probeUpdate().catch(() => null);
        if (av?.needsApk && av.apkUrl) {
            // نفس مسار الكارت: تنزيل جوه البرنامج + فحص البصمة + شاشة تثبيت أندرويد.
            onInstallResult((ok, message, reason) => {
                if (ok) { setOta({ state: 'staged', msg: T('اتثبت. اقفل البرنامج وافتحه عشان تشتغل النسخة الجديدة.') }); return; }
                const f = installFailText(reason, message);
                setOta({ state: 'error', msg: f.msg });
                setPermNeed(f.perm);
            });
            const r = await installApkBest(av.apkUrl, av.version, av.sha256, av.installed ?? '', (p) => setOta({ state: 'current', msg: `${T('بيحدّث…')} ${p}%` }));
            setOta({ state: r.ok ? 'staged' : 'error', msg: r.msg });
            setApkLink(r.url ?? '');
            setPermNeed(!!r.perm);
            void latestVersion().then(setLatest).catch(() => undefined);
            updEnd(r.ok);
            await refreshOtaInfo();
            void refreshAvail();
            setOtaBusy(false);
            return;
        }
        const st = await checkForUpdate();
        setOta(st);
        okEnd = st.state !== 'error';
        await refreshOtaInfo();
        void latestVersion().then(setLatest).catch(() => undefined);
        // التنزيل الأونلاين فشل (نت، أو البلجن رجّع النسخة القديمة): بنجرب مسار الـAPK على طول
        // — تنزيل جوه البرنامج + شاشة تثبيت أندرويد — بدل ما نقف على رسالة من غير مخرج.
        if (st.state === 'error') {
            const f = await feedApk().catch(() => null);
            if (f?.url) {
                setApkLink(f.url);
                onInstallResult((ok, message, reason) => {
                    if (ok) { setOta({ state: 'staged', msg: T('اتثبت. اقفل البرنامج وافتحه عشان تشتغل النسخة الجديدة.') }); return; }
                    const fl = installFailText(reason, message);
                    setOta({ state: 'error', msg: fl.msg });
                    setPermNeed(fl.perm);
                });
                const inst = await installedVersion().catch(() => '');
                const r = await installApkBest(f.url, f.version, f.sha256, inst, (p) => setOta({ state: 'current', msg: `${T('بيحدّث…')} ${p}%` }));
                setOta({ state: r.ok ? 'staged' : 'error', msg: r.msg });
                setApkLink(r.url ?? f.url);
                setPermNeed(!!r.perm);
                okEnd = r.ok;
            }
        }
        updEnd(okEnd);
        await refreshOtaInfo();
        void refreshAvail();
        setOtaBusy(false);
    };
    const goUpdate = async (): Promise<string> => { const st = await checkForUpdate(); if (st.state === 'staged') { await refreshOtaInfo(); const info = await describeOta(); if (info.stagedId) { const r = await applyStaged(info.stagedId); return r.msg; } } return st.msg; };
    const applyOta = async () => { if (!otaInfo.stagedId) return; setOtaBusy(true); setOta(await applyStaged(otaInfo.stagedId)); void refreshAvail(); setOtaBusy(false); };
    useEffect(() => {
        void markReady();
        // فحص يدوي بس (زرار «افحص التحديث») لحد ما نتأكد من التجربة على الموبايل — مفيش تنزيل تلقائي.
        void lastCheck;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { setFabOpen(false); }, [loc.pathname]);
    const [data, setData, saved] = useLocalState<Data>('er4-manager.v1', REAL);
    useEffect(() => {
        // نسخة احتياطية مرة واحدة قبل إخفاء مجموعات الطالب الواحد (الإخفاء للعرض بس، ومفيش بيانات بتتمسح).
        if (!saved.ready) return;
        try { if (localStorage.getItem('er4.backup.preprivate.v1') === null) localStorage.setItem('er4.backup.preprivate.v1', JSON.stringify({ at: new Date().toISOString(), data })); } catch { /* non-fatal */ }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [saved.ready]);
    // تنبيه الباقة: لما يفضل حصتين أو أقل (أو تخلص) بيجيلك إشعار مرة لكل رقم.
    useEffect(() => {
        if (!isNative || !saved.ready) return;
        const seenRaw = (() => { try { return JSON.parse(localStorage.getItem('er4.pkg.alerts.v1') ?? '{}') as Record<string, number>; } catch { return {}; } })();
        const due = data.students.map((st) => ({ st, left: pkgLeft(data, st) })).filter((x) => x.left !== null && x.left <= 2 && seenRaw[x.st.id + '|' + (x.st.pkg?.from ?? '')] !== x.left);
        if (due.length === 0) return;
        void (async () => {
            try {
                const perm = await LocalNotifications.checkPermissions();
                if (perm.display !== 'granted') return;
                await LocalNotifications.schedule({ notifications: due.slice(0, 8).map((x, i) => ({ id: 8991000 + i, title: `💳 ${dnS(x.st)}`, body: (x.left as number) <= 0 ? T('الباقة خلصت') : Tf('باقي {v0} حصة في الباقة', { v0: x.left as number }), schedule: { at: new Date(Date.now() + 3000 + i * 1000), allowWhileIdle: true }, smallIcon: 'ic_stat_notify' })) });
                due.forEach((x) => { seenRaw[x.st.id + '|' + (x.st.pkg?.from ?? '')] = x.left as number; });
                localStorage.setItem('er4.pkg.alerts.v1', JSON.stringify(seenRaw));
            } catch { /* ignore */ }
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [saved.ready, data.students, data.groups]);
    // تنبيه المستحق: إشعار مرة واحدة في الشهر لكل طالب عليه فلوس حصص.
    useEffect(() => {
        if (!isNative || !saved.ready) return;
        const seenRaw = (() => { try { return JSON.parse(localStorage.getItem('er4.due.alerts.v1') ?? '{}') as Record<string, string>; } catch { return {}; } })();
        const m = monthStr();
        const list = data.students.map((st) => ({ st, d: dueNow(data, st) })).filter((x) => x.d !== null && seenRaw[x.st.id] !== m + '|' + x.d!.amount);
        if (list.length === 0) return;
        void (async () => {
            try {
                const perm = await LocalNotifications.checkPermissions();
                if (perm.display !== 'granted') return;
                await LocalNotifications.schedule({ notifications: list.slice(0, 8).map((x, i) => ({ id: 8992000 + i, title: `💸 ${dnS(x.st)}`, body: Tf('مستحق {v0}', { v0: pounds(x.d!.amount) }), schedule: { at: new Date(Date.now() + 3000 + i * 1000) }, smallIcon: 'ic_stat_notify' })) });
                list.forEach((x) => { seenRaw[x.st.id] = m + '|' + x.d!.amount; });
                localStorage.setItem('er4.due.alerts.v1', JSON.stringify(seenRaw));
            } catch { /* ignore */ }
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [saved.ready, data.students, data.groups, data.payments]);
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
    const [apkVer, setApkVer] = useState('');
    const [latest, setLatest] = useState('');
    useEffect(() => { void apkVersion().then(setApkVer).catch(() => setApkVer('')); }, []);
    useEffect(() => { void latestVersion().then(setLatest).catch(() => undefined); }, []);
    const [theme, setTheme] = useLocalState<string>('er4.theme', 'dark');
    const [lang, setLangState] = useLocalState<Lang>('er4.lang', 'ar');
    setLang(lang);
    const [accent, setAccent] = useLocalState<string>('er4.accent', 'teal');
    const [textSize, setTextSize] = useLocalState<string>('er4.textsize', 'm');
    const [textFont, setTextFont] = useLocalState<string>('er4.font', 'std');
    useBackClose(tempPick, () => setTempPick(false));
    const [reminders, setReminders] = useLocalState<ReminderMap>('er4.reminders.map', {});
    const [sessionState, setSessionState] = useLocalState<SessionStateMap>('er4.sessionstate.v1', {});
    HELD_STATE = sessionState;
    HELD_CTX = { groups: data.groups, students: data.students };
    const [pricePlan, setPricePlan, planSaved] = useLocalState<PricePlanState>('er4.priceplan.v1', null);
    const [migr, setMigr, migrSaved] = useLocalState<Migr114>('er4.migr.v114', null);
    const [planTick, setPlanTick] = useState(0);
    useEffect(() => {
        // مرة واحدة بس: أسعار الحصة اللي قالها عماد تتضاف للمجموعات اللي ملهاش سعر، من النهارده، من غير ما تلمس أي مبلغ قديم.
        if (!saved.ready || !planSaved.ready || pricePlan || PRICE_PLAN_LIVE === PRICE_PLAN_BUNDLED) return;
        const todo = PRICE_PLAN_LIVE.map((pl) => ({ pl, g: data.groups.find((g) => g.name === pl.name) })).filter((x): x is { pl: typeof PRICE_PLAN_LIVE[number]; g: GroupT } => Boolean(x.g) && !((x.g as GroupT).lessonFee ?? 0) && !(x.g as GroupT).priceHistory?.length);
        const from = todayStr();
        if (todo.length) setData((d) => ({ ...d, groups: d.groups.map((g) => { const t = todo.find((x) => x.g.id === g.id); return t && !(g.lessonFee ?? 0) ? withPrice(g, t.pl.price, t.pl.scope, from) : g; }) }));
        setPricePlan({ at: new Date().toISOString(), applied: todo.map(({ pl, g }) => ({ id: g.id, from, name: g.name, price: pl.price, scope: pl.scope })) });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [saved.ready, planSaved.ready, pricePlan, planTick]);
    useEffect(() => {
        // تعديل 25 نوفمبر ليلًا: أسعار الحصص اتظبطت على المجموعات اللي اتفق عليها (الحصة الواحدة بتتحسب مرة).
        // بيمشي مرة واحدة، وبيعدّل بس السعر اللي اتحط أوتوماتيك من نفس الخطة. أي سعر حطّه عماد بنفسه ما بيتلمسش.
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
        const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
        const apply = () => { document.documentElement.dataset.theme = theme === 'auto' ? (mq?.matches ? 'dark' : 'light') : theme; };
        apply();
        mq?.addEventListener?.('change', apply);
        document.documentElement.dataset.accent = accent;
        document.documentElement.dataset.font = textFont;
        const z = String(TEXT_SIZES.find((x) => x.id === textSize)?.z ?? 1);
        (document.documentElement.style as unknown as { zoom: string }).zoom = z;
        document.documentElement.style.setProperty('--z', z);
        return () => mq?.removeEventListener?.('change', apply);
    }, [theme, accent, textSize, textFont]);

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
        const base = applyDayOverrides(applyGroupSlots(schedule, data.groups), data);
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
    // ودجت الشاشة الرئيسية: لقطة بتتكتب عند أي تغيير، كل دقيقة وإحنا فاتحين، وأول ما التطبيق يتقفل.
    useEffect(() => {
        if (!isNative || GUEST) return;
        const push = () => {
            const sess = upcomingSessions(effectiveSchedule, data.groups, data.students, [], 3, true).map((x) => x.s);
            void pushWidget(sess);
        };
        push();
        const t = window.setInterval(push, 60000);
        const vis = () => push();
        document.addEventListener('visibilitychange', vis);
        return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', vis); };
    }, [effectiveSchedule, data.groups, data.students]);
    // إشعارات قفل الحصة والتحصيل: بتتسجل على الموبايل وتتجدد مع أي تغيير في الجدول أو الحالة أو التفعيل.
    useEffect(() => {
        if (!isNative || !effectiveSchedule) return;
        void (async () => {
            if (checksOn) await syncSessionChecks(effectiveSchedule, sessionState);
            else await cancelSessionChecks(effectiveSchedule);
            await syncPaymentChases(effectiveSchedule, sessionState);
        })();
    }, [effectiveSchedule, sessionState, checksOn]);
    // لينك زوم أوتوماتيك: أي حصة أونلاين في الأسبوع الجاي بتاخد اجتماع زوم بالميعاد والمدة، واللينك بيتحفظ على الحصة.
    // بيمشي واحدة واحدة وبعدد محدود في المرة، وبيقف لو الطلب رجع فاشل (مفيش نت أو مش مسجل دخول).
    useEffect(() => {
        if (!effectiveSchedule || GUEST) return;
        const today = cairoNow().date;
        const end = new Date(`${today}T12:00:00`);
        end.setDate(end.getDate() + 7);
        const hd = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
        const need = effectiveSchedule.sessions.filter((s) => {
            // لو المجموعة ليها لينك زوم ثابت كتبه عماد بنفسه، منعملش لينك جديد ونسبتهوش.
            const gg = data.groups.find((x) => x.name === s.name);
            if ((gg?.onlineLink ?? '').trim()) return false;
            return s.online && s.d >= today && s.d <= hd && sessionState[sessionKey(s)]?.st !== 'cancelled' && !sessionState[sessionKey(s)]?.zoom && !ZOOM_BUSY.has(sessionKey(s));
        }).slice(0, 6);
        if (need.length === 0) return;
        let stop = false;
        void (async () => {
            for (const s of need) {
                if (stop) return;
                const k = sessionKey(s);
                ZOOM_BUSY.add(k);
                const u = await zoomMake(zoomTopic(s), s.d, s.start, s.end - s.start);
                ZOOM_BUSY.delete(k);
                if (!u) return;
                setSessionState((p) => ({ ...p, [k]: { ...p[k], zoom: u } }));
            }
        })();
        return () => { stop = true; };
    }, [effectiveSchedule, sessionState, setSessionState]);
    // منبّه سورة الكهف كل جمعة ٩ الصبح — بيتسجل مرة واحدة على الموبايل.
    useEffect(() => { if (!isNative || GUEST) return; void syncKahf(); }, []);
    const update = (fn: (d: Data) => Data) => { if (saved.ready) setData(fn); };
    const routeProps = { data, update, ready: saved.ready };
    // أرقام ولي الأمر اللي بتيجي من السيرفر (خطة /plan): كل رقم بيتطبق مرة واحدة على الطالب اللي ليه نفس الـid.
    // الأرقام نفسها مش موجودة في النسخة خالص — بتوصل من عند عماد وقت التشغيل.
    useEffect(() => {
        if (!saved.ready) return;
        const t = (() => { try { return localStorage.getItem('er4.token') ?? ''; } catch { return ''; } })();
        if (!t) return;
        let live = true;
        void fetch(`${WORKER_URL}/plan`, { headers: { Authorization: `Bearer ${t}` } })
            .then((r) => (r.ok ? r.json() : null))
            .then((pl) => {
                if (!live || !pl) return;
                // إعادة بناء من السيرفر: بتتطبق مرة واحدة بس، وفقط لو البيانات على الجهاز فاضية (٠ طالب).
                const rst = (pl as { restore?: { v?: number; at?: string; data?: Data } }).restore;
                if (rst && rst.data && Array.isArray(rst.data.students) && Array.isArray(rst.data.groups) && rst.data.students.length > 0) {
                    let done = '';
                    let empty = true;
                    try { done = localStorage.getItem('er4.restore.v1') ?? ''; } catch { /* ignore */ }
                    try {
                        const cur = JSON.parse(localStorage.getItem('er4-manager.v1') ?? 'null') as Data | null;
                        empty = !cur || !Array.isArray(cur.students) || cur.students.length === 0;
                    } catch { /* ignore */ }
                    if (!done && empty) {
                        try {
                            localStorage.setItem('er4-manager.v1', JSON.stringify(rst.data));
                            localStorage.setItem('er4.restore.v1', JSON.stringify({ at: rst.at ?? '', students: rst.data.students.length, groups: rst.data.groups.length, when: new Date().toISOString() }));
                            localStorage.setItem('er4.reset.report', T('اتسترجع من النسخة المحفوظة. البرنامج هيعيد التحميل.'));
                        } catch { /* ignore */ }
                        window.location.reload();
                        return;
                    }
                }
                const list = (pl as { phones?: { id: string; parent: string }[] }).phones;
                if (!Array.isArray(list) || list.length === 0) return;
                let applied: Record<string, string> = {};
                try { applied = JSON.parse(localStorage.getItem('er4.phone.patch.v1') ?? '{}') as Record<string, string>; } catch { /* ignore */ }
                const todo = list.filter((x) => x && typeof x.id === 'string' && typeof x.parent === 'string' && x.parent && applied[x.id] !== x.parent);
                if (todo.length === 0) return;
                setData((d) => ({ ...d, students: d.students.map((st) => { const hit = todo.find((x) => x.id === st.id); return hit ? { ...st, parentPhone: hit.parent } : st; }) }));
                todo.forEach((x) => { applied[x.id] = x.parent; });
                try { localStorage.setItem('er4.phone.patch.v1', JSON.stringify(applied)); } catch { /* non-fatal */ }
            })
            .catch(() => null);
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [saved.ready, token]);
    useEffect(() => {
        if (!saved.ready) return;
        let busy = false;
        const run = async () => {
            if (busy || !syncCfg() || document.visibilityState === 'hidden') return;
            // المزامنة الدورية مبتشتغلش على بيانات الموبايل (باقة عماد) — بتستنى واي فاي.
            if (!(await netAllows()).ok) return;
            busy = true;
            const r = await syncOnce(() => (window.confirm(T('الجهاز التاني اتغيّر وانت كمان غيّرت هنا. موافق = خد نسخة الجهاز التاني. إلغاء = احتفظ بتعديلاتك وارفعها.')) ? 'remote' : 'local'));
            busy = false;
            if (r === 'pulled') window.location.reload();
        };
        void run();
        const id = window.setInterval(() => { void run(); }, 12000);
        const vis = () => { if (document.visibilityState === 'visible') void run(); };
        document.addEventListener('visibilitychange', vis);
        return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', vis); };
    }, [saved.ready]);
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

    const linkZoom = () => {
        // Zoom linking needs the owner token: ask the worker for a one-time
        // code, then open the authorize page with it (a browser navigation
        // cannot send the Authorization header itself).
        void (async () => {
            try {
                const r = await fetch(`${WORKER_URL}/zoom/link-code`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
                const j = (await r.json().catch(() => null)) as { url?: string } | null;
                if (r.ok && j?.url) window.open(j.url, '_blank', 'noopener');
                else setPushState(T('معرفتش أبدأ ربط Zoom — اتأكد إنك داخل بكود الدخول.'));
            } catch { setPushState(T('مفيش نت — جرب تاني.')); }
        })();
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

    if (!profile.name && !HAS_LOCAL_DATA) return <GuestWelcome onSave={(n, ph, sub) => { void askFirstRunPerms(); setBrandProfile(n, ph, sub); setProfile(brandProfile()); }} />;
    if (!GUEST && OWNER && !token && !isNative) {
        return <FileCard lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
            <Header title="ER4" />
            <div className="em-brand"><img className="em-brand-logo" src={brandLogo} alt={profile.name} /><span className="em-brand-name" dir="ltr">{herrName(profile.name)}</span>{profile.phone ? <span className="em-brand-phone" dir="ltr">{profile.phone}</span> : null}</div>
            <Group label={T('كود الدخول')} heading>
                <input className="em-input" dir="ltr" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') unlock(); }} placeholder="××××××" />
                <FileButton variant="primary" disabled={!code.trim()} onClick={unlock}>{T('ادخل')}</FileButton>
                <Caption>{lockMsg}</Caption>
            </Group>
        </FileCard>;
    }

    return <FileCard lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
        <UpdateNotify />
        <AutoBackup data={data} />
        {isNative || import.meta.env.VITE_BANNER_TEST === '1' ? <UpdateCard onGo={goUpdate} /> : null}
        <Routes>
            <Route path="/" element={<Home ready={saved.ready} onEditGroup={setEditGroupId} migr={migr} setMigr={setMigr} plan={pricePlan} setPlan={setPricePlan} update={update} data={data} schedule={effectiveSchedule} reminders={reminders} setReminders={setReminders} sessionState={sessionState} setSessionState={setSessionState} checksOn={checksOn} setChecksOn={setChecksOn} />} />
            <Route path="/students" element={<><Students {...routeProps} onSelect={setSelectedStudent} /><Groups {...routeProps} editRequest={editGroupId} onEditHandled={() => setEditGroupId('')} /></>} />
            <Route path="/student" element={<StudentProfile data={data} id={selectedStudent} onSelect={setSelectedStudent} schedule={effectiveSchedule} state={sessionState} update={update} />} />
            <Route path="/groups" element={<Navigate to="/students" replace />} />
            <Route path="/search" element={<SearchPage data={data} onPickStudent={(id) => { setSelectedStudent(id); navigate('/student'); }} onPickGroup={(id) => { setEditGroupId(id); navigate('/students'); }} />} />
            <Route path="/payments" element={<Navigate to="/" replace />} />
            <Route path="/dues" element={<DuesPage data={data} update={update} />} />
            <Route path="/session-report" element={<SessionReport data={data} update={update} />} />
            <Route path="/report" element={<Navigate to="/settings" replace />} />
            {GUEST ? null : <Route path="/games/hallo48" element={<Hallo48Page data={data} selected={selectedStudent} onSelect={setSelectedStudent} />} />}
            {GUEST ? null : <Route path="/games/luecken" element={<WortspielPage mode="luecken" data={data} selected={selectedStudent} onSelect={setSelectedStudent} />} />}
            {GUEST ? null : <Route path="/games/bild" element={<WortspielPage mode="bild" data={data} selected={selectedStudent} onSelect={setSelectedStudent} />} />}
            {GUEST ? null : <Route path="/games/satz" element={<WortspielPage mode="satz" data={data} selected={selectedStudent} onSelect={setSelectedStudent} />} />}
            {GUEST ? null : <Route path="/games" element={<><GamesPage sendToParent={(name, text) => <SendToParent students={data.students} name={name} text={text} />} /><GamesWipe onWiped={() => { /* القايمة بتتقرا من التخزين في أول رسم */ }} /></>} />}
            <Route path="/feed" element={<FeedPage />} />
            <Route path="/certs" element={<CertsPage data={data} update={update} />} />
            <Route path="/parent-report" element={<ParentReportPage data={data} studentId={selectedStudent} />} />
            <Route path="/school" element={<SchoolPage data={data} update={update} />} />
            <Route path="/staff" element={<StaffPage data={data} update={update} />} />
            <Route path="/complaints" element={<ComplaintsPage data={data} update={update} />} />
            {<Route path="/course" element={<CoursePage students={data.students} course={data.course} onCourse={(sid, rec) => update((d) => ({ ...d, course: { ...(d.course ?? {}), [sid]: rec } }))} />} />}
            <Route path="/portal/:gid?" element={<PortalRoute students={data.students} groups={data.groups} />} />
            <Route path="/quiet" element={<QuietPage />} />
            <Route path="/call/:room" element={<CallPage />} />
            <Route path="/meeting" element={<MeetingPage students={data.students} />} />
            <Route path="/ibada" element={<IbadaPage duaSlot={<><DuaSettings /><AdhkarSettings /><AyahSettings /></>} duaMore={<><AdhkarReminder />{GUEST ? null : <AyahToolsCard />}</>} />} />
            <Route path="/backup" element={<div className="em-set2">
                <Link to="/settings" className="em-ghost">{T('رجوع')}</Link>
                <Header title={T('نسخ ومزامنة')} />
                <Group key="bk-copy" label={T('النسخة')} icon="1f4be" fold>
                    <BackupAuto data={data} />
                    <BackupRestore {...routeProps} />
                    <GluckImportCard data={data} update={update} />
                    <SchoolClearCard />
                </Group>
                <Group key="bk-sync" label={T('المزامنة')} icon="1f310" fold>
                    {GUEST ? null : <SyncCard />}
                    {!GUEST && isNative && !token ? <>
                        <input className="em-input" dir="ltr" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} placeholder={T('كود الدخول (اختياري)')} />
                        <FileButton variant="ghost" disabled={!code.trim()} onClick={unlock}>{T('اربط بالجدول المباشر')}</FileButton>
                        {lockMsg ? <Caption>{lockMsg}</Caption> : null}
                    </> : null}
                    {!GUEST && token ? <FileButton variant="ghost" onClick={linkZoom}>{T('اربط حساب Zoom')}</FileButton> : null}
                </Group>
                <Group key="bk-data" label={T('البيانات')} fold>
                    <FileButton variant="ghost" disabled={!saved.ready} onClick={() => { if (window.confirm(T('ترجّع بيانات البرنامج الأصلية؟ اللي على الجهاز دلوقتي هيتستبدل بيها. خد نسخة الأول لو مش واثق.'))) setData(REAL); }}>{T('رجّع بيانات البرنامج الأصلية')}</FileButton>
                    {saved.message && saved.message !== '' && !saved.ready ? <Caption>{saved.message}</Caption> : null}
                </Group>
            </div>} />
            <Route path="/settings" element={<div className="em-set2">
        <Group label={T('البرنامج')} icon="1f4dd" fold>
            <Group label={T('اسمك في البرنامج')} heading fold>
                <input className="em-input" value={profile.name} onChange={(e) => { setBrandProfile(e.target.value, profile.phone); setProfile(brandProfile()); }} />
                <input className="em-input" dir="ltr" inputMode="tel" value={profile.phone} onChange={(e) => { setBrandProfile(profile.name, e.target.value); setProfile(brandProfile()); }} placeholder={T('رقم واتساب (اختياري)')} />
                <input className="em-input" value={profile.subject} onChange={(e) => { setBrandSubject(e.target.value); setProfile(brandProfile()); }} placeholder={T('المادة اللي بتدرّسها')} />
            </Group>
            <Group label={T('تحديث البرنامج')} heading fold>
                <Caption>{ota ? ota.msg : otaInfo.stagedId ? T('التحديث جاهز، اقفل البرنامج وافتحه') : updAvail ? T('في تحديث جديد') : availErr ? T('مش قادر أتحقق من التحديث دلوقتي') : T('لسه مفحصتش')}</Caption>
                {!otaInfo.stagedId ? <FileButton variant="primary" disabled={otaBusy} onClick={() => void runUpdate()}>{otaBusy ? T('بيحدّث…') : T('تحديث')}</FileButton> : null}
                {availErr ? <Caption>{availErr}</Caption> : null}
                <FileButton variant="ghost" onClick={() => setUpdDet((v) => !v)}>{T('تفاصيل')}</FileButton>
                {updDet ? <>
                    <Caption>{Tf('النسخة الشغالة: {v0}', { v0: BUILD_ID })}</Caption>
                    {apkVer ? <Caption>{T('التطبيق المثبت:')} <bdi dir="ltr">{apkVer}</bdi></Caption> : null}
                    {latest ? <Caption>{Tf('أحدث نسخة: {v0}', { v0: latest })}</Caption> : null}
                    {otaInfo.line ? <Caption>{otaInfo.line}</Caption> : null}
                    {otaInfo.stagedId ? <FileButton variant="primary" disabled={otaBusy} onClick={() => void applyOta()}>{T('شغّل التحديث المنزّل دلوقتي')}</FileButton> : null}
                    <FileButton variant="ghost" disabled={otaBusy} onClick={() => { if (window.confirm(T('ترجع البرنامج لنسخته الأصلية؟ بتمسح التحديثات اللي نزّلتها بس، ومحدش بيمسح بياناتك. خد نسخة احتياطية الأول لو مش واثق.'))) void resetOta(); }}>{T('رجّع البرنامج لنسخته الأصلية')}</FileButton>
                    {otaErr ? <Caption>{T('آخر محاولة تحديث ماكملتش.')}</Caption> : null}
                    {updLog.length ? <Caption>{T('آخر محاولات التحديث')}</Caption> : null}
                    {updLog.slice(0, 5).map((l, i) => <Caption key={i}>{updLineText(l)}</Caption>)}
                    {permNeed ? <FileButton variant="ghost" onClick={() => void openInstallSettings()}>{T('افتح إذن التثبيت')}</FileButton> : null}
                    {permNeed ? <Caption>{T('من الإعدادات: التطبيقات ← ER4 ← تثبيت تطبيقات غير معروفة ← اسمح. ولو الموبايل Honor وفيه «الوضع النقي» مقفول، اقفله من الإعدادات ← الأمان.')}</Caption> : null}
                    {apkLink ? <Caption><a href={apkLink} dir="ltr">{T('افتح اللينك')}</a></Caption> : null}
                </> : null}
            </Group>
            <Link to="/backup" className="em-setrow em-setrow-link">
                <span className="em-setrow-label">{T('نسخ ومزامنة')}</span>
                <span className="em-setrow-side">{T('افتح')}<Ic n="link" s={16} /></span>
            </Link>
            <Group label={T('حول البرنامج')} heading fold>
                <Caption>{T('الأيقونات والأصوات والمصحف من مصادرها المذكورة تحت.')}</Caption>
                <Caption>Microsoft Fluent Emoji (MIT) · Adhan audio CC BY-SA 4.0 · tanzil.net</Caption>
            </Group>
        </Group>
        <Group label={T('الشكل')} icon="1f3a8" fold>
                <Field label={T('فاتح ولا غامق')}>
                    <Seg options={[{ value: 'light', label: <><img className="em-ico" src="icons/2600.png" alt="" />{T('فاتح')}</> }, { value: 'dark', label: <><img className="em-ico" src="icons/1f319.png" alt="" />{T('غامق')}</> }, { value: 'auto', label: T('تلقائي') }]} value={theme} onChange={setTheme} />
                </Field>
                <Field label={T('اللغة')}>
                    <Seg options={LANGS.map((l) => ({ value: l.id, label: l.name }))} value={lang} onChange={(v) => setLangState(v as Lang)} />
                </Field>
                <Field label={T('لون البرنامج')}>
                    <div className="em-swatches">
                        {ACCENTS.map((a) => (
                            <button key={a.id} type="button" className={a.id === accent ? 'em-swatch is-on' : 'em-swatch'} style={{ background: a.color }} title={a.name} aria-label={a.name} onClick={() => setAccent(a.id)} />
                        ))}
                    </div>
                </Field>
                <Field label={T('حجم الخط')}>
                    <Seg options={TEXT_SIZES.map((x) => ({ value: x.id, label: T(x.name) }))} value={textSize} onChange={setTextSize} />
                </Field>
                <Field label={T('شكل الخط')}>
                    <Seg options={TEXT_FONTS.map((x) => ({ value: x.id, label: <span className={'em-fontsample f-' + x.id}>{T(x.name)}</span> }))} value={textFont} onChange={setTextFont} />
                </Field>
        </Group>
            </div>} />
        </Routes>
        <AdhanSync />
        <nav className="file-nav em-nav" aria-label={T('أقسام البرنامج')}>
            <div className="em-nav-tabs">
            <NavLink to="/" end aria-label={T('الرئيسية')} className="t-home"><Ic n="home" /><span className="em-nav-l">{T('الرئيسية')}</span></NavLink>
            <NavLink to="/students" aria-label={T('الطلبة')} className="t-students"><Ic n="cap" /><span className="em-nav-l">{T('الطلبة')}</span></NavLink>
            <NavLink to="/portal" aria-label={T('بورتال')} className="t-portal"><Ic n="globe" /><span className="em-nav-l">{T('بورتال')}</span></NavLink>
            {GUEST ? null : <NavLink to="/games" aria-label={T('الألعاب')} className="t-games"><Ic n="game" /><span className="em-nav-l">{T('الألعاب')}</span></NavLink>}
            <NavLink to="/course" aria-label={T('الكورس')} className="t-course"><Ic n="book" /><span className="em-nav-l">{T('الكورس')}</span></NavLink>
            <NavLink to="/ibada" aria-label={T('العبادة')} className="t-ibada"><Ic n="moon" /><span className="em-nav-l">{T('العبادة')}</span></NavLink>
            <NavLink to="/settings" aria-label={T('الإعدادات')} className="t-settings"><Ic n="gear" /><span className="em-nav-l">{T('الإعدادات')}</span></NavLink>
            </div>
        </nav>
        {fabOpen ? <div className="em-fab-backdrop" onClick={() => setFabOpen(false)} aria-hidden="true" /> : null}
        {loc.pathname !== '/settings' && loc.pathname !== '/ibada' && loc.pathname !== '/backup' ? <div className="em-fab-anchor">
            <button type="button" className={'em-fab' + (fabOpen ? ' is-open' : '')} aria-label={T('إجراءات سريعة')} aria-expanded={fabOpen} onClick={() => setFabOpen((o) => !o)}><Ic n="plus" s={26} w={2.2} /></button>
        {fabOpen ? <div className="em-fab-sheet" role="menu">
            <Link to="/students?add=1" role="menuitem" onClick={() => setFabOpen(false)}><Ic n="cap" s={18} />{T('طالب جديد')}</Link>
            <Link to="/session-report" role="menuitem" onClick={() => setFabOpen(false)}><Ic n="doc" s={18} />{T('تقرير حصة')}</Link>
            {GUEST ? null : <Link to="/games" role="menuitem" onClick={() => setFabOpen(false)}><Ic n="game" s={18} />{T('لعبة جديدة')}</Link>}
            <button type="button" role="menuitem" onClick={() => { setFabOpen(false); setTempPick(true); }}><Ic n="clock" s={18} />{T('ابدأ حصة مؤقتة')}</button>
            <button type="button" role="menuitem" onClick={() => { setFabOpen(false); void quickMeeting(); }}><Ic n="play" s={18} />{T('ميتينج الآن')}</button>
        </div> : null}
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
            </div>
        </div> : null}
    </FileCard>;
}
