// تقرير ولي الأمر: صفحة A4 واحدة فيها حضور الطالب وواجبه ودرجاته ومدفوعاته، وملاحظة المعلم.
// بيتصدّر PDF أو صورة من نفس المكان، وبيتبعت لولي الأمر زي أي ملف تاني.
import { useEffect, useRef, useState } from 'react';
import { Caption, FileButton, Group, Header, useLocalState } from './kit';
import { T, digits } from './i18n';
import { brandName, brandProfile } from './brand';
import { shareFile } from './backup';
import { certPdf } from './certDraw';
import logoMain from './logo.png';
import { GUEST } from './variant';

export type PRLine = { label: string; value: string };
export type PRContent = {
    teacher: string;
    student: string;
    group: string;
    period: string;
    stats: PRLine[];
    grades: { exam: string; score: string }[];
    homework: { title: string; done: boolean }[];
    note: string;
    date: string;
    serial: string;
};

const SERIF = '"Noto Naskh Arabic","Amiri",Georgia,"Times New Roman",serif';
const SANS = '"Noto Sans Arabic","Segoe UI",system-ui,Roboto,Arial,sans-serif';
const NAVY = '#173d5c';
const GOLD = '#bf9a43';

let logoCache: Promise<HTMLImageElement | null> | null = null;
function loadLogo(): Promise<HTMLImageElement | null> {
    if (!logoCache) {
        logoCache = new Promise((res) => {
            const img = new Image();
            img.onload = () => res(img);
            img.onerror = () => res(null);
            img.src = GUEST ? 'logo-guest.png' : logoMain;
        });
    }
    return logoCache;
}

function wrap(g: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
    const words = text.split(/\s+/).filter(Boolean);
    const out: string[] = [];
    let line = '';
    for (const w of words) {
        const t = line ? line + ' ' + w : w;
        if (g.measureText(t).width <= maxW || !line) line = t;
        else { out.push(line); line = w; if (out.length === maxLines) break; }
    }
    if (line && out.length < maxLines) out.push(line);
    if (out.length === maxLines && words.length) {
        const last = out[maxLines - 1];
        if (g.measureText(last).width > maxW - 20) out[maxLines - 1] = last.slice(0, Math.max(0, last.length - 2)) + '…';
    }
    return out;
}

export async function drawParentReport(canvas: HTMLCanvasElement, c: PRContent, widthPx = 1240): Promise<void> {
    const k = widthPx / 1000;
    canvas.width = Math.round(widthPx);
    canvas.height = Math.round(1414 * k);
    const g = canvas.getContext('2d');
    if (!g) return;
    g.save();
    g.scale(k, k);
    g.direction = 'rtl';
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 1000, 1414);

    // الشريط العلوي
    g.fillStyle = NAVY;
    g.fillRect(0, 0, 1000, 176);
    g.fillStyle = GOLD;
    g.fillRect(0, 176, 1000, 4);
    const img = await loadLogo();
    if (img) {
        const lh = 118;
        const lw = (lh * img.width) / img.height;
        g.drawImage(img, 1000 - 60 - lw, 28, lw, lh);
    }
    g.fillStyle = '#ffffff';
    g.textAlign = 'right';
    g.font = `700 38px ${SERIF}`;
    g.fillText('تقرير ولي الأمر', 900 - 150, 92);
    g.fillStyle = 'rgba(255,255,255,.82)';
    g.font = `400 19px ${SANS}`;
    g.fillText(c.period, 900 - 150, 130);

    // الطالب
    g.textAlign = 'right';
    g.fillStyle = '#6b7280';
    g.font = `600 15px ${SANS}`;
    g.fillText('الطالب', 940, 232);
    g.fillStyle = NAVY;
    g.font = `700 32px ${SERIF}`;
    g.fillText(c.student, 940, 278);
    g.fillStyle = '#6b7280';
    g.font = `400 18px ${SANS}`;
    g.fillText([c.group, c.teacher].filter(Boolean).join(' · '), 940, 310);

    // المربعات
    const boxW = 400;
    const boxH = 104;
    c.stats.slice(0, 4).forEach((s, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const x = col === 0 ? 540 : 60;
        const y = 344 + row * (boxH + 18);
        g.fillStyle = '#f4f6f9';
        g.strokeStyle = '#e3e8ef';
        g.lineWidth = 1.4;
        g.beginPath();
        const r = 12;
        g.moveTo(x + r, y);
        g.arcTo(x + boxW, y, x + boxW, y + boxH, r);
        g.arcTo(x + boxW, y + boxH, x, y + boxH, r);
        g.arcTo(x, y + boxH, x, y, r);
        g.arcTo(x, y, x + boxW, y, r);
        g.closePath();
        g.fill();
        g.stroke();
        g.fillStyle = '#6b7280';
        g.font = `600 15px ${SANS}`;
        g.fillText(s.label, x + boxW - 22, y + 38);
        g.fillStyle = NAVY;
        g.font = `700 27px ${SANS}`;
        g.fillText(s.value, x + boxW - 22, y + 78);
    });

    // الدرجات
    let y = 610;
    g.fillStyle = NAVY;
    g.font = `700 21px ${SERIF}`;
    g.fillText('الدرجات', 940, y);
    g.strokeStyle = GOLD;
    g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(620, y + 10); g.lineTo(940, y + 10); g.stroke();
    y += 42;
    if (c.grades.length === 0) {
        g.fillStyle = '#9ca3af';
        g.font = `400 17px ${SANS}`;
        g.fillText('مفيش درجات مسجلة لحد دلوقتي.', 940, y);
        y += 30;
    } else {
        c.grades.slice(0, 6).forEach((gr) => {
            g.fillStyle = '#1f2937';
            g.font = `500 17px ${SANS}`;
            const exam = wrap(g, gr.exam, 500, 1)[0] ?? '';
            g.fillText(exam, 940, y);
            g.fillStyle = NAVY;
            g.font = `700 18px ${SANS}`;
            g.textAlign = 'left';
            g.fillText(gr.score, 60, y);
            g.textAlign = 'right';
            g.strokeStyle = '#eef1f4';
            g.beginPath(); g.moveTo(60, y + 10); g.lineTo(940, y + 10); g.stroke();
            y += 34;
        });
    }

    // الواجبات
    y += 40;
    g.fillStyle = NAVY;
    g.font = `700 21px ${SERIF}`;
    g.fillText('الواجبات', 940, y);
    g.strokeStyle = GOLD;
    g.beginPath(); g.moveTo(620, y + 10); g.lineTo(940, y + 10); g.stroke();
    y += 42;
    if (c.homework.length === 0) {
        g.fillStyle = '#9ca3af';
        g.font = `400 17px ${SANS}`;
        g.fillText('مفيش واجبات مسجلة.', 940, y);
        y += 30;
    } else {
        c.homework.slice(0, 5).forEach((hw) => {
            g.fillStyle = hw.done ? '#1f7a4d' : '#b45309';
            g.font = `700 16px ${SANS}`;
            g.textAlign = 'left';
            g.fillText(hw.done ? 'تم' : 'مطلوب', 60, y);
            g.textAlign = 'right';
            g.fillStyle = '#1f2937';
            g.font = `500 17px ${SANS}`;
            g.fillText(wrap(g, hw.title, 560, 1)[0] ?? '', 940, y);
            g.strokeStyle = '#eef1f4';
            g.beginPath(); g.moveTo(60, y + 10); g.lineTo(940, y + 10); g.stroke();
            y += 34;
        });
    }

    // ملاحظة المعلم
    y += 34;
    g.fillStyle = '#fbf7ea';
    g.strokeStyle = '#eadfc4';
    g.beginPath();
    g.rect(60, y, 880, 190);
    g.fill();
    g.stroke();
    g.fillStyle = GOLD;
    g.font = `700 16px ${SANS}`;
    g.fillText('ملاحظة المعلم', 920, y + 34);
    g.fillStyle = '#3a3a3a';
    g.font = `400 18px ${SANS}`;
    const noteLines = c.note.trim() ? wrap(g, c.note.trim(), 820, 4) : ['—'];
    noteLines.forEach((ln, i) => g.fillText(ln, 920, y + 70 + i * 30));

    // التذييل
    g.strokeStyle = '#e5e7eb';
    g.beginPath(); g.moveTo(60, 1290); g.lineTo(940, 1290); g.stroke();
    g.fillStyle = '#6b7280';
    g.font = `400 15px ${SANS}`;
    g.fillText(`التاريخ: ${c.date}`, 940, 1326);
    g.textAlign = 'left';
    g.fillText(c.serial, 60, 1326);
    g.textAlign = 'center';
    g.fillStyle = '#1f2937';
    g.font = `600 17px ${SANS}`;
    g.fillText(c.teacher, 500, 1370);
    g.strokeStyle = '#9ca3af';
    g.beginPath(); g.moveTo(400, 1330); g.lineTo(600, 1330); g.stroke();
    g.restore();
}

type St = { id: string; name: string; en?: string; groupId: string };
type Gr = { id: string; name: string };
type Ses = { id: string; groupId: string; date: string; records: Record<string, boolean> };
type Hw = { id: string; groupId: string; title: string; due: string; done: Record<string, boolean> };
type Grd = { id: string; studentId: string; exam: string; score: number; outOf: number };
type Pay = { id: string; studentId: string; month: string; amount: number; paid: boolean };
export type PRData = { students: St[]; groups: Gr[]; sessions: Ses[]; homework: Hw[]; grades: Grd[]; payments: Pay[] };

const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const thisMonth = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const monthLabel = (m: string): string => { const [y, mm] = m.split('-'); return `${MONTHS_AR[Number(mm) - 1] ?? m} ${y}`; };
const egp = (n: number): string => `${n} جنيه`;

export function ParentReportPage<T extends PRData>({ data, studentId }: { data: T; studentId: string }) {
    const [month, setMonth] = useState(thisMonth());
    const [notes, setNotes] = useLocalState<Record<string, string>>('er4.parentreport.notes.v1', {});
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState('');
    const canvas = useRef<HTMLCanvasElement | null>(null);
    const st = data.students.find((x) => x.id === studentId) ?? data.students[0];
    const grp = st ? data.groups.find((g) => g.id === st.groupId) : undefined;
    const note = st ? (notes[st.id] ?? '') : '';

    const content: PRContent = (() => {
        const base: PRContent = {
            teacher: brandName() || 'Emad Rashad',
            student: st?.name ?? '', group: grp?.name ?? '', period: monthLabel(month),
            stats: [], grades: [], homework: [], note, date: monthLabel(month), serial: '',
        };
        if (!st) return base;
        const ses = data.sessions.filter((s) => s.groupId === st.groupId && s.date.startsWith(month) && s.records && st.id in s.records);
        const attended = ses.filter((s) => s.records[st.id]).length;
        const hw = data.homework.filter((h) => h.groupId === st.groupId && (h.due ?? '').startsWith(month));
        const hwDone = hw.filter((h) => h.done?.[st.id]).length;
        const grades = data.grades.filter((x) => x.studentId === st.id);
        const sum = grades.reduce((a, x) => a + x.score, 0);
        const out = grades.reduce((a, x) => a + x.outOf, 0);
        const pays = data.payments.filter((p) => p.studentId === st.id);
        const monthPay = pays.find((p) => p.month === month);
        const owed = pays.filter((p) => !p.paid).reduce((a, p) => a + p.amount, 0);
        base.stats = [
            { label: 'الحضور', value: ses.length ? `${attended} من ${ses.length} حصة` : '—' },
            { label: 'الواجب', value: hw.length ? `${hwDone} من ${hw.length}` : '—' },
            { label: 'متوسط الدرجات', value: out ? `${Math.round((sum / out) * 100)}٪ (${grades.length} اختبار)` : '—' },
            { label: 'مدفوعات الشهر', value: monthPay ? (monthPay.paid ? `مدفوع ${egp(monthPay.amount)}` : `متبقي ${egp(monthPay.amount)}`) : owed > 0 ? `متبقي ${egp(owed)}` : 'مفيش مستحق' },
        ];
        base.grades = grades.slice(-6).reverse().map((x) => ({ exam: x.exam, score: `${x.score}/${x.outOf}` }));
        base.homework = hw.slice(-5).reverse().map((h) => ({ title: h.title, done: !!h.done?.[st.id] }));
        base.serial = `PR-${month}`;
        return base;
    })();

    const key = JSON.stringify(content);
    useEffect(() => {
        if (canvas.current) void drawParentReport(canvas.current, content, 1240);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);

    const renderFull = async (): Promise<HTMLCanvasElement> => {
        const c = document.createElement('canvas');
        await drawParentReport(c, content, 2480);
        return c;
    };

    const fileName = (ext: string): string => `er4-parent-${(st?.en || st?.id || 'student')}-${month}.${ext}`;

    const savePdf = async () => {
        if (busy || !st) return;
        setBusy(true); setMsg('');
        try {
            const { base64, bytes } = certPdf(await renderFull());
            const name = fileName('pdf');
            if (!(await shareFile(name, 'application/pdf', base64))) {
                const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
                window.setTimeout(() => URL.revokeObjectURL(url), 5000);
                setMsg(T('مشاركة الملف مش متاحة على الجهاز ده — الملف اتحفظ في التنزيلات.'));
            }
        } catch { setMsg(T('ماحصلش تصدير التقرير. جرّب تاني.')); }
        setBusy(false);
    };

    const savePng = async () => {
        if (busy || !st) return;
        setBusy(true); setMsg('');
        try {
            const url = (await renderFull()).toDataURL('image/png');
            const name = fileName('png');
            if (!(await shareFile(name, 'image/png', url.slice(url.indexOf(',') + 1)))) {
                const a = document.createElement('a');
                a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
            }
        } catch { setMsg(T('ماحصلش تصدير التقرير. جرّب تاني.')); }
        setBusy(false);
    };

    if (!st) return <div className="em-set2"><Header title={T('تقرير ولي الأمر')} /><Caption>{T('مفيش طالب مختار — افتح التقرير من ملف الطالب.')}</Caption></div>;

    return <div className="em-set2 ct-page">
        <Header title={T('تقرير ولي الأمر')} />
        <Group label={st.name} heading>
            <div className="ct-row">
                <span className="em-field-label">{T('الشهر')}</span>
                <input className="em-input ct-date" type="month" value={month} onChange={(e) => setMonth(e.target.value || thisMonth())} />
            </div>
            <label className="em-field"><span className="em-field-label">{T('ملاحظة تظهر لولي الأمر (اختياري)')}</span>
                <textarea className="em-input" rows={3} value={note} onChange={(e) => setNotes((m) => ({ ...m, [st.id]: e.target.value }))} placeholder={T('مثال: مستوى يوسف اتحسن في المحادثة الشهر ده.')} />
            </label>
            <div className="ct-prevwrap"><canvas ref={canvas} className="ct-prev" /></div>
            <Caption>{T('دي معاينة التقرير زي ما هيطلع بالظبط.')}</Caption>
            <div className="ct-acts">
                <FileButton variant="primary" disabled={busy} onClick={() => void savePdf()}>{T('نزّل PDF')}</FileButton>
                <FileButton disabled={busy} onClick={() => void savePng()}>{T('شارك صورة')}</FileButton>
            </div>
            {msg ? <Caption>{msg}</Caption> : null}
        </Group>
        <Caption>{T('التقرير بيتحسب من الحصص والواجبات والدرجات والمدفوعات المسجلة على الجهاز — مفيش أي حاجة بتتبعت لسيرفر.')}</Caption>
    </div>;
}
