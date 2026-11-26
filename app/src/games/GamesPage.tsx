import { BRAND_PHONE } from '../brand';
// spielen inside er4: offline game creator + local play (solo and two-team), online publish/results.
// Offline: create, edit, save, play, team mode — all local on the device.
// Online only (labeled in the UI): teacher login, publishing a game (creates the student link),
// viewing/deleting student results. No cloud sync is implied: a draft publishes only when he taps نشر.
import { useEffect, useMemo, useState } from 'react';
import { Creator, EMPTY, buildPlan, clean } from './creator';
import type { Custom } from './creator';
import { LS } from './data';
import { AudioBanner, End, Game, UI, customLesson, hooks } from './runtime';
import * as api from './api';
import { Ic } from '../kit';
const E = (c: string) => <img className="em-ico em-ico-inline" src={'icons/' + c + '.png'} alt="" />;
import { T, getLang } from '../i18n';
import './style.css';

const DRAFTS_KEY = 'er4.spielen.drafts';

export type Draft = { id: string; title: string; content: Custom; updated: number; pub?: string };

const loadDrafts = (): Draft[] => {
    try { return JSON.parse(localStorage.getItem(DRAFTS_KEY) || '[]') as Draft[]; } catch { return []; }
};
const saveDrafts = (d: Draft[]) => {
    try { localStorage.setItem(DRAFTS_KEY, JSON.stringify(d)); } catch { /* storage full — non-fatal */ }
};

type Outcome = { won: boolean; xp: number; missed: { k: string; de?: string }[]; stars: number };

// Team mode: ported from the spielen site, fed from a local draft instead of the network.
type Shot = { n: number; ok: boolean };
type Card = { kind: 'word' | 'odd' | 'sent'; show: string; answer: string };
const shuf = <T,>(a: T[]): T[] => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
function buildCards(c: Custom): Card[] {
    const w: Card[] = c.words.map(x => ({ kind: 'word', show: x.mean, answer: x.de }));
    const o: Card[] = c.odd.map(q => ({ kind: 'odd', show: shuf(q.w).join('  ·  '), answer: q.w[q.o] }));
    const t: Card[] = c.sents.split('\n').filter(Boolean).map(x => ({ kind: 'sent', show: shuf(x.split(' ')).join('  ·  '), answer: x }));
    return shuf([...shuf(w).slice(0, 8), ...o.slice(0, 2), ...t.slice(0, 2)]);
}
function Pitch({ goals, shot, label, msg }: { goals: number; shot: Shot; label?: string; msg?: string }) {
    return <div className="dg-pitch">
        <svg viewBox="0 0 300 100" aria-hidden="true">
            <rect width="300" height="100" fill="#2f9e44" /><path d="M0 70H300" stroke="#fff" strokeOpacity=".5" />
            <path d="M232 30V84M286 30V84M232 30H286" stroke="#fff" strokeWidth="4" fill="none" /><path d="M236 34H282M236 46H282M236 58H282M236 70H282M248 30V84M260 30V84M272 30V84" stroke="#fff" strokeOpacity=".35" />
            <g className={'dg-keeper' + (shot.n && !shot.ok ? ' is-save' : '')} key={'k' + shot.n}><rect x="251" y="48" width="16" height="30" rx="6" fill="#ffd43b" /><circle cx="259" cy="43" r="7" fill="#f1c27d" /></g>
            <g key={shot.n} className={'dg-ball' + (shot.n ? (shot.ok ? ' is-goal' : ' is-miss') : '')}><circle cx="30" cy="80" r="9" fill="#fff" stroke="#111" strokeWidth="2" /><path d="M30 74l5 4-2 6h-6l-2-6z" fill="#111" /></g>
        </svg>
        <div className="dg-pscore" role="status" aria-live="polite"><b>{label || T('أهداف')}: {goals}</b><span>{msg !== undefined ? msg : shot.n ? (shot.ok ? T('جووون!') : T('الحارس صدّها')) : T('جاوب عشان تسدّد!')}</span></div>
    </div>;
}

function TeamPlay({ content, onBack }: { content: Custom; onBack: () => void }) {
    const [names, setNames] = useState<[string, string]>(['', '']);
    const [cards, setCards] = useState<Card[] | null>(null);
    const [i, setI] = useState(0); const [show, setShow] = useState(false);
    const [pts, setPts] = useState<[number, number]>([0, 0]); const [shot, setShot] = useState<Shot>({ n: 0, ok: false });
    const nm = (k: 0 | 1) => names[k].trim() || (k ? T('الفريق ب') : T('الفريق أ'));
    const turn = (i % 2) as 0 | 1;
    const mark = (ok: boolean) => { if (ok) setPts(p => (turn ? [p[0], p[1] + 1] : [p[0] + 1, p[1]])); setShot(x => ({ n: x.n + 1, ok })); setShow(false); setI(i + 1); };
    const over = !!cards && i >= cards.length;
    const card = cards && !over ? cards[i] : null;
    if (!cards) return <main className="dg-main">
        <h1 className="dg-h1">{T('لعب فريقين ⚽')}</h1>
        <p className="dg-hint">{T('المدرس بيقرأ الكارت، فريق بيجاوب، وبعدين تضغط جون أو ضاع. النقط بتفضل على الشاشة دي بس، ومفيش أسماء طلبة ولا نتايج بتتسجل.')}</p>
        {[0, 1].map(k => <input key={k} className="dg-type" dir="auto" maxLength={20} placeholder={k ? T('الفريق ب') : T('الفريق أ')} aria-label={k ? T('الفريق ب') : T('الفريق أ')} value={names[k]} onChange={e => setNames(k ? [names[0], e.target.value] : [e.target.value, names[1]])} />)}
        <button type="button" className="dg-cta" onClick={() => { setCards(buildCards(content)); setI(0); setPts([0, 0]); setShot({ n: 0, ok: false }); setShow(false); }}>{T('⚽ ابدأ')}</button>
        <button type="button" className="dg-link" onClick={onBack}>{T('رجوع')}</button>
    </main>;
    return <main className="dg-main dg-team">
        <div className="dg-tscore"><span className={!over && turn === 0 ? 'is-on' : ''}>{nm(0)}<b>{pts[0]}</b></span><span className={!over && turn === 1 ? 'is-on' : ''}>{nm(1)}<b>{pts[1]}</b></span></div>
        <Pitch goals={pts[0] + pts[1]} shot={shot} label={T('أهداف')} msg={over ? '' : undefined} />
        {card && <>
            <p className="dg-hint">{T('الدور:')}<b>{nm(turn)}</b> · {i + 1} من {cards.length}</p>
            <div className="dg-tcard"><small>{card.kind === 'word' ? T('قولها بالألماني:') : card.kind === 'odd' ? 'Was passt hier nicht؟' : T('رتّب الكلمات:')}</small><b dir="auto">{card.show}</b>{show && <em dir="ltr">{card.answer}</em>}</div>
            {!show ? <button type="button" className="dg-cta" onClick={() => setShow(true)}>{T('أظهر الإجابة')}</button>
                : <div className="dg-trow"><button type="button" className="dg-cta" onClick={() => mark(true)}>{T('⚽ جون')}</button><button type="button" className="dg-ghost" onClick={() => mark(false)}>{T('✗ ضاع')}</button></div>}
        </>}
        {!over && <button type="button" className="dg-link" onClick={onBack}>{T('إنهاء اللعب')}</button>}
        {over && <>
            <h1 className="dg-h1">{pts[0] === pts[1] ? T('تعادل') : nm(pts[0] > pts[1] ? 0 : 1) + T(' كسب')}</h1>
            <p className="dg-sub">{nm(0)} {pts[0]} : {pts[1]} {nm(1)}</p>
            <button type="button" className="dg-cta" onClick={() => setCards(null)}>{T('العب تاني')}</button>
            <button type="button" className="dg-link" onClick={onBack}>{T('رجوع للألعاب')}</button>
        </>}
    </main>;
}

function useOnline(): boolean {
    const [on, setOn] = useState(() => navigator.onLine);
    useEffect(() => {
        const a = () => setOn(true), b = () => setOn(false);
        window.addEventListener('online', a); window.addEventListener('offline', b);
        return () => { window.removeEventListener('online', a); window.removeEventListener('offline', b); };
    }, []);
    return on;
}

const waShare = (text: string) => 'https://wa.me/?text=' + encodeURIComponent(text);

// الألعاب الجاهزة على موقع spielen (صفحات ثابتة على السيرفر، مش في قاعدة الألعاب المنشورة) — زي قسم «ألعاب جاهزة من صورك» في صفحة المدرس على النت.
const READY_GAMES: { id: string; title: string; sub: string; icon: string }[] = [
    { id: 'konjugation', title: T('ماتش ضربات الجزاء — تصريف الأفعال'), sub: T('تصريف الأفعال الأساسية، فردي أو فريقين'), icon: '⚽' },
    { id: 'woerter', title: T('سباق الكلمات — Wörter'), sub: T('٩ مواضيع أو «Alle Themen» على الكل، حرف ناقص واختيار المعنى'), icon: '⭐' },
];

export function GamesPage() {
    const rl = (getLang() === 'ar' ? 'ar' : 'en') as 'ar' | 'en';
    const t = (k: string) => (UI[k] ? UI[k][rl] : k);
    const online = useOnline();
    const [drafts, setDrafts] = useState<Draft[]>(loadDrafts);
    const [view, setView] = useState<'home' | 'create' | 'play' | 'end' | 'team' | 'pub'>('home');
    const [editing, setEditing] = useState<Draft | null>(null);
    const [title, setTitle] = useState('');
    const [work, setWork] = useState<Custom>(EMPTY);
    const [outcome, setOutcome] = useState<Outcome>({ won: true, xp: 0, missed: [], stars: 0 });
    const [msg, setMsg] = useState('');

    // online teacher state
    const [pw, setPw] = useState('');
    const [authTick, setAuthTick] = useState(0);
    const [pubList, setPubList] = useState<api.GameRow[] | null>(null);
    const [pubErr, setPubErr] = useState('');
    const [pubView, setPubView] = useState<{ id: string; title: string; results: api.ResRow[] } | null>(null);
    const [presetView, setPresetView] = useState<{ preset: string; title: string; results: api.PresetResRow[] } | null>(null);

    const authed = useMemo(() => !!api.getTok(), [authTick]);

    const persist = (list: Draft[]) => { setDrafts(list); saveDrafts(list); };
    const upsert = (content: Custom, t2: string): Draft => {
        const c = clean(content);
        const list = loadDrafts();
        const cur = editing && list.find(d => d.id === editing.id);
        const d: Draft = cur
            ? { ...cur, title: t2.trim() || cur.title, content: c, updated: Date.now() }
            : { id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title: t2.trim() || T('لعبة بدون اسم'), content: c, updated: Date.now() };
        const next = cur ? list.map(x => (x.id === d.id ? d : x)) : [d, ...list];
        persist(next);
        setEditing(d);
        return d;
    };
    const removeDraft = (id: string) => { persist(loadDrafts().filter(d => d.id !== id)); };

    const playContent = (c: Custom) => {
        hooks.onAnswer = undefined;
        LS.cur = customLesson(buildPlan(c));
        setView('play');
    };

    const doLogin = async () => {
        setPubErr('');
        const r = await api.login(pw);
        setPw('');
        if (r === 'ok') { setAuthTick(n => n + 1); void refreshPub(); }
        else setPubErr(r === 'locked' ? T('محاولات كتير. استنى ١٥ دقيقة.') : r === 'wrong' ? T('كلمة السر غلط.') : T('مفيش اتصال بالنت دلوقتي.'));
    };
    const refreshPub = async () => {
        setPubErr('');
        try {
            const games = await api.listGames();
            setPubList(games);
            // خزّن قائمة المنشورة محليًا — تقرير الحصة بيعرض منها كل الألعاب المنشورة (القديم والجديد) حتى أوفلاين.
            try { localStorage.setItem('er4.spielen.published', JSON.stringify(games.map((g) => ({ pub: g.id, title: g.title })))); } catch { /* storage full — non-fatal */ }
        }
        catch (e) { if (e instanceof api.AuthError) { setAuthTick(n => n + 1); setPubList(null); } else setPubErr(T('مفيش اتصال بالنت دلوقتي.')); }
    };
    useEffect(() => { if (authed && online) void refreshPub(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [authed, online]);

    const publish = async (d: Draft) => {
        setMsg('');
        try {
            const id = await api.publishGame(d.title, d.content);
            const list = loadDrafts().map(x => (x.id === d.id ? { ...x, pub: id } : x));
            persist(list);
            setEditing(list.find(x => x.id === d.id) || null);
            setAuthTick(n => n + 1);
            void refreshPub();
            setMsg(T('اتنشرت ✓ اللينك جاهز تحت.'));
        } catch (e) {
            setMsg(e instanceof api.AuthError ? T('سجّل دخول المدرس الأول من قسم المنشورة تحت.') : T('النشر محتاج نت. جرّب لما النت يرجع.'));
        }
    };

    const openPresetResults = async (preset: string, ttl: string) => {
        setPubErr('');
        try { setPresetView({ preset, title: ttl, results: await api.presetResults(preset) }); }
        catch (e) { setPubErr(e instanceof api.AuthError ? T('سجّل دخول المدرس الأول.') : T('مفيش اتصال بالنت دلوقتي.')); }
    };

    const openResults = async (id: string, ttl: string) => {
        setPubErr('');
        try { setPubView({ id, title: ttl, results: await api.gameResults(id) }); }
        catch (e) { setPubErr(e instanceof api.AuthError ? T('سجّل دخول المدرس الأول.') : T('مفيش اتصال بالنت دلوقتي.')); }
    };

    const brand = <footer className="dg-foot">spielen · Herr Emad Rashad · {BRAND_PHONE}</footer>;

    return <div className="dg-app em-games" dir={getLang() === 'ar' ? 'rtl' : 'ltr'} lang={getLang()}>
        <div className="dg-flag"><i /><i /><i /></div>
        <AudioBanner lang={rl} />

        {view === 'home' && pubView && <main className="dg-main">
<main className="dg-main">
                <h1 className="dg-h1">{pubView.title}</h1>
                <p className="dg-hint">{T('لينك الطلبة:')}</p>
                <div className="dg-type dg-link" dir="ltr" role="textbox" aria-readonly="true" tabIndex={0} onFocus={e => { const r = document.createRange(); r.selectNodeContents(e.currentTarget); const sel = window.getSelection(); sel?.removeAllRanges(); sel?.addRange(r); }} aria-label={T('لينك الطلبة')}>{api.studentLink(pubView.id)}</div>
                <p className="dg-hint">لينك لعب الفريقين (شاشة واحدة، ومفيش حاجة بتتسجل):</p>
                <div className="dg-type dg-link" dir="ltr" role="textbox" aria-readonly="true" tabIndex={0} onFocus={e => { const r = document.createRange(); r.selectNodeContents(e.currentTarget); const sel = window.getSelection(); sel?.removeAllRanges(); sel?.addRange(r); }} aria-label={T('لينك الفريقين')}>{api.teamLink(pubView.id)}</div>
                {pubView.results.length === 0 && <p className="dg-sub">{T('مفيش نتايج لسه. النتايج بتتحذف تلقائي بعد ٩٠ يوم.')}</p>}
                {pubView.results.map(r => <details key={r.id} className="dg-res"><summary><b>{r.name}</b> · {'★'.repeat(r.stars)}{'☆'.repeat(3 - r.stars)} · {r.correct}/{r.total}</summary>
                    <ul>{r.answers.map((a, i) => <li key={i} className={a.ok ? 'ok' : 'no'}><bdi dir="ltr">{a.q}</bdi> ← <bdi dir="ltr">{a.a || '·'}</bdi> {a.ok ? '✓' : '✗'}</li>)}</ul>
                    <small>{new Date(r.created_at).toLocaleString('ar-EG')}</small>
                    <button type="button" className="dg-link" onClick={async () => { if (confirm(T('تحذف النتيجة دي؟'))) { await api.deleteResult(r.id); setPubView({ ...pubView, results: pubView.results.filter(x => x.id !== r.id) }); } }}>{T('احذف')}</button></details>)}
                <button type="button" className="dg-link" onClick={() => { setPubView(null); void refreshPub(); }}>{T('رجوع')}</button>
            </main>
</main>}

{view === 'home' && !pubView && <main className="dg-main">
            <h1 className="dg-h1">🎮 spielen</h1>
            <p className="dg-sub">{T('ألعابك للطلبة: كلمات وتدريب عليها وحروف ناقصة وجمل. بتشتغل من غير نت، والنشر ووصول النتايج محتاجين نت.')}</p>
            <button type="button" className="dg-cta" onClick={() => { setEditing(null); setTitle(''); setWork(EMPTY); setMsg(''); setView('create'); }}>{T('＋ لعبة جديدة')}</button>

            {drafts.length === 0 && <p className="dg-hint">{T('مفيش ألعاب متسجلة على الموبايل لسه.')}</p>}
            {drafts.map(d => <div key={d.id} className="em-item em-game-row">
                <div className="em-item-main">
                    <strong>{d.title}</strong>
                    <span className="em-item-sub">{new Date(d.updated).toLocaleDateString('ar-EG')}{d.pub ? T(' · منشورة ✓') : T(' · مسودة على الموبايل')}</span>
                </div>
                <div className="em-game-actions">
                    <button type="button" className="em-ghost" onClick={() => playContent(d.content)}>{T('▶ العب')}</button>
                    <button type="button" className="em-ghost" onClick={() => { setWork(d.content); setView('team'); }}>{T('⚽ فريقين')}</button>
                    <button type="button" className="em-ghost" onClick={() => { setEditing(d); setTitle(d.title); setWork(d.content); setMsg(''); setView('create'); }}>{T('✏️ عدّل')}</button>
                    {d.pub
                        ? <a className="em-ghost em-wa" href={waShare('لعبة ألماني من Herr Emad: ' + api.studentLink(d.pub))} target="_blank" rel="noopener noreferrer"><Ic n="chat" s={15} />{T('ابعت اللينك')}</a>
                        : <button type="button" className="em-ghost" disabled={!online} title={online ? '' : T('محتاج نت')} onClick={() => { if (!authed) { setMsg(T('سجّل دخول المدرس من قسم المنشورة تحت الأول.')); } else void publish(d); }}><Ic n="link" s={15} />{T('نشر')}</button>}
                    <button type="button" className="em-ghost" onClick={() => { if (confirm(T('تحذف اللعبة من الموبايل؟'))) removeDraft(d.id); }}>🗑</button>
                </div>
            </div>)}
            {msg && <p className="dg-hint" role="status">{msg}</p>}

            <h2 className="dg-h2"><>{T('المنشورة والنتايج')}{E('1f310')}</></h2>
            {!online && <p className="dg-hint">{T('القسم ده محتاج نت — الدخول والنشر ووصول نتايج الطلبة بيتمّوا أونلاين بس.')}</p>}
            {online && !authed && <div className="em-item">
                <div className="em-item-main"><strong>{T('دخول المدرس')}</strong><span className="em-item-sub">{T('نفس كلمة سر صفحة spielen على النت. كلمة السر بتتبعت للسيرفر بس ومبتتحفظش على الموبايل.')}</span></div>
                <input className="dg-type" type="password" autoComplete="current-password" placeholder={T('كلمة سر المدرس')} aria-label={T('كلمة سر المدرس')} value={pw} onChange={e => setPw(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && pw) void doLogin(); }} />
                <button type="button" className="dg-cta" disabled={!pw} onClick={() => void doLogin()}>{T('دخول')}</button>
                {pubErr && <p className="dg-hint" role="alert">{pubErr}</p>}
            </div>}
            {online && authed && <div className="em-item">
                <div className="em-item-main"><strong>{T('ألعاب منشورة')}</strong><span className="em-item-sub">{T('النتايج بتتحذف تلقائي بعد ٩٠ يوم من السيرفر.')}</span></div>
                {pubList === null && <p className="dg-hint">{T('بيحمّل…')}</p>}
                {pubList && pubList.length === 0 && <p className="dg-hint">{T('مفيش ألعاب منشورة لسه.')}</p>}
                {pubErr && <p className="dg-hint" role="alert">{pubErr}</p>}
                {pubList && pubList.map(g => <div key={g.id} className="em-game-row">
                    <div className="em-item-main">
                        <strong>{g.title}</strong>
                        <span className="em-item-sub">{g.plays} نتيجة · {new Date(g.created_at).toLocaleDateString('ar-EG')}</span>
                    </div>
                    <div className="em-game-actions">
                        <button type="button" className="em-ghost" onClick={() => void openResults(g.id, g.title)}>{T('📊 النتايج')}</button>
                        <a className="em-ghost em-wa" href={waShare('لعبة ألماني من Herr Emad: ' + api.studentLink(g.id))} target="_blank" rel="noopener noreferrer"><Ic n="chat" s={15} />{T('ابعت اللينك')}</a>
                        <button type="button" className="em-ghost" onClick={() => { void navigator.clipboard?.writeText(api.studentLink(g.id)); }}><Ic n="link" s={15} />{T('انسخ')}</button>
                        <button type="button" className="em-ghost" onClick={async () => { if (confirm(T('تحذف اللعبة والنتايج من السيرفر نهائي؟'))) { await api.deleteGame(g.id); void refreshPub(); } }}>🗑</button>
                    </div>
                </div>)}
            </div>}

            {presetView && <div className="em-item">
                <strong>{presetView.title}</strong>
                <button type="button" className="dg-link" onClick={() => setPresetView(null)}>{T('ارجع')}</button>
                {presetView.results.length === 0 && <p className="dg-sub">{T('مفيش نتايج لسه. النتايج بتتحذف تلقائي بعد ٩٠ يوم.')}</p>}
                {presetView.results.map(r => <details key={r.id} className="dg-res"><summary><b><bdi dir="auto">{r.name}</bdi></b>{r.detail?.mode === 'team' ? <>{' · '}{T('فريقين')}</> : <> · {r.correct}/{r.total}</>}</summary>
                    {r.detail?.mode === 'team' && <div className="dg-teams">
                        <div><bdi dir="auto">{r.name}</bdi> · <bdi dir="ltr">{r.correct}/{r.total}</bdi></div>
                        {r.detail.name2 ? <div><bdi dir="auto">{r.detail.name2}</bdi> · <bdi dir="ltr">{r.detail.score2 ?? 0}/{r.total}</bdi></div> : null}
                    </div>}
                    {r.detail?.wrong?.length ? <ul>{r.detail.wrong.map((w, i) => <li key={i}>
                        <div className="dg-corr"><b>{T('الصح')}:</b> <bdi dir="ltr">{w.q}</bdi></div>
                        <div className="dg-wr"><b>{T('قال')}:</b> <bdi dir="ltr">{w.mine || '·'}</bdi></div>
                    </li>)}</ul> : <p className="dg-sub">{T('كل الإجابات صح')}</p>}
                    <small>{new Date(r.created_at).toLocaleString('ar-EG')}</small>
                    <button type="button" className="dg-link" onClick={async () => { if (confirm(T('تحذف النتيجة دي؟'))) { await api.deletePresetResult(r.id); setPresetView({ ...presetView, results: presetView.results.filter(x => x.id !== r.id) }); } }}>{T('احذف')}</button></details>)}
            </div>}
            <h2 className="dg-h2"><>{T('ألعاب جاهزة من الموقع')}{E('2b50')}</></h2>
            <div className="em-item">
                <div className="em-item-main"><strong>{T('ألعاب معمولة على موقع spielen')}</strong><span className="em-item-sub">{T('بتفتح في المتصفح ومحتاجة نت. ابعت اللينك للطلبة زي أي لعبة منشورة.')}</span></div>
                {READY_GAMES.map((g) => <div key={g.id} className="em-game-row">
                    <div className="em-item-main">
                        <strong>{g.icon} {g.title}</strong>
                        <span className="em-item-sub">{g.sub}</span>
                    </div>
                    <div className="em-game-actions">
                        <button type="button" className="em-ghost" onClick={() => void openPresetResults(g.id, g.title)}>{T('📊 النتايج')}</button>
                        <a className="em-ghost" href={api.apiBase() + '/g/' + g.id} target="_blank" rel="noopener noreferrer">{T('▶ افتح')}</a>
                        <a className="em-ghost em-wa" href={waShare('لعبة ألماني من Herr Emad: ' + api.apiBase() + '/g/' + g.id)} target="_blank" rel="noopener noreferrer"><Ic n="chat" s={15} />{T('ابعت اللينك')}</a>
                        <button type="button" className="em-ghost" onClick={() => { void navigator.clipboard?.writeText(api.apiBase() + '/g/' + g.id); }}><Ic n="link" s={15} />{T('انسخ')}</button>
                    </div>
                </div>)}
            </div>
        </main>}

        {view === 'create' && <>
            <div className="dg-main" style={{ paddingBottom: 0 }}>
                <input className="dg-type" dir="auto" maxLength={60} placeholder={T('اسم اللعبة')} aria-label={T('اسم اللعبة')} value={title} onChange={e => setTitle(e.target.value)} />
            </div>
            <Creator t={t} ready saved={work} onSave={c => setWork(c)} onBack={() => setView('home')}
                onPlay={c => { upsert(c, title); playContent(c); }}
                publishText="اعمل لينك للطلبة"
                onPublish={c => {
                    const d = upsert(c, title);
                    if (!online) { setMsg(T('النشر محتاج نت — اللعبة اتحفظت على الموبايل، انشرها لما النت يرجع.')); setView('home'); return; }
                    if (!authed) { setMsg(T('اللعبة اتحفظت على الموبايل. سجّل دخول المدرس من قسم المنشورة وبعدين اضغط نشر.')); setView('home'); return; }
                    void publish(d).then(() => setView('home'));
                }} />
            {msg && <p className="dg-hint" role="status" style={{ padding: '0 16px' }}>{msg}</p>}
        </>}

        {view === 'team' && <TeamPlay content={work} onBack={() => setView('home')} />}

        {view === 'play' && <>
            <Game t={t} lang={rl} onDone={(won, xp, missed) => {
                const stars = !won ? 0 : missed.length === 0 ? 3 : missed.length <= 2 ? 2 : 1;
                setOutcome({ won, xp, missed: missed as Outcome['missed'], stars });
                setView('end');
            }} onQuit={() => setView('home')} />
        </>}

        {view === 'end' && <End t={t} lang={rl} o={outcome as never} onAgain={() => setView('play')} onHome={() => setView('home')} />}



        {brand}
    </div>;
}
