// الشهادات: تختار الطالب والمستوى والقالب، تشوف الشهادة زي ما هتطلع، وتنزّلها PDF أو تبعت صورتها.
// كل حاجة بتتحسب على الجهاز — مفيش رفع ولا سيرفر.
import { useEffect, useRef, useState } from 'react';
import { Caption, FileButton, Group, Header, Ic, useLocalState } from './kit';
import { T, Tf, digits } from './i18n';
import { brandName, brandSubject } from './brand';
import { arToEn } from './translit';
import { shareFile } from './backup';
import { certPdf, certsPdf, drawCert, encodeCanvas, TEMPLATE_IDS } from './certDraw';
import type { CertContent, CertLang, CertTemplateId } from './certDraw';

export type CertRec = {
    id: string;
    studentId: string;
    name: string;
    level: string;
    course: string;
    lang: CertLang;
    tpl: CertTemplateId;
    date: string;
    serial: string;
    note?: string;
    at: number;
};

type St = { id: string; name: string; en?: string };
export type CertsData = { students: St[]; groups?: { id: string; name: string }[]; certs?: CertRec[] };

const TPLS: { id: CertTemplateId; label: string }[] = [
    { id: 'classic', label: 'كلاسيك' },
    { id: 'ornament', label: 'زخرفة' },
    { id: 'modern', label: 'حديث' },
    { id: 'emerald', label: 'أخضر' },
    { id: 'minimal', label: 'بسيط' },
    { id: 'royal', label: 'بنفسجي' },
    { id: 'gold', label: 'ذهبي' },
    { id: 'kids', label: 'أطفال' },
];
const LEVELS = ['Klasse 5', 'Klasse 6', 'Klasse 7', 'Klasse 8', 'Klasse 9', 'A1', 'A2', 'B1', 'B2'];

const MONTHS_DE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const today = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmtDate = (iso: string, lang: CertLang): string => {
    const [y, m, d] = (iso || today()).split('-');
    const mi = Number(m) - 1;
    return lang === 'de' ? `${Number(d)}. ${MONTHS_DE[mi] ?? m} ${y}` : `${Number(d)} ${MONTHS_AR[mi] ?? m} ${y}`;
};
const defaultCourse = (lang: CertLang): string => (lang === 'de' ? 'Deutsch als Fremdsprache' : 'اللغة الألمانية');
const latin = (st: St): string => (st.en && st.en.trim()) || arToEn(st.name);
const slug = (s: string): string => {
    const ascii = s.trim().normalize('NFKD').replace(/[^\w]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    return ascii || 'er4';
};
const uid = (): string => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function download(bytes: Uint8Array, name: string, mime: string): void {
    try {
        const blob = new Blob([bytes as BlobPart], { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch { /* ignore */ }
}

type Draft = { studentId: string; level: string; course: string; lang: CertLang; tpl: CertTemplateId; date: string; note: string; serial: string };

export function CertsPage<T extends CertsData>({ data, update }: { data: T; update: (fn: (d: T) => T) => void }) {
    const [draft, setDraft] = useLocalState<Draft>('er4.cert.draft.v1', {
        studentId: '', level: '', course: '', lang: 'de', tpl: 'classic', date: today(), note: '', serial: '',
    });
    const [msg, setMsg] = useState('');
    const [busy, setBusy] = useState(false);
    const [bulkGroup, setBulkGroup] = useState('');
    const preview = useRef<HTMLCanvasElement | null>(null);
    const thumbs = useRef<Record<string, HTMLCanvasElement | null>>({});
    const certs = data.certs ?? [];

    const st = data.students.find((x) => x.id === draft.studentId) ?? data.students[0];
    const autoSerial = (): string => {
        const y = (draft.date || today()).slice(0, 4);
        const used = certs.filter((c) => c.serial.startsWith(`ER4-${y}-`)).length;
        return `ER4-${y}-${String(used + 1).padStart(3, '0')}`;
    };
    const serial = draft.serial.trim() || autoSerial();
    const course = draft.course.trim() || defaultCourse(draft.lang);
    const teacher = brandName() || 'Emad Rashad';
    const subjRaw = brandSubject().trim();
    const subject = draft.lang === 'ar'
        ? (/[\u0600-\u06FF]/.test(subjRaw) ? subjRaw : 'مدرس اللغة الألمانية')
        : (subjRaw || 'Deutschlehrer');
    const content: CertContent = {
        name: st ? (draft.lang === 'de' ? latin(st) : st.name) : (draft.lang === 'de' ? 'Schüler' : 'الطالب'),
        level: draft.level.trim(),
        course,
        lang: draft.lang,
        date: fmtDate(draft.date, draft.lang),
        serial,
        teacher,
        subject,
        note: draft.note,
    };
    const key = JSON.stringify(content);

    useEffect(() => {
        if (preview.current) void drawCert(preview.current, draft.tpl, content, 1240);
        TEMPLATE_IDS.forEach((id) => {
            const c = thumbs.current[id];
            if (c) void drawCert(c, id, content, 232);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, draft.tpl]);

    const set = (p: Partial<Draft>) => { setMsg(''); setDraft((d) => ({ ...d, ...p })); };

    const renderFull = async (): Promise<HTMLCanvasElement> => {
        const c = document.createElement('canvas');
        await drawCert(c, draft.tpl, content, 2480);
        return c;
    };

    const savePdf = async () => {
        if (busy) return;
        setBusy(true);
        setMsg('');
        try {
            const { base64, bytes } = certPdf(await renderFull());
            const name = `er4-shehada-${slug(content.name)}-${draft.date || today()}.pdf`;
            const ok = await shareFile(name, 'application/pdf', base64);
            if (!ok) {
                download(bytes, name, 'application/pdf');
                setMsg(T('مشاركة الملف مش متاحة على الجهاز ده — الـPDF اتحفظ في التنزيلات.'));
            }
        } catch {
            setMsg(T('ماحصلش تنزيل الشهادة. جرّب تاني.'));
        }
        setBusy(false);
    };

    const sharePng = async () => {
        if (busy) return;
        setBusy(true);
        setMsg('');
        try {
            const url = (await renderFull()).toDataURL('image/png');
            const name = `er4-shehada-${slug(content.name)}-${draft.date || today()}.png`;
            const ok = await shareFile(name, 'image/png', url.slice(url.indexOf(',') + 1));
            if (!ok) {
                const a = document.createElement('a');
                a.href = url;
                a.download = name;
                document.body.appendChild(a);
                a.click();
                a.remove();
            }
        } catch {
            setMsg(T('ماحصلش تنزيل الشهادة. جرّب تاني.'));
        }
        setBusy(false);
    };

    const saveRec = () => {
        if (!st) { setMsg(T('اختار الطالب الأول.')); return; }
        const rec: CertRec = {
            id: uid(), studentId: st.id, name: content.name, level: draft.level.trim(), course,
            lang: draft.lang, tpl: draft.tpl, date: draft.date || today(), serial, note: draft.note, at: Date.now(),
        };
        update((d) => ({ ...d, certs: [rec, ...(d.certs ?? []).filter((x) => !(x.serial === rec.serial && x.studentId === rec.studentId))] }));
        setDraft((d) => ({ ...d, serial: '' }));
        setMsg(T('اتحفظت في السجل.'));
    };

    const bulkStudents = data.students.filter((x) => bulkGroup && x.id && (x as St & { groupId?: string }).groupId === bulkGroup);
    const bulkCount = bulkStudents.length;

    const bulkPdf = async () => {
        if (busy || !bulkGroup || bulkCount === 0) return;
        setBusy(true);
        setMsg(T('بيتجهز الملف…'));
        try {
            const y = (draft.date || today()).slice(0, 4);
            const base = certs.filter((c) => c.serial.startsWith(`ER4-${y}-`)).length;
            const imgs = [];
            const work = document.createElement('canvas');
            for (let i = 0; i < bulkStudents.length; i++) {
                const s2 = bulkStudents[i];
                await drawCert(work, draft.tpl, {
                    ...content,
                    name: draft.lang === 'de' ? latin(s2) : s2.name,
                    serial: `ER4-${y}-${String(base + i + 1).padStart(3, '0')}`,
                }, 2480);
                imgs.push(encodeCanvas(work));
            }
            const { base64, bytes } = certsPdf(imgs);
            const gname = (data.groups ?? []).find((g) => g.id === bulkGroup)?.name ?? 'group';
            const name = `er4-shehadat-${slug(gname)}-${draft.date || today()}.pdf`;
            if (!(await shareFile(name, 'application/pdf', base64))) {
                const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
                window.setTimeout(() => URL.revokeObjectURL(url), 5000);
                setMsg(T('مشاركة الملف مش متاحة على الجهاز ده — الـPDF اتحفظ في التنزيلات.'));
            } else {
                setMsg(Tf('اتعمل {v0} شهادة في ملف واحد.', { v0: String(imgs.length) }));
            }
        } catch {
            setMsg(T('ماحصلش تصدير شهادات المجموعة. جرّب تاني.'));
        }
        setBusy(false);
    };

    const recPdf = async (rec: CertRec) => {
        setBusy(true);
        try {
            const c = document.createElement('canvas');
            await drawCert(c, rec.tpl, {
                name: rec.name, level: rec.level, course: rec.course, lang: rec.lang,
                date: fmtDate(rec.date, rec.lang), serial: rec.serial, teacher, subject, note: rec.note,
            }, 2480);
            const { base64, bytes } = certPdf(c);
            const name = `er4-shehada-${slug(rec.name)}-${rec.date}.pdf`;
            if (!(await shareFile(name, 'application/pdf', base64))) download(bytes, name, 'application/pdf');
        } catch { /* ignore */ }
        setBusy(false);
    };

    const del = (rec: CertRec) => {
        if (!window.confirm(T('أحذف الشهادة من السجل؟ الملف اللي نزّلته بيفضل زي ما هو.'))) return;
        update((d) => ({ ...d, certs: (d.certs ?? []).filter((x) => x.id !== rec.id) }));
    };

    return <div className="em-set2 ct-page">
        <Header title={T('الشهادات')} />
        <Group label={T('شهادة جديدة')} heading>
            <label className="em-field"><span className="em-field-label">{T('الطالب')}</span>
                <select className="em-input" value={st?.id ?? ''} onChange={(e) => set({ studentId: e.target.value })}>
                    {data.students.length === 0 ? <option value="">{T('مفيش طلاب')}</option> : null}
                    {data.students.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
            </label>

            <label className="em-field"><span className="em-field-label">{T('المستوى')}</span>
                <input className="em-input" value={draft.level} onChange={(e) => set({ level: e.target.value })} placeholder={T('مثال: B1 أو Klasse 8')} />
            </label>
            <div className="ct-chips">{LEVELS.map((l) => <button key={l} type="button" className={'ct-chip' + (draft.level === l ? ' is-on' : '')} onClick={() => set({ level: l })}>{l}</button>)}</div>

            <label className="em-field"><span className="em-field-label">{T('اسم الدورة')}</span>
                <input className="em-input" value={draft.course} onChange={(e) => set({ course: e.target.value })} placeholder={defaultCourse(draft.lang)} />
            </label>

            <div className="ct-row">
                <span className="em-field-label">{T('لغة الشهادة')}</span>
                <div className="ct-seg">
                    <button type="button" className={'ct-chip' + (draft.lang === 'de' ? ' is-on' : '')} onClick={() => set({ lang: 'de' })}>Deutsch</button>
                    <button type="button" className={'ct-chip' + (draft.lang === 'ar' ? ' is-on' : '')} onClick={() => set({ lang: 'ar' })}>{T('عربي')}</button>
                </div>
            </div>

            <div className="ct-row">
                <span className="em-field-label">{T('التاريخ')}</span>
                <input className="em-input ct-date" type="date" value={draft.date} onChange={(e) => set({ date: e.target.value })} />
            </div>

            <label className="em-field"><span className="em-field-label">{T('ملاحظة (اختياري)')}</span>
                <input className="em-input" value={draft.note} onChange={(e) => set({ note: e.target.value })} placeholder={T('مثال: بتقدير ممتاز')} />
            </label>

            <div className="em-field"><span className="em-field-label">{T('القالب')}</span>
                <div className="ct-tpls">
                    {TPLS.map((t) => <button key={t.id} type="button" className={'ct-tpl' + (draft.tpl === t.id ? ' is-on' : '')} onClick={() => set({ tpl: t.id })}>
                        <canvas ref={(el) => { thumbs.current[t.id] = el; }} className="ct-thumb" />
                        <span>{T(t.label)}</span>
                    </button>)}
                </div>
            </div>

            <div className="ct-prevwrap">
                <canvas ref={preview} className="ct-prev" />
            </div>
            <Caption>{T('دي الشهادة زي ما هتطلع بالظبط. رقم الشهادة بيتحسب لوحده.')} <bdi dir="ltr" style={{ whiteSpace: 'nowrap' }}>{serial}</bdi></Caption>

            <div className="ct-acts">
                <FileButton variant="primary" disabled={busy || !st} onClick={() => void savePdf()}>{T('نزّل PDF')}</FileButton>
                <FileButton disabled={busy || !st} onClick={() => void sharePng()}>{T('شارك صورة')}</FileButton>
                <FileButton disabled={!st} onClick={saveRec}>{T('احفظ في السجل')}</FileButton>
            </div>
            {msg ? <Caption>{msg}</Caption> : null}
        </Group>

        <Group label={T('شهادات مجموعة كاملة')} heading>
            <Caption>{T('نفس المستوى والقالب واللغة اللي فوق، وشهادة لكل طالب في المجموعة، في ملف PDF واحد.')}</Caption>
            <label className="em-field"><span className="em-field-label">{T('المجموعة')}</span>
                <select className="em-input" value={bulkGroup} onChange={(e) => { setBulkGroup(e.target.value); setMsg(''); }}>
                    <option value="">{T('اختار مجموعة')}</option>
                    {(data.groups ?? []).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
            </label>
            <Caption>{Tf('عدد الطلبة في المجموعة: {v0}', { v0: String(bulkCount) })}</Caption>
            <FileButton variant="primary" disabled={busy || !bulkGroup || bulkCount === 0} onClick={() => void bulkPdf()}>{T('نزّل شهادات المجموعة (PDF)')}</FileButton>
            {msg ? <Caption>{msg}</Caption> : null}
        </Group>

        <Group label={T('الشهادات اللي طلعت')} heading>
            {certs.length === 0 ? <Caption>{T('لسه مفيش شهادات محفوظة. اعمل واحدة من فوق واضغط «احفظ في السجل».')}</Caption> : null}
            {certs.map((r) => <div key={r.id} className="ct-item">
                <div className="ct-item-main">
                    <bdi className="ct-item-name">{r.name}</bdi>
                    <span className="ct-item-sub">{[r.level, fmtDate(r.date, r.lang), r.serial].filter(Boolean).join(' · ')}</span>
                </div>
                <button type="button" className="em-icobtn" aria-label={T('نزّل PDF')} title={T('نزّل PDF')} disabled={busy} onClick={() => void recPdf(r)}><Ic n="down" s={17} /></button>
                <button type="button" className="em-icobtn" aria-label={T('حذف')} title={T('حذف')} onClick={() => del(r)}><Ic n="trash" s={17} /></button>
            </div>)}
        </Group>
        <Caption>{T('عدد الشهادات في السجل:')} {digits(certs.length)}</Caption>
    </div>;
}

export function HomeCertsCard() {
    return <a className="fd-home" href="#/certs">
        <span className="fd-hw"><Ic n="doc" s={20} /><b>{T('شهادة')}</b>{T('لأي طالب في ثانية')}</span>
    </a>;
}
