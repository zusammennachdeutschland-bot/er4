// الموظفين والشكاوى: حضور يومي للموظفين، وسجل شكاوى بسيط بحالة لكل واحدة.
// الاتنين بيتحفظوا مع باقي بيانات الجهاز وبيخشوا في النسخة الاحتياطية.
import { useState } from 'react';
import { Caption, FileButton, Group, Header, Ic } from './kit';
import { T, Tf, digits } from './i18n';

export type StaffMember = { id: string; name: string; role?: string };
export type StaffDay = { date: string; marks: Record<string, 'present' | 'absent' | 'late'> };
export type Complaint = { id: string; who: string; text: string; date: string; status: 'open' | 'done' };
export type StaffData = { staff?: StaffMember[]; staffDays?: StaffDay[]; complaints?: Complaint[] };

const uid = (): string => `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const today = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const MARKS: { id: 'present' | 'absent' | 'late'; label: string }[] = [
    { id: 'present', label: 'حاضر' },
    { id: 'absent', label: 'غايب' },
    { id: 'late', label: 'متأخر' },
];

export function StaffPage<T extends StaffData>({ data, update }: { data: T; update: (fn: (d: T) => T) => void }) {
    const [name, setName] = useState('');
    const [role, setRole] = useState('');
    const [date, setDate] = useState(today());
    const staff = data.staff ?? [];
    const day = (data.staffDays ?? []).find((d) => d.date === date);
    const mark = (id: string, m: 'present' | 'absent' | 'late') => {
        update((d) => {
            const all = [...(d.staffDays ?? [])];
            const i = all.findIndex((x) => x.date === date);
            const cur: StaffDay = i >= 0 ? all[i] : { date, marks: {} };
            const next: StaffDay = { date, marks: { ...cur.marks, [id]: m } };
            if (i >= 0) all[i] = next; else all.push(next);
            return { ...d, staffDays: all };
        });
    };
    const add = () => {
        const n = name.trim();
        if (!n) return;
        update((d) => ({ ...d, staff: [...(d.staff ?? []), { id: uid(), name: n, role: role.trim() || undefined }] }));
        setName('');
        setRole('');
    };
    const del = (id: string) => {
        if (!window.confirm(T('أحذف الموظف من القايمة؟'))) return;
        update((d) => ({ ...d, staff: (d.staff ?? []).filter((x) => x.id !== id) }));
    };
    const counts = MARKS.map((m) => ({ ...m, n: staff.filter((s) => day?.marks[s.id] === m.id).length }));
    return <div className="em-set2">
        <Header title={T('حضور الموظفين')} />
        <Group label={T('اليوم')} heading>
            <input className="em-input ct-date" type="date" value={date} onChange={(e) => setDate(e.target.value || today())} />
            <Caption>{counts.map((c) => `${c.label}: ${digits(c.n)}`).join(' · ')}</Caption>
        </Group>
        <Group label={T('الموظفين')} heading>
            {staff.length === 0 ? <Caption>{T('لسه مفيش موظفين. ضيف الأول من تحت.')}</Caption> : null}
            {staff.map((s) => <div key={s.id} className="sc-row">
                <div className="sc-head">
                    <b>{s.name}</b>
                    {s.role ? <span className="ct-item-sub">{s.role}</span> : null}
                    <button type="button" className="em-icobtn" aria-label={T('حذف')} title={T('حذف')} onClick={() => del(s.id)}><Ic n="trash" s={16} /></button>
                </div>
                <div className="ct-chips">{MARKS.map((m) => <button key={m.id} type="button" className={'ct-chip' + (day?.marks[s.id] === m.id ? ' is-on' : '')} onClick={() => mark(s.id, m.id)}>{T(m.label)}</button>)}</div>
            </div>)}
        </Group>
        <Group label={T('ضيف موظف')} heading>
            <label className="em-field"><span className="em-field-label">{T('الاسم')}</span>
                <input className="em-input" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="em-field"><span className="em-field-label">{T('الوظيفة (اختياري)')}</span>
                <input className="em-input" value={role} onChange={(e) => setRole(e.target.value)} placeholder={T('مثال: مدرس رياضيات')} />
            </label>
            <FileButton variant="primary" disabled={!name.trim()} onClick={add}>{T('ضيف')}</FileButton>
        </Group>
    </div>;
}

export function ComplaintsPage<T extends StaffData>({ data, update }: { data: T; update: (fn: (d: T) => T) => void }) {
    const [who, setWho] = useState('');
    const [text, setText] = useState('');
    const list = (data.complaints ?? []).slice().sort((a, b) => (a.status === b.status ? b.date.localeCompare(a.date) : a.status === 'open' ? -1 : 1));
    const add = () => {
        if (!who.trim() && !text.trim()) return;
        update((d) => ({ ...d, complaints: [{ id: uid(), who: who.trim(), text: text.trim(), date: today(), status: 'open' as const }, ...(d.complaints ?? [])] }));
        setWho('');
        setText('');
    };
    const toggle = (id: string) => update((d) => ({ ...d, complaints: (d.complaints ?? []).map((c) => (c.id === id ? { ...c, status: c.status === 'open' ? 'done' as const : 'open' as const } : c)) }));
    const del = (id: string) => {
        if (!window.confirm(T('أحذف الشكوى من السجل؟'))) return;
        update((d) => ({ ...d, complaints: (d.complaints ?? []).filter((c) => c.id !== id) }));
    };
    const openN = list.filter((c) => c.status === 'open').length;
    return <div className="em-set2">
        <Header title={T('الشكاوى')} />
        <Group label={T('مفتوحة')} heading>
            <Caption>{Tf('{v0} شكوى مفتوحة من {v1}', { v0: digits(openN), v1: digits(list.length) })}</Caption>
        </Group>
        <Group label={T('السجل')} heading>
            {list.length === 0 ? <Caption>{T('مفيش شكاوى مسجلة.')}</Caption> : null}
            {list.map((c) => <div key={c.id} className="sc-row">
                <div className="sc-head">
                    <b>{c.who || T('بدون اسم')}</b>
                    <span className="ct-item-sub">{c.date}</span>
                    <button type="button" className="em-icobtn" aria-label={T('حذف')} title={T('حذف')} onClick={() => del(c.id)}><Ic n="trash" s={16} /></button>
                </div>
                {c.text ? <Caption>{c.text}</Caption> : null}
                <div className="ct-chips"><button type="button" className={'ct-chip' + (c.status === 'open' ? ' is-on' : '')} onClick={() => toggle(c.id)}>{c.status === 'open' ? T('مفتوحة') : T('اتقفلت')}</button></div>
            </div>)}
        </Group>
        <Group label={T('شكوى جديدة')} heading>
            <label className="em-field"><span className="em-field-label">{T('مين')}</span>
                <input className="em-input" value={who} onChange={(e) => setWho(e.target.value)} placeholder={T('اسم الطالب أو ولي الأمر')} />
            </label>
            <label className="em-field"><span className="em-field-label">{T('الشكوى')}</span>
                <textarea className="em-input" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            <FileButton variant="primary" disabled={!who.trim() && !text.trim()} onClick={add}>{T('سجّل الشكوى')}</FileButton>
        </Group>
    </div>;
}
