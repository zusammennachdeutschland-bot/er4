// الواجبات: بورتال الطلبة. كل طالب له كود من ٦ حروف، والواجب لعبة منشورة، والنتيجة بترجع هنا.
import { dnS } from './latin';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Caption, FileButton, Group, Header, Ic } from './kit';
import { T, Tf, digits } from './i18n';
import { publishGame } from './games/api';
import { isNative } from './native';
import { LocalNotifications } from '@capacitor/local-notifications';

const PORTAL = 'https://er4-portal.er4-mgr.workers.dev';
const KEY = 'er4.portal.key';

type PStudent = { id: string; name: string; en?: string; phone?: string; parentPhone?: string; groupId: string };
type PGroup = { id: string; name: string };
type State = {
    students: { sid: string; first: string; code: string }[];
    assignments: { id: string; game: string; title: string; due: string | null; created_at: number; sids: string[] }[];
    results: { sid: string; asg: string | null; game: string; stars: number; correct: number; total: number; at: number }[];
};

function teacherKey(): string {
    let k = '';
    try { k = localStorage.getItem(KEY) ?? ''; } catch { /* ignore */ }
    if (!/^[a-f0-9]{32}$/.test(k)) {
        k = Array.from(crypto.getRandomValues(new Uint8Array(16))).map((b) => b.toString(16).padStart(2, '0')).join('');
        try { localStorage.setItem(KEY, k); } catch { /* ignore */ }
    }
    return k;
}
async function api<R>(path: string, body?: unknown): Promise<R> {
    const r = await fetch(PORTAL + '/api/portal/t/' + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { authorization: 'Bearer ' + teacherKey(), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!r.ok) throw new Error(String(r.status));
    return (await r.json()) as R;
}
// التقرير بيتحفظ في البرنامج، وبيتبعت للبورتال على طول عشان الطالب يشوفه، واللعبة اللي في التقرير بتتبعتله فورًا بمهلة أسبوع.
/** مسح طالب من البورتال: الكود/اللينك بتاعه يتوقف وواجباته تتشال من صفحته. */
export async function revokePortalStudent(sid: string): Promise<void> {
    try { await api('revoke', { sid }); } catch { /* مفيش نت: البورتال هيفضل زي ما هو */ }
}
export async function pushReport(st: { id: string; name: string }, date: string, text: string, games: { title: string; link: string }[]): Promise<void> {
    let k = '';
    try { k = localStorage.getItem(KEY) ?? ''; } catch { return; }
    if (!/^[a-f0-9]{32}$/.test(k)) return;
    const H = { authorization: 'Bearer ' + k, 'content-type': 'application/json' };
    const due = new Date(new Date(date + 'T00:00:00').getTime() + 7 * 86400000).toISOString().slice(0, 10);
    try {
        await fetch(PORTAL + '/api/portal/t/report', { method: 'POST', headers: H, body: JSON.stringify({ sid: st.id, date, text }) });
        for (const g of games) {
            const game = gameId(g.link);
            if (!game) continue;
            await fetch(PORTAL + '/api/portal/t/assign', { method: 'POST', headers: H, body: JSON.stringify({ game, title: g.title || 'Game', due, students: [{ sid: st.id, first: firstName(st.name) }] }) });
        }
    } catch { /* ignore */ }
}
const firstName = (n: string) => n.trim().split(/\s+/)[0] || n;
const users = (raw?: string) => (raw || '').split('/').map((x) => x.trim()).filter((x) => /^@?[a-zA-Z][a-zA-Z0-9._]{2,34}$/.test(x)).map((x) => x.replace(/^@/, ''));
// تقارير الحصص المحفوظة في البرنامج (نفس مفتاح التخزين اللي في شاشة التقرير).
const DRAFTS_KEY = 'er4.reports.v1';
type OldDraft = { studentId?: string; date?: string; covered?: string; nextHw?: string; prevHw?: string; perf?: string };
function loadDrafts(): Record<string, OldDraft> {
    try { const v = JSON.parse(localStorage.getItem(DRAFTS_KEY) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, OldDraft> : {}; } catch { return {}; }
}
/** نص التقرير القديم من الحقول المحفوظة. */
function oldText(d: OldDraft): string {
    const L: string[] = [];
    if (d.covered && d.covered.trim()) L.push('📖 اللي اتشرح في الحصة:', d.covered.trim(), '');
    if (d.nextHw && d.nextHw.trim()) L.push('📝 الواجب المطلوب:', d.nextHw.trim(), '');
    if (d.prevHw && d.prevHw.trim()) L.push('📋 حل الواجب السابق:', d.prevHw.trim(), '');
    if (d.perf && d.perf.trim()) L.push('🌟 المستوى والأداء:', d.perf.trim());
    return L.join('\n').trim();
}
const gameId = (u: string) => /\/p\/([a-z0-9]{10})(?:[/?#]|$)/.exec(u)?.[1] ?? /\/g\/([a-z][a-z0-9]{2,23})(?:[/?#]|$)/.exec(u)?.[1] ?? '';
// رقم واتساب لازم يطلع بالكود الدولي. الأرقام المصرية المحلية (01xxxxxxxxx) بتتحوّل لـ +20،
// وأي رقم جاي بكود دولة (0020… أو 20…) بيفضل زي ما هو.
export function intlNum(raw: string): string {
    let d = (raw || '').replace(/[^0-9]/g, '');
    if (!d) return '';
    if (d.startsWith('00')) d = d.slice(2);
    if (d.startsWith('20') && d.length >= 11) return d;
    if (d.length === 11 && d.startsWith('01')) return '20' + d.slice(1);
    if (d.length === 10 && d.startsWith('1')) return '20' + d;
    return d;
}
const nums = (raw?: string) => (raw ?? '').split('/').map((p) => intlNum(p)).filter(Boolean);

type Pick = { key: string; title: string; pub: string };
// كل الألعاب اللي بناها في «الألعاب»: اللي اتنشرت واللي لسه، بأسمائها زي ما هي هناك.
function gameLibrary(): Pick[] {
    const out: Pick[] = [];
    const seen = new Set<string>();
    const push = (id: string, title: unknown, pub: unknown) => {
        const p = typeof pub === 'string' && /^[a-z0-9]{10}$/.test(pub) ? pub : '';
        const key = p ? 'p:' + p : 'd:' + id;
        if (seen.has(key)) return;
        seen.add(key);
        out.push({ key, title: typeof title === 'string' ? title.trim() : '', pub: p });
    };
    try { for (const g of JSON.parse(localStorage.getItem('er4.spielen.drafts') || '[]') as { id?: string; title?: string; pub?: string }[]) if (g && typeof g.id === 'string') push(g.id, g.title, g.pub); } catch { /* ignore */ }
    try { for (const g of JSON.parse(localStorage.getItem('er4.spielen.published') || '[]') as { pub?: string; title?: string }[]) if (g && typeof g.pub === 'string') push(g.pub, g.title, g.pub); } catch { /* ignore */ }
    return out;
}

export function PortalPage({ students, groups, focus }: { students: PStudent[]; groups: PGroup[]; focus?: string }) {
    const [st, setSt] = useState<State | null>(null);
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    const [copied, setCopied] = useState('');
    const [plinks, setPlinks] = useState<Record<string, string>>({});
    const [sent, setSent] = useState('');
    const [lib, setLib] = useState<Pick[]>(gameLibrary);
    const [pick, setPick] = useState('');
    const [link, setLink] = useState('');
    const [title, setTitle] = useState('');
    const [due, setDue] = useState('');
    const [gSel, setGSel] = useState<string[]>(focus && groups.some((g) => g.id === focus) ? [focus] : []);
    const [sSel, setSSel] = useState<string[]>([]);
    // كل مجموعة طلبة تبدأ مقفولة، وهو اللي يفتحها.
    const [openG, setOpenG] = useState<Record<string, boolean>>({});

    const load = useCallback(() => { api<State>('state').then((s) => { setSt(s); setErr(''); }).catch(() => setErr(T('مفيش نت'))); }, []);
    useEffect(() => { load(); }, [load]);

    const picked = lib.find((p) => p.key === pick) ?? null;
    const chosen = gameId(link) || picked?.pub || '';
    const chosenTitle = title.trim() || picked?.title || 'Game';
    const needPublish = !!picked && !picked.pub;
    const targets = useMemo(() => {
        const ids = new Set<string>(sSel);
        for (const g of gSel) for (const s of students) if (s.groupId === g) ids.add(s.id);
        return students.filter((s) => ids.has(s.id));
    }, [gSel, sSel, students]);
    const toggle = (arr: string[], set: (v: string[]) => void, id: string) => set(arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);

    const send = async () => {
        if (!chosen || !targets.length) return;
        setBusy(true);
        try {
            await api('assign', { game: chosen, title: chosenTitle, due: due || undefined, students: targets.map((s) => ({ sid: s.id, first: firstName(s.name) })) });
            setLink(''); setTitle(''); setDue(''); setGSel([]); setSSel([]); setPick('');
            load();
        } catch { setErr(T('مفيش نت')); }
        setBusy(false);
    };
    const publishPicked = async () => {
        if (!picked || picked.pub) return;
        const id = picked.key.slice(2);
        let drafts: { id: string; title?: string; content?: unknown; pub?: string }[] = [];
        try { drafts = JSON.parse(localStorage.getItem('er4.spielen.drafts') || '[]'); } catch { drafts = []; }
        const d = drafts.find((x) => x.id === id);
        if (!d) return;
        setBusy(true);
        try {
            const pub = await publishGame(d.title || 'Spiel', d.content);
            const next = drafts.map((x) => (x.id === id ? { ...x, pub } : x));
            try { localStorage.setItem('er4.spielen.drafts', JSON.stringify(next)); } catch { /* ignore */ }
            setLib(gameLibrary());
            setPick('p:' + pub);
        } catch { setErr(T('مفيش نت')); }
        setBusy(false);
    };
    // التقارير القديمة: بتبعت للبورتال مرة واحدة، ولو اتبعتت تاني بتتحدّث مش بتتكرر.
    const sendOld = async () => {
        if (!st) return;
        const drafts = loadDrafts();
        const jobs: { sid: string; date: string; text: string; first: string }[] = [];
        for (const d of Object.values(drafts)) {
            if (!d || !d.studentId || !d.date) continue;
            const stu = students.find((x) => x.id === d.studentId);
            if (!stu) continue;
            const text = oldText(d);
            if (!text) continue;
            jobs.push({ sid: stu.id, date: d.date, text: text.slice(0, 3900), first: firstName(stu.name) });
        }
        if (!jobs.length) { setSent(''); setErr(T('مفيش تقارير قديمة')); return; }
        if (!window.confirm(Tf('هيبعت {v0} تقارير قديمة للبورتال؟', { v0: jobs.length }))) return;
        setBusy(true); setErr(''); setSent('');
        let ok = 0, bad = 0;
        for (const j of jobs.slice(0, 400)) {
            try {
                if (!codeOf(j.sid)) await api('student', { sid: j.sid, first: j.first });
                await api('report', { sid: j.sid, date: j.date, text: j.text, bulk: true });
                ok++;
            } catch { bad++; }
        }
        setBusy(false);
        setSent(Tf('اتبعت {v0} تقارير قديمة', { v0: ok }) + (bad ? ' · ' + Tf('فشل {v0}', { v0: bad }) : ''));
        load();
    };
    const codeOf = (sid: string) => st?.students.find((x) => x.sid === sid)?.code ?? '';
    const ensureCode = async (s: PStudent, regen = false) => {
        try { await api('student', { sid: s.id, first: firstName(s.name), regen }); load(); } catch { setErr(T('مفيش نت')); }
    };
    // الكود بيتطبع واللينك بنفس الحالة بالظبط (كابيتال دايمًا) عشان ميتعارضوش أبدًا.
    const up = (code: string) => String(code || '').trim().toUpperCase();
    // رسالة جاهزة لكل ولي أمر: نفس الكلام اللي عماد موافق عليه، وبالكود واللينك بتاع الطالب مكان سطر «قولي وأبعتهولك».
    // رسايل أولياء الأمور بتفضل عربي في كل اللغات (زي رسايل التقارير) — مش جزء من واجهة البرنامج.
    const msg = (code: string, name = '') => [
        'السلام عليكم، صباح الخير لحضرتك 😊❤️',
        'بقى فيه بورتال للواجبات، تقدر حضرتك تتابع منه واجبات ابنك أول بأول.',
        'كل طالب له كود خاص بيه، بيدخل بيه ويشوف الواجب المطلوب منه.',
        `${name ? `كود ${name}` : 'الكود'}: ${up(code)}`,
        `اللينك: ${PORTAL}/portal?c=${up(code)}`,
        'يوم سعيد لحضرتك 😄',
    ].join('\n');
    const linkOf = (code: string) => `${PORTAL}/portal?c=${up(code)}`;
    const copyLink = async (code: string, sid: string, name: string) => {
        const text = msg(code, name);
        let ok = false;
        try { await navigator.clipboard.writeText(text); ok = true; } catch { ok = false; }
        if (!ok) {
            try {
                const ta = document.createElement('textarea');
                ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
                document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
                ok = document.execCommand('copy');
                document.body.removeChild(ta);
            } catch { ok = false; }
        }
        if (ok) { setCopied(sid); window.setTimeout(() => setCopied(''), 1800); } else setErr(T('مفيش نسخ'));
    };
    // لينك صفحة الطالب على البورتال (توكن طويل) — ده اللي بيفتح فعلًا. الكود القديم اتقفل خلاص.
    const portalLinkOf = async (sid: string, name: string) => {
        const r = await api<{ token?: string }>('token', { sid, name });
        return r.token ? `${PORTAL}/s/${r.token}` : '';
    };
    const msgLink = (link: string, name = '') => [
        'السلام عليكم، صباح الخير لحضرتك 😊❤️',
        'بقى فيه بورتال للواجبات، تقدر حضرتك تتابع منه واجبات ابنك أول بأول.',
        `${name ? `صفحة ${name}` : 'صفحة الطالب'} على البورتال: ${link}`,
        'يوم سعيد لحضرتك 😄',
    ].join('\n');
    const copyText = async (text: string, sid: string) => {
        let ok = false;
        try { await navigator.clipboard.writeText(text); ok = true; } catch { ok = false; }
        if (!ok) {
            try {
                const ta = document.createElement('textarea');
                ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
                document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
                ok = document.execCommand('copy');
                document.body.removeChild(ta);
            } catch { ok = false; }
        }
        if (ok) { setCopied(sid); window.setTimeout(() => setCopied(''), 1800); } else setErr(T('مفيش نسخ'));
    };
    const nameOf = (sid: string) => students.find((s) => s.id === sid)?.name ?? st?.students.find((x) => x.sid === sid)?.first ?? sid;
    // بنجيب لينك كل طالب مرة واحدة أول ما القايمة تتحمّل، عشان اللينكات تبان على طول من غير دوس.
    useEffect(() => {
        if (!st || !students.length) return;
        let alive = true;
        void (async () => {
            for (const s of students) {
                if (!alive) return;
                try {
                    const l = await portalLinkOf(s.id, dnS(s));
                    if (!alive) return;
                    if (l) setPlinks((m) => (m[s.id] ? m : { ...m, [s.id]: l }));
                } catch { return; }
            }
        })();
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [st, students.length]);

    // إشعار لما طالب يخلّص واجب: مرة واحدة لكل نتيجة جديدة.
    useEffect(() => {
        if (!st || !isNative) return;
        let seen: { last?: number } = {};
        try { seen = JSON.parse(localStorage.getItem('er4.portal.seen') ?? '{}') as { last?: number }; } catch { seen = {}; }
        const last = seen.last ?? 0;
        const fresh = last === 0 ? [] : st.results.filter((r) => r.at > last);
        const maxAt = st.results.reduce((m, r) => Math.max(m, r.at), last);
        if (fresh.length) {
            void (async () => {
                try {
                    const perm = await LocalNotifications.checkPermissions();
                    if (perm.display !== 'granted') return;
                    await LocalNotifications.schedule({ notifications: fresh.slice(0, 6).map((r, i) => ({ id: 8993000 + i, title: `✅ ${nameOf(r.sid)}`, body: T('خلّص الواجب'), schedule: { at: new Date(Date.now() + 2000 + i * 800) }, smallIcon: 'ic_stat_notify' })) });
                } catch { /* ignore */ }
            })();
        }
        seen.last = maxAt;
        try { localStorage.setItem('er4.portal.seen', JSON.stringify(seen)); } catch { /* ignore */ }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [st]);

    return <div className="pt-page">
        <Header title={T('الواجبات')} />
        {err ? <p className="pt-err">{err}</p> : null}

        <a className="em-setrow em-setrow-link" href="#/meeting">
            <span className="em-setrow-label">{T('المكالمة')}</span>
            <span className="em-setrow-side">{T('ميتينج الآن ولينك لكل طالب')}<span aria-hidden="true">‹</span></span>
        </a>

        <Group label={T('واجب جديد')} heading fold>
            <div className="pt-field">
                <span className="pt-lbl">{T('اللعبة')}</span>
                {lib.length ? <select className="em-input" value={pick} onChange={(e) => { setPick(e.target.value); setLink(''); }}>
                    <option value="">{T('اختار لعبة')}</option>
                    {lib.map((p) => <option key={p.key} value={p.key}>{p.title || T('لعبة بدون اسم')}</option>)}
                </select> : <Caption>{T('مفيش ألعاب منشورة لسه')}</Caption>}
            </div>
            {needPublish ? <FileButton variant="ghost" disabled={busy} onClick={() => void publishPicked()}>{T('انشر اللعبة')}</FileButton> : null}
            <div className="pt-field">
                <span className="pt-lbl">{T('أو لينك اللعبة')}</span>
                <input className="em-input" dir="ltr" value={link} placeholder="https://…/p/…" onChange={(e) => { setLink(e.target.value); setPick(''); }} />
            </div>
            <div className="pt-field">
                <span className="pt-lbl">{T('عنوان الواجب')}</span>
                <input className="em-input" value={title} placeholder={T('العنوان')} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="pt-field">
                <span className="pt-lbl">{T('آخر ميعاد')}</span>
                <input className="em-input" dir="ltr" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            </div>

            <div className="pt-sec">
                <div className="pt-sec-h"><span>{T('المجموعات')}</span>{gSel.length ? <span className="pt-sec-n">{digits(gSel.length)}</span> : null}</div>
                <div className="pt-chips">
                    {groups.filter((g) => students.some((s) => s.groupId === g.id)).map((g) => <button key={g.id} type="button" aria-pressed={gSel.includes(g.id)} className={'pt-chip' + (gSel.includes(g.id) ? ' on' : '')} onClick={() => toggle(gSel, setGSel, g.id)}>{g.name}</button>)}
                </div>
            </div>

            <div className="pt-sec">
                <div className="pt-sec-h"><span>{T('الطلبة')}</span>{sSel.length ? <span className="pt-sec-n">{digits(sSel.length)}</span> : null}</div>
                {groups.filter((g) => students.some((s) => s.groupId === g.id)).map((g) => {
                    const list = students.filter((s) => s.groupId === g.id);
                    const picked = list.filter((s) => sSel.includes(s.id)).length;
                    const op = !!openG[g.id];
                    return <div key={g.id} className={'pt-sgrp' + (op ? ' is-open' : '')}>
                        <button type="button" className="pt-sgrp-h" aria-expanded={op} onClick={() => setOpenG((prev) => ({ ...prev, [g.id]: !op }))}>
                            <span>{g.name}</span>
                            <span className="pt-sgrp-meta">{picked ? digits(picked) + '/' + digits(list.length) : digits(list.length)}<span className="pt-sgrp-chev" aria-hidden="true">▾</span></span>
                        </button>
                        {op ? <div className="pt-chips">
                            {list.map((s) => <button key={s.id} type="button" aria-pressed={sSel.includes(s.id)} className={'pt-chip' + (sSel.includes(s.id) ? ' on' : '')} onClick={() => toggle(sSel, setSSel, s.id)}>{dnS(s)}</button>)}
                        </div> : null}
                    </div>;
                })}
                {students.some((s) => !groups.some((g) => g.id === s.groupId)) ? (() => {
                    const list = students.filter((s) => !groups.some((g) => g.id === s.groupId));
                    const picked = list.filter((s) => sSel.includes(s.id)).length;
                    const op = !!openG.__none;
                    return <div className={'pt-sgrp' + (op ? ' is-open' : '')}>
                        <button type="button" className="pt-sgrp-h" aria-expanded={op} onClick={() => setOpenG((prev) => ({ ...prev, __none: !op }))}>
                            <span>{T('بدون مجموعة')}</span>
                            <span className="pt-sgrp-meta">{picked ? digits(picked) + '/' + digits(list.length) : digits(list.length)}<span className="pt-sgrp-chev" aria-hidden="true">▾</span></span>
                        </button>
                        {op ? <div className="pt-chips">
                            {list.map((s) => <button key={s.id} type="button" aria-pressed={sSel.includes(s.id)} className={'pt-chip' + (sSel.includes(s.id) ? ' on' : '')} onClick={() => toggle(sSel, setSSel, s.id)}>{dnS(s)}</button>)}
                        </div> : null}
                    </div>;
                })() : null}
            </div>

            <FileButton variant="primary" disabled={busy || !chosen || !targets.length} onClick={() => void send()}>{T('ابعت للبورتال')}{targets.length ? ` (${targets.length})` : ''}</FileButton>
        </Group>

        {st && st.assignments.length ? <Group label={T('الواجبات المبعوتة')} heading fold>
            {st.assignments.map((a) => {
                const res = (sid: string) => st.results.find((r) => r.asg === a.id && r.sid === sid);
                const done = a.sids.filter((s) => res(s)).length;
                return <div key={a.id} className="pt-asg">
                    <div className="pt-asg-h"><b>{a.title}</b><span dir="ltr">{done}/{a.sids.length}</span></div>
                    <div className="pt-row"><span className="pt-due">{T('المهلة')}</span>
                        <input className="em-input pt-datein" dir="ltr" type="date" value={a.due ?? ''} onChange={(e) => { const v = e.target.value; void api('due', { id: a.id, due: v }).then(load).catch(() => setErr(T('مفيش نت'))); }} />
                    </div>
                    {a.sids.map((sid) => { const r = res(sid); return <div key={sid} className="pt-row"><span>{nameOf(sid)}</span><span dir="ltr">{r ? `${'★'.repeat(r.stars)} ${r.correct}/${r.total}` : '—'}</span></div>; })}
                    <FileButton variant="ghost" onClick={() => { if (window.confirm(T('تحذف الواجب؟'))) void api('unassign', { id: a.id }).then(load); }}>{T('احذف')}</FileButton>
                </div>;
            })}
        </Group> : null}

        <Group label={T('لينكات الطلبة')} heading fold>
            {students.map((s) => {
                const link = plinks[s.id] ?? '';
                const text = link ? msgLink(link, dnS(s)) : '';
                const ph = nums(s.parentPhone).length ? nums(s.parentPhone) : nums(s.phone);
                const us = users(s.parentPhone).length ? users(s.parentPhone) : users(s.phone);
                const grab = async (rotate = false) => {
                    try {
                        if (rotate) {
                            const r = await api<{ token?: string }>('token', { sid: s.id, name: dnS(s), rotate: true });
                            if (r.token) { const l = `${PORTAL}/s/${r.token}`; setPlinks((m) => ({ ...m, [s.id]: l })); await copyText(msgLink(l, dnS(s)), s.id); }
                            return;
                        }
                        const l = await portalLinkOf(s.id, dnS(s));
                        if (l) setPlinks((m) => ({ ...m, [s.id]: l }));
                    } catch { setErr(T('مفيش نت')); }
                };
                return <div key={s.id} className="pt-row pt-code">
                    <span>{dnS(s)}</span>
                    {link ? <span className="pt-c" dir="ltr">{T('لينك')}</span> : <button type="button" className="pt-chip" onClick={() => void grab()}><Ic n="plus" s={16} />{T('لينك')}</button>}
                    {link ? <button type="button" className="pt-chip" onClick={() => void copyText(text, s.id)}>{copied === s.id ? T('اتنسخ ✅') : T('نسخ')}</button> : null}
                    {link && ph.length === 1 ? <a className="pt-chip" href={`https://wa.me/${ph[0]}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><Ic n="chat" s={16} />{T('ابعت')}</a> : null}
                    {link && ph.length === 0 && us.length ? <a className="pt-chip" href={'https://api.whatsapp.com/send?text=' + encodeURIComponent(text + '\n@' + us[0])} target="_blank" rel="noreferrer"><Ic n="chat" s={16} /><bdi dir="ltr">@{us[0]}</bdi></a> : null}
                    {link ? <button type="button" className="pt-chip" onClick={() => { if (window.confirm(T('لينك جديد؟'))) void grab(true); }}>↻</button> : null}
                </div>;
            })}
        </Group>
    </div>;
}

// كارت الرئيسية: الواجبات اللي لسه مستنية حد يخلصها.
export function HomeHomeworkCard() {
    const [n, setN] = useState(0);
    useEffect(() => {
        let alive = true;
        api<State>('state').then((s) => {
            if (!alive) return;
            const d = new Date();
            const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            const done = new Set((s.results ?? []).filter((r) => r.asg).map((r) => r.asg + '|' + r.sid));
            const pending = (s.assignments ?? []).filter((a) => (!a.due || a.due >= today) && (a.sids ?? []).some((sid) => !done.has(a.id + '|' + sid)));
            setN(pending.length);
        }).catch(() => { /* مفيش نت: مفيش كارت */ });
        return () => { alive = false; };
    }, []);
    if (!n) return null;
    return <a className="fd-home" href="#/portal"><span className="fd-hw"><Ic n="doc" s={20} /><b>{digits(n)}</b>{T('واجبات مستنية')}</span></a>;
}

// لينك صفحة الطالب على البوابة: توكن طويل بدل الكود، والدخول بيه على طول من غير أي كود.
// دايمًا على دومين البوابة، مش على أصل التطبيق.
export async function studentPortalLink(st: { id: string; name: string }): Promise<string> {
    const s = await api<State>('state');
    const mine = s.students.find((x) => x.sid === st.id);
    // لو البوابة فاضية خالص والطالب مش موجود، يبقى المفتاح مش بتاع نفس الحساب — مش بنعمل حساب جديد بالغلط.
    if (!mine && !s.students.length) return '';
    const r = await api<{ token?: string }>('token', { sid: st.id, name: st.name });
    return r.token ? `${PORTAL}/s/${r.token}` : '';
}

/** لينك جديد للطالب: القديم يتوقف على طول (اللي اتبعت لأي حد مابيفتحش بيانات بعد كده). */
export async function rotatePortalLink(st: { id: string; name: string }): Promise<string> {
    const r = await api<{ token?: string }>('token', { sid: st.id, name: st.name, rotate: true });
    return r.token ? `${PORTAL}/s/${r.token}` : '';
}
