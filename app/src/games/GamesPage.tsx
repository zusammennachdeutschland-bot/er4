import { brandName, brandPhone } from '../brand';
import { gamePic } from './pics';
// spielen inside er4: offline game creator + local play (solo and two-team), online publish/results.
// Offline: create, edit, save, play, team mode — all local on the device.
// Online only (labeled in the UI): teacher login, publishing a game (creates the student link),
// viewing/deleting student results. No cloud sync is implied: a draft publishes only when he taps نشر.
import { useEffect, useMemo, useState } from 'react';
import { Creator, EMPTY, buildPlan, clean } from './creator';
import { StylePicker, SetViewer } from './SetViewer';
import { SONNE_CARDS } from './sonnenschein';
import { READY_CARDS } from './ready';
import type { Custom } from './creator';
import { LS } from './data';
import { AudioBanner, End, Game, UI, customLesson, hooks } from './runtime';
import * as api from './api';
import { Ic } from '../kit';
import { useBackClose } from '../backstack';
import { Link } from 'react-router-dom';
const READY_SETS: { id: string; title: string; n: number }[] = [
    { id: 'klasse3', title: 'Klasse 3 · Prüfung', n: 189 },
    { id: 'modalverben', title: 'Modalverben', n: 28 },
    { id: 'sonne3', title: 'Sonnenschein 3', n: 30 },
    { id: 'sonne4', title: 'Sonnenschein 4', n: 30 },
    { id: 'sonne5', title: 'Sonnenschein 5', n: 30 },
    { id: 'sonne6', title: 'Sonnenschein 6', n: 30 },
    { id: 'sonne6b', title: 'Sonnenschein 6 · Lektion 2', n: 21 },
    { id: 'sonne7', title: 'Sonnenschein 7', n: 30 },
    { id: 'sonne8', title: 'Sonnenschein 8', n: 30 },
    { id: 'sonne9', title: 'Sonnenschein 9', n: 30 },
    { id: 'sonne9b', title: 'Sonnenschein 9 · Lektion 3', n: 30 },
];
const E = (c: string) => <img className="em-ico em-ico-inline" src={'icons/' + c + '.png'} alt="" />;
import { T, Tf, getLang } from '../i18n';
import './style.css';

const DRAFTS_KEY = 'er4.spielen.drafts';

const CR_DE: Record<string, string> = {
    cr_title: 'Spielersteller', cr_menu: 'Spielersteller', cr_menuS: 'Mach dein eigenes Spiel aus deinen Wörtern',
    cr_sub: 'Füge deine Wörter hinzu. Das Spiel läuft Schritt für Schritt: Wort kennenlernen, hören und wählen, Bedeutung zuordnen, 1, 2 und 3 fehlende Buchstaben, dann das ganze Wort schreiben.',
    cr_words: 'Wörter (mindestens 2)', cr_de: 'Deutsch', cr_mean: 'Bedeutung', cr_add: '+ Wort hinzufügen',
    cr_odd: 'Was passt hier nicht? Tippe auf das Wort, das nicht passt', cr_oddadd: '+ Frage hinzufügen',
    cr_sents: 'Satz ordnen: ein richtiger Satz pro Zeile', cr_play: 'Mein Spiel spielen', cr_save: 'Speichern',
    cr_saved: 'Auf diesem Gerät gespeichert', cr_code: 'Code zum Teilen', cr_make: 'Code erstellen', cr_load: 'Code laden',
    cr_bad: 'Dieser Code ist nicht gültig', cr_need: 'Füge mindestens 2 Wörter, eine Was-passt-nicht-Frage oder einen Satz hinzu.',
    cr_voice: 'Deine Wörter werden von der deutschen Stimme des Handys vorgelesen.', cr_back: 'Zurück', cr_del: 'Löschen',
};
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
type Card = { kind: 'word' | 'odd' | 'sent'; show: string; answer: string; opts: string[] };
const shuf = <T,>(a: T[]): T[] => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
function swapVariant(s: string): string {
    const p = s.split(' '); if (p.length < 2) return s;
    const i = Math.floor(Math.random() * (p.length - 1)); [p[i], p[i + 1]] = [p[i + 1], p[i]]; return p.join(' ');
}
function buildCards(c: Custom): Card[] {
    const all = c.words.map(x => x.de);
    const w: Card[] = c.words.map(x => ({ kind: 'word', show: x.mean, answer: x.de, opts: shuf([x.de, ...shuf(all.filter(d => d !== x.de)).slice(0, 3)]) }));
    const o: Card[] = c.odd.map(q => ({ kind: 'odd', show: '', answer: q.w[q.o], opts: shuf(q.w) }));
    const t: Card[] = c.sents.split('\n').filter(Boolean).map(x => {
        const set = new Set<string>([x]); for (let k = 0; k < 12 && set.size < 4; k++) set.add(swapVariant(x));
        return { kind: 'sent' as const, show: shuf(x.split(' ')).join('  ·  '), answer: x, opts: shuf([...set]) };
    });
    return shuf([...shuf(w).slice(0, 8), ...o.slice(0, 2), ...t.slice(0, 2)]);
}
const PITCH_BG = new URL('./art/stadium.jpg', import.meta.url).href;
function Pitch({ goals, shot, label, msg }: { goals: number; shot: Shot; label?: string; msg?: string }) {
    return <div className="dg-pitch">
        <svg viewBox="0 0 300 100" aria-hidden="true">
            <rect width="300" height="100" fill="#2f9e44" /><image href={PITCH_BG} width="300" height="100" preserveAspectRatio="xMidYMid slice" /><path d="M0 70H300" stroke="#fff" strokeOpacity=".5" />
            <g key={shot.n} className={'dg-ball' + (shot.n ? (shot.ok ? (shot.n % 2 === 1 ? ' is-goal-l' : ' is-goal-r') : shot.n % 2 === 1 ? ' is-saved' : ' is-miss') : '')}><circle cx="30" cy="80" r="9" fill="#fff" stroke="#111" strokeWidth="2" /><path d="M30 74l5 4-2 6h-6l-2-6z" fill="#111" /></g>
            <g className={'dg-net' + (shot.n && shot.ok ? ' is-rip' : '')} key={'n' + shot.n}><path d="M232 30V84M286 30V84M232 30H286" stroke="#fff" strokeWidth="4" fill="none" /><path d="M236 34H282M236 46H282M236 58H282M236 70H282M248 30V84M260 30V84M272 30V84" stroke="#fff" strokeOpacity=".35" /></g>
            <g className={'dg-keeper' + (shot.n ? (shot.ok ? (shot.n % 2 === 1 ? ' is-dive-r' : ' is-dive-l') : (shot.n % 2 === 1 ? ' is-save' : '')) : '')} key={'k' + shot.n}><rect x="251" y="48" width="16" height="30" rx="6" fill="#ffd43b" /><circle cx="259" cy="43" r="7" fill="#f1c27d" /></g>
        </svg>
        <div className="dg-pscore" role="status" aria-live="polite"><b>{label || T('أهداف')}: {goals}</b><span>{msg !== undefined ? msg : shot.n ? (shot.ok ? T('جووون!') : (shot.n % 2 === 1 ? T('الحارس صدّها') : T('فوق العارضة!'))) : T('جاوب عشان تسدّد!')}</span></div>
    </div>;
}

function LivePlays() {
    const [d, setD] = useState<{ now: number; plays: api.LiveRow[] } | null>(null);
    const [off, setOff] = useState(0);
    useEffect(() => {
        let dead = false;
        const tick = async () => { try { const r = await api.livePlays(); if (!dead) { setD(r); setOff(Date.now() - r.now); } } catch { /* offline or logged out */ } };
        void tick(); const iv = setInterval(() => { if (document.visibilityState === 'visible') void tick(); }, 4000);
        return () => { dead = true; clearInterval(iv); };
    }, []);
    const [, force] = useState(0);
    useEffect(() => { const iv = setInterval(() => force(x => x + 1), 1000); return () => clearInterval(iv); }, []);
    if (!d) return null;
    const now = Date.now() - off;
    const kinds: Record<string, string> = { quiz: 'Quiz', 'team-quiz': 'Teamquiz', penalty: 'Elfmeter', race: 'Rennen', 'race-team': 'Team-Rennen' };
    const rows = d.plays.map(p => { const idle = (now - p.updated) / 1000; return { p, st: p.done ? 'done' : idle < 45 ? 'live' : 'left' as 'done' | 'live' | 'left', idle }; });
    const mm = (s: number) => Math.floor(s / 60) + ':' + String(Math.max(0, Math.round(s % 60))).padStart(2, '0');
    return <div className="em-item" id="spiele-gerade">
        <div className="em-item-main"><strong>🔴 Spiele gerade</strong><span className="em-item-sub">{rows.some(r => r.st === 'live') ? rows.filter(r => r.st === 'live').length + ' spielen jetzt' : 'Gerade spielt niemand.'}</span></div>
        {rows.map(({ p, st, idle }) => <div key={p.game_id + p.sid} className="em-game-row" style={{ opacity: st === 'live' ? 1 : 0.7 }}>
            <div className="em-item-main">
                <strong>{p.name || '?'} <span style={{ fontWeight: 500, color: st === 'live' ? '#1a8f5a' : st === 'done' ? '#2563eb' : '#b45309' }}>{st === 'live' ? '● spielt' : st === 'done' ? '✓ fertig' : '○ weg'}</span></strong>
                <span className="em-item-sub">{p.title} · {kinds[p.kind] || p.kind}</span>
                <span className="em-item-sub">Frage {p.n}{p.of_n ? '/' + p.of_n : ''} · {p.correct} richtig{p.last === 'ok' ? ' · letzte ✓' : p.last === 'no' ? ' · letzte ✗' : ''} · {mm(p.secs + (st === 'live' ? Math.max(0, now - p.updated) / 1000 : 0))} min · zuletzt {Math.round(idle) < 5 ? 'jetzt' : Math.round(idle) < 90 ? 'vor ' + Math.round(idle) + ' s' : 'vor ' + Math.round(idle / 60) + ' min'}</span>
                {p.of_n > 0 && <div style={{ height: 6, borderRadius: 3, background: 'rgba(128,128,128,.25)', marginTop: 4 }}><div style={{ height: 6, borderRadius: 3, width: Math.min(100, Math.round(100 * p.n / p.of_n)) + '%', background: '#1a8f5a' }} /></div>}
            </div>
        </div>)}
    </div>;
}

export function TeamPlay({ content, onBack, solo = false, onAns, onFinish, autoName }: { autoName?: string; content: Custom; onBack: () => void; solo?: boolean; onAns?: (q: string, a: string, ok: boolean) => void; onFinish?: (pts: number, total: number, tn?: [string, string], tp?: [number, number]) => void }) {
    const [names, setNames] = useState<[string, string]>([autoName || '', '']);
    const [cards, setCards] = useState<Card[] | null>(() => (autoName ? buildCards(content) : null));
    const [i, setI] = useState(0); const [show, setShow] = useState(false); const [picked, setPicked] = useState<string | null>(null);
    const choose = (o: string, ans: string) => { if (picked !== null) return; setPicked(o); onAns?.(ans, o, o === ans); window.setTimeout(() => { mark(o === ans); setPicked(null); }, 1000); };
    const [pts, setPts] = useState<[number, number]>([0, 0]); const [shot, setShot] = useState<Shot>({ n: 0, ok: false });
    const nm = (k: 0 | 1) => names[k].trim() || (k ? T('الفريق ب') : T('الفريق أ'));
    const turn = (solo ? 0 : i % 2) as 0 | 1;
    const mark = (ok: boolean) => { if (ok) setPts(p => (turn ? [p[0], p[1] + 1] : [p[0] + 1, p[1]])); setShot(x => ({ n: x.n + 1, ok })); setShow(false); setI(i + 1); };
    const over = !!cards && i >= cards.length;
    useEffect(() => { if (over && cards && onFinish) onFinish(pts[0] + pts[1], cards.length, [names[0] || 'Team A', names[1] || 'Team B'], [pts[0], pts[1]]); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [over]);
    const card = cards && !over ? cards[i] : null;
    if (!cards) return <main className="dg-main">
        <h1 className="dg-h1">{T('لعب فريقين ⚽')}</h1>
        <p className="dg-hint">{T('المدرس بيقرأ الكارت، فريق بيجاوب، وبعدين تضغط جون أو ضاع. النقط بتفضل على الشاشة دي بس، ومفيش أسماء طلبة ولا نتايج بتتسجل.')}</p>
        {(solo ? [0] : [0, 1]).map(k => <input key={k} className="dg-type" dir="auto" maxLength={20} placeholder={k ? T('الفريق ب') : T('الفريق أ')} aria-label={k ? T('الفريق ب') : T('الفريق أ')} value={names[k]} onChange={e => setNames(k ? [names[0], e.target.value] : [e.target.value, names[1]])} />)}
        <button type="button" className="dg-cta" onClick={() => { setCards(buildCards(content)); setI(0); setPts([0, 0]); setShot({ n: 0, ok: false }); setShow(false); }}>{T('⚽ ابدأ')}</button>
        <button type="button" className="dg-link" onClick={onBack}>{T('رجوع')}</button>
    </main>;
    return <main className="dg-main dg-team">
        <div className="dg-tscore"><span className={!over && turn === 0 ? 'is-on' : ''}>{nm(0)}<b>{pts[0]}</b></span>{!solo && <span className={!over && turn === 1 ? 'is-on' : ''}>{nm(1)}<b>{pts[1]}</b></span>}</div>
        <Pitch goals={pts[0] + pts[1]} shot={shot} label={T('أهداف')} msg={over ? '' : undefined} />
        {card && <>
            <p className="dg-hint">{T('الدور:')}<b>{nm(turn)}</b> · {i + 1} / {cards.length}</p>
            <div className="dg-tcard"><small>{card.kind === 'word' ? T('قولها بالألماني:') : card.kind === 'odd' ? 'Was passt hier nicht؟' : T('رتّب الكلمات:')}</small><b dir="auto">{card.show}</b>{show && true && <em dir="ltr">{card.answer}</em>}</div>
            {false
                ? <div className="dg-opts">{card!.opts.map(o => <button type="button" key={o} disabled={picked !== null} className={'dg-opt' + (picked !== null && o === card!.answer ? ' is-right' : '') + (picked === o && o !== card!.answer ? ' is-wrong' : '')} onClick={() => choose(o, card!.answer)} dir="ltr">{o}</button>)}</div>
                : !show ? <button type="button" className="dg-cta" onClick={() => setShow(true)}>{T('أظهر الإجابة')}</button>
                    : <div className="dg-trow"><button type="button" className="dg-cta" onClick={() => mark(true)}>{T('⚽ جون')}</button><button type="button" className="dg-ghost" onClick={() => mark(false)}>{T('✗ ضاع')}</button></div>}
        </>}
        {!over && <button type="button" className="dg-link" onClick={onBack}>{T('إنهاء اللعب')}</button>}
        {over && <>
            <h1 className="dg-h1">{solo ? '⚽ ' + pts[0] + ' / ' + cards.length : pts[0] === pts[1] ? T('تعادل') : nm(pts[0] > pts[1] ? 0 : 1) + T(' كسب')}</h1>
            {!solo && <p className="dg-sub">{nm(0)} {pts[0]} : {pts[1]} {nm(1)}</p>}
            <button type="button" className="dg-cta" onClick={() => { if (autoName) { setCards(buildCards(content)); setI(0); setPts([0, 0]); setShot({ n: 0, ok: false }); } else setCards(null); }}>{T('العب تاني')}</button>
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
export const BUILTIN_GAMES: { id: string; title: string; sub: string; icon: string }[] = [{"id": "autobus", "title": "أتوبيس أونلاين — لعبة الحروف", "sub": "من ٢ لحد ١٠ لاعبين على تليفوناتهم: لينك أو كود غرفة، نفس الحرف ونفس الوقت، والنقط ٢٠/١٠/٠", "icon": "🚌"}, {"id": "modalverben", "title": "سباق Modalverben", "sub": "können، müssen، wollen، dürfen، sollen، möchten: جملة فيها فراغ و٤ اختيارات، فردي أو فريقين", "icon": "💪"}, {"id": "seite21", "title": "Lektion 2 — الكلمات صفحة ٢١", "sub": "Artikel، Plural ومعنى الكلمات (Nomen، Verben، Adjektive): ضربات جزاء أو Tower Defense أو سباق", "icon": "📘"}, {"id": "seite20", "title": "ورقة العمل — صفحة ٢٠", "sub": "Was passt nicht، ترتيب الجمل، وإكمال الحوار: ضربات جزاء أو Tower Defense أو سباق", "icon": "📝"}, {"id": "konjugation", "title": "ماتش ضربات الجزاء — تصريف الأفعال", "sub": "تصريف الأفعال الأساسية، فردي أو فريقين", "icon": "⚽"}, {"id": "woerter", "title": "سباق الكلمات — Wörter", "sub": "٩ مواضيع أو «Alle Themen» على الكل، حرف ناقص واختيار المعنى", "icon": "⭐"}, {"id": "zahlen12", "title": "الأرقام — لحد ١٢", "sub": "eins لحد zwölf: ضربات جزاء أو Tower Defense أو سباق", "icon": "🔢"}, {"id": "zahlen20", "title": "الأرقام — لحد ٢٠", "sub": "لحد zwanzig: ضربات جزاء أو Tower Defense أو سباق", "icon": "🔢"}, {"id": "zahlen100", "title": "الأرقام — لحد ١٠٠", "sub": "العشرات وإيناندتسفانتسيج: einundzwanzig", "icon": "🔢"}, {"id": "zahlen10000", "title": "الأرقام — لحد ١٠٬٠٠٠", "sub": "المئات والآلاف: zweihundertdreiundvierzig", "icon": "🔢"}, {"id": "sonne3", "title": "سباق الصواريخ للقمر — Sonnenschein 3", "sub": "٣٠ سؤال من Lektion 1 لحد 5: فريقين في الفصل أو لاعب واحد", "icon": "🚀"}, {"id": "sonne4", "title": "سباق العربيات — Sonnenschein 4", "sub": "٣٠ سؤال من Lektion 1 لحد 4: فريقين في الفصل أو لاعب واحد", "icon": "🏁"}, {"id": "sonne5", "title": "تسلّق الجبل — Sonnenschein 5", "sub": "٣٠ سؤال من Lektion 1 لحد 3: فريقين في الفصل أو لاعب واحد", "icon": "🏔️"}, {"id": "sonne6", "title": "سباق الطيارات للمدينة — Sonnenschein 6", "sub": "٣٠ سؤال من Lektion 1 لحد 3: فريقين في الفصل أو لاعب واحد", "icon": "✈️"}, {"id": "schreibrallye4", "title": "سباق الكتابة في الصحراء — Sonnenschein 4", "sub": "٣٠ سؤال كتابة من Lektion 1–4: فريقين في الفصل أو لاعب واحد", "icon": "🌴"}, {"id": "woerterdschungel5", "title": "سباق كلمات الأدغال — Sonnenschein 5", "sub": "٣٠ سؤال كتابة من Lektion 1–3: فريقين في الفصل أو لاعب واحد", "icon": "🏞️"}, {"id": "satzsprint6", "title": "سباق الجمل — Sonnenschein 6", "sub": "٣٠ سؤال جمل كاملة من Lektion 1–3: فريقين في الفصل أو لاعب واحد", "icon": "🏟️"}, {"id": "spielwahl", "title": "Mystery Box and Bamboozle", "sub": "اختار اللعبة: صندوق المفاجآت أو بامبوزل", "icon": "🎁"}, {"id": "sonne7", "title": "سباق العجل — Sonnenschein 7", "sub": "Sonnenschein 7 · Lektion 1–2: جملة فيها فراغ و٤ اختيارات، فردي أو فريقين", "icon": "🚲"}, {"id": "sonne8", "title": "سباق الصحرا — Sonnenschein 8", "sub": "Sonnenschein 8 · Lektion 1–2: فردي أو فريقين", "icon": "🏜️"}, {"id": "sonne9", "title": "سباق الأدغال — Sonnenschein 9", "sub": "Sonnenschein 9 · Lektion 1–2: فردي أو فريقين", "icon": "🌴"}, {"id": "sonne9b", "title": "سباق المدينة — Sonnenschein 9 (Lektion 3)", "sub": "Stadtrennen · Lektion 3: فردي أو فريقين", "icon": "🏙️"}, {"id": "sonne6b", "title": "سباق الأثاث — Sonnenschein 6 (Lektion 2)", "sub": "Möbelrennen · Lektion 2: فردي أو فريقين", "icon": "🛋️"}, {"id": "tamburin1k1", "title": "أنا وأنت — Tamburin 1 (Kapitel 1)", "sub": "Ich und du · Grüße, ABC und Zahlen bis 6 · ٣٠ سؤال: سماع واختيار صورة وفراغات وكتابة، فردي أو فريقين", "icon": "👋"}, {"id": "tamburin1k2", "title": "يلا نروح البيت — Tamburin 1 (Kapitel 2)", "sub": "Komm, wir gehen nach Hause! · Familie und Zahlen bis 20 · ٣٠ سؤال: سماع واختيار صورة وفراغات وكتابة، فردي أو فريقين", "icon": "🏠"}, {"id": "tamburin1k3", "title": "المدرسة — Tamburin 1 (Kapitel 3)", "sub": "Schule, Schule, Schule! · Schulsachen, Farben und Tätigkeiten · ٣٠ سؤال: سماع واختيار صورة وفراغات وكتابة، فردي أو فريقين", "icon": "🏫"}, {"id": "tamburin1k4", "title": "آه، بيوجعني — Tamburin 1 (Kapitel 4)", "sub": "Au je, au je, es tut so weh! · Körper, Befinden und Essen · ٣٠ سؤال: سماع واختيار صورة وفراغات وكتابة، فردي أو فريقين", "icon": "🤕"}, {"id": "tamburin1k5", "title": "التنكّر — Tamburin 1 (Kapitel 5)", "sub": "Verkleiden · Kleidung und Theater · ٣٠ سؤال: سماع واختيار صورة وفراغات وكتابة، فردي أو فريقين", "icon": "🎭"}, {"id": "tamburin1k6", "title": "بتاعي وبتاعك — Tamburin 1 (Kapitel 6)", "sub": "Mein und dein · Spielsachen, Besitz und Eigenschaften · ٣٠ سؤال: سماع واختيار صورة وفراغات وكتابة، فردي أو فريقين", "icon": "🎒"}, {"id": "tamburin1k7", "title": "الذئب والساحرة — Tamburin 1 (Kapitel 7)", "sub": "Der Wolf und die Hexe · Sätze, Tiere und Zauberei · ٣٠ سؤال: سماع واختيار صورة وفراغات وكتابة، فردي أو فريقين", "icon": "🐺"}];

const HIDE_KEY = 'er4.spielen.hiddenReady';
const loadHidden = (): string[] => { try { const v = JSON.parse(localStorage.getItem(HIDE_KEY) || '[]'); return Array.isArray(v) ? v.map(String) : []; } catch { return []; } };
// Isolate each German/Latin run so punctuation next to it stays on the Arabic side instead of jumping around in right-to-left text.
const LATIN_RUN = /([A-Za-z\u00c4\u00d6\u00dc\u00e4\u00f6\u00fc\u00df][A-Za-z0-9\u00c4\u00d6\u00dc\u00e4\u00f6\u00fc\u00df'\-]*(?: +[A-Za-z0-9\u00c4\u00d6\u00dc\u00e4\u00f6\u00fc\u00df'\-]+)*)/g;
function Mixed({ text }: { text: string }) {
    const parts = text.split(LATIN_RUN);
    return <>{parts.map((x, i) => (i % 2 === 1 ? <bdi key={i} dir="ltr">{x}</bdi> : <span key={i}>{x}</span>))}</>;
}

type ReadyGame = { id: string; title: string; sub: string; icon: string };
export function GamesPage({ sendToParent }: { sendToParent?: (name: string, text: string) => React.ReactNode } = {}) {
    // The list of ready games is served by the site (presets.json), so a new game's card appears here without an app update. The built-in list is the offline fallback.
    const [readyGames, setReadyGames] = useState<ReadyGame[]>(BUILTIN_GAMES);
    const [gq, setGq] = useState('');
    const hit = (...xs: string[]) => { const q = gq.trim().toLowerCase(); return !q || xs.some(x => (x || '').toLowerCase().includes(q)); };
    const [copied, setCopied] = useState(0);
    const copyText = async (txt: string, id: number) => {
        let ok = false;
        try { await navigator.clipboard.writeText(txt); ok = true; } catch { /* WebView: use the fallback below */ }
        if (!ok) { try { const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.focus(); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch { ok = false; } }
        if (ok) { setCopied(id); window.setTimeout(() => setCopied(0), 2500); } else { window.prompt('Kopieren', txt); }
    };
    const parentText = (r: api.PresetResRow, ttl0: string, pid: string) => {
        const ttl = ttl0.replace(/^\s*سباق\s+/, '').trim(), link = api.apiBase() + '/g/' + pid;
        const d = r.detail, wr = d?.wrong || [];
        const L: string[] = ['السلام عليكم ورحمة الله 🌟', ''];
        if (d?.mode === 'team') {
            L.push('اللعبة اللي لعبوها في الفصل مع ' + brandName() + ': «' + ttl + '» 🏆', '', link, '', '• ' + r.name + ': ' + r.correct + ' من ' + r.total);
            if (d.name2) L.push('• ' + d.name2 + ': ' + (d.score2 ?? 0) + ' من ' + r.total);
        } else {
            L.push('نتيجة ' + r.name + ' في لعبة «' + ttl + '»  🎮', '', link, '', '✅ ' + r.correct + ' إجابة صح من ' + r.total + (d?.running ? ' (لسه بيلعب)' : ''));
            if (wr.length) { L.push('', 'كلمات محتاجة تدريب بسيط 💪:'); wr.slice(0, 8).forEach(w => L.push('• ' + w.q + (w.mine ? '  (كتب: ' + w.mine + ')' : ''))); }
            else L.push('', 'كل الإجابات صح، ما شاء الله 👏');
        }
        L.push('', 'التمرين كل يوم شوية بيفرق كتير 🤍', brandName());
        return L.join('\n');
    };
    const [hiddenReady, setHiddenReady] = useState<string[]>(loadHidden);
    const [showHiddenReady, setShowHiddenReady] = useState(false);
    const setHidden = (list: string[]) => { setHiddenReady(list); try { localStorage.setItem(HIDE_KEY, JSON.stringify(list)); } catch { /* non-fatal */ } };
    // عدد الألعاب المخفية: ألعاب الموقع الجاهزة + كروت Sonnenschein (بنفس الـid، فمش بنعدّهم مرتين).
    const hiddenReadyCount = Array.from(new Set([...readyGames.map((g) => g.id), ...SONNE_CARDS.map((c) => c.id)])).filter((id) => hiddenReady.includes(id)).length;
    useEffect(() => {
        let dead = false;
        void fetch(api.apiBase() + '/presets.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j: unknown) => {
            if (dead || !Array.isArray(j)) return;
            const ok = (j as ReadyGame[]).filter((g) => g && /^[a-z0-9]{3,24}$/.test(String(g.id)) && g.title).map((g) => ({ id: String(g.id), title: T(String(g.title)), sub: T(String(g.sub || '')), icon: String(g.icon || '🎮') }));
            if (ok.length) setReadyGames(ok);
        }).catch(() => { /* offline: keep built-in */ });
        return () => { dead = true; };
    }, []);
    const rl = (getLang() === 'ar' ? 'ar' : 'en') as 'ar' | 'en';
    const t = (k: string) => (UI[k] ? UI[k][rl] : k);
    const online = useOnline();
    const [drafts, setDrafts] = useState<Draft[]>(loadDrafts);
    const [view, setView] = useState<'home' | 'create' | 'play' | 'end' | 'team' | 'pub'>('home');
    const [setDraft, setSetDraft] = useState<Draft | null>(null);
    useBackClose(view !== 'home', () => setView('home'));
    const [styleFor, setStyleFor] = useState<Draft | null>(null);
    const [setMode, setSetMode] = useState<'games' | 'learn'>('games');
    const openGames = (d: Draft) => { setSetMode('games'); setSetDraft(d); };
    const openLearn = (d: Draft) => { setSetMode('learn'); setSetDraft(d); };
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
            : { id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title: t2.trim() || (c.words.filter(w => w.de.trim()).slice(0, 3).map(w => w.de.trim()).join(', ') || T('لعبة بدون اسم')), content: c, updated: Date.now() };
        const next = cur ? list.map(x => (x.id === d.id ? d : x)) : [d, ...list];
        persist(next);
        setEditing(d);
        return d;
    };
    const removeDraft = (id: string) => { persist(loadDrafts().filter(d => d.id !== id)); };

    const [soloPen, setSoloPen] = useState(false);
    const [quizTeams, setQuizTeams] = useState(false);
    const [teamRes, setTeamRes] = useState<[number, number] | null>(null);
    const playContent = (c: Custom, team = false) => {
        hooks.onAnswer = undefined;
        setQuizTeams(team); setTeamRes(null);
        LS.cur = customLesson(buildPlan(c));
        setView('play');
    };

    const doLogin = async () => {
        setPubErr('');
        const r = await api.login(pw);
        if (r === 'ok') setPw('');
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

    const liveTag = (r: api.PresetResRow) => {
        if (r.detail?.running !== true) return null;
        const stale = Date.now() - r.created_at > 10 * 60 * 1000;
        return <>{' · '}<span className={stale ? 'dg-run-stale' : 'dg-run'}>{stale ? T('وقف في النص') : T('لسه بيلعب')}</span>{r.detail.of ? <small> {T('سؤال')} {r.total}/{r.detail.of}</small> : null}</>;
    };
    useEffect(() => {
        if (!presetView) return;
        const id = window.setInterval(() => { void api.presetResults(presetView.preset).then(res => setPresetView(p => p && p.preset === presetView.preset ? { ...p, results: res } : p)).catch(() => {}); }, 8000);
        return () => window.clearInterval(id);
    }, [presetView?.preset]); // eslint-disable-line react-hooks/exhaustive-deps

    const openResults = async (id: string, ttl: string) => {
        setPubErr('');
        try { setPubView({ id, title: ttl, results: await api.gameResults(id) }); }
        catch (e) { setPubErr(e instanceof api.AuthError ? T('سجّل دخول المدرس الأول.') : T('مفيش اتصال بالنت دلوقتي.')); }
    };

    useBackClose(!!pubView, () => setPubView(null));
    useBackClose(!!presetView, () => setPresetView(null));
    const brand = <footer className="dg-foot">spielen · {brandName()}{brandPhone() ? ' · ' + brandPhone() : ''}</footer>;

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
                {pubView.results.map(r => <details key={r.id} className="dg-res"><summary><b>{r.name}</b> · {'★'.repeat(r.stars)}{'☆'.repeat(3 - r.stars)} · {r.correct}/{r.total}{r.secs ? ' · ⏱ ' + Math.floor(r.secs / 60) + ':' + String(r.secs % 60).padStart(2, '0') : ''}</summary>
                    <ul>{r.answers.map((a, i) => <li key={i} className={a.ok ? 'ok' : 'no'}><bdi dir="ltr">{a.q}</bdi> ← <bdi dir="ltr">{a.a || '·'}</bdi> {a.ok ? '✓' : '✗'}</li>)}</ul>
                    <small>{new Date(r.created_at).toLocaleString('ar-EG')}{r.secs ? ' · ' + Math.floor(r.secs / 60) + ':' + String(r.secs % 60).padStart(2, '0') : ''}{r.kind ? ' · ' + r.kind : ''}</small>
                    <button type="button" className="dg-link" onClick={async () => { if (confirm(T('تحذف النتيجة دي؟'))) { await api.deleteResult(r.id); setPubView({ ...pubView, results: pubView.results.filter(x => x.id !== r.id) }); } }}>{T('احذف')}</button></details>)}
                <button type="button" className="dg-link" onClick={() => { setPubView(null); void refreshPub(); }}>{T('رجوع')}</button>
            </main>
</main>}

{view === 'home' && !pubView && <main className="dg-main">
            <h1 className="dg-h1">spielen</h1>
            <p className="dg-sub">{T('ألعابك للطلبة: كلمات وتدريب عليها وحروف ناقصة وجمل. بتشتغل من غير نت، والنشر ووصول النتايج محتاجين نت.')}</p>
            <div className="em-item">
                <div className="em-item-main"><strong>{T('العب لوحدك أو مع صاحبك')}</strong><span className="em-item-sub">{T('تختار مجموعة أسئلة وتلعب على طول من غير أستاذ ولا كود. الأسئلة بتمشي لوحدها، نقط على السرعة والصحة، وأفضل نتيجة بتتحفظ لك. ولو معاك حد، افتح غرفة للاتنين على نفس الأسئلة.')}</span></div>
                <div className="em-game-actions">
                    <a className="em-ghost" href="https://er4-ota.pages.dev/live/solo.html" target="_blank" rel="noopener noreferrer"><Ic n="game" s={15} />{T('العب لوحدك')}</a>
                    <a className="em-ghost" href="https://er4-ota.pages.dev/live/solo.html" target="_blank" rel="noopener noreferrer">{T('اتنين على نفس الأسئلة')}</a>
                </div>
            </div>
            <div className="em-item">
                <div className="em-item-main"><strong>{T('غرفة مباشرة — كل الفصل يلعب مع بعض')}</strong><span className="em-item-sub">{T('نفس السؤال للكل في نفس اللحظة، نقط على السرعة والصحة والسلاسل، وترتيب مباشر على البروجيكتور. الطلبة بيدخلوا بكود من المتصفح.')}</span></div>
                <div className="em-game-actions">
                    <a className="em-ghost" href="https://er4-ota.pages.dev/live/host.html" target="_blank" rel="noopener noreferrer"><Ic n="game" s={15} />{T('افتح غرفة')}</a>
                    <a className="em-ghost" href="https://er4-ota.pages.dev/live/play.html" target="_blank" rel="noopener noreferrer">{T('لينك الطلبة')}</a>
                </div>
            </div>
            <div className="em-item">
                <div className="em-item-main"><strong><img className="egt" src="/gp/g-hallo48.webp" alt="" /> Hallo Deutsch · Seite 48</strong><span className="em-item-sub">{T('لعبة الكلمات صفحة ٤٨: Der/Das/Die والمواضيع، فردي أو فريقين. بتشتغل أوفلاين جوه البرنامج، والنتيجة بتتحفظ على الطالب.')}</span></div>
                <div className="em-game-actions">
                    <Link className="em-ghost" to="/games/hallo48"><Ic n="game" s={15} />{T('العب جوه البرنامج')}</Link>
                    <a className="em-ghost" href={api.apiBase() + '/g/hallo48'} target="_blank" rel="noopener noreferrer">{T('افتح في المتصفح')}</a>
                </div>
            </div>
            <div className="em-item">
                <div className="em-item-main"><strong><img className="egt" src="/gp/g-luecken.webp" alt="" /> {T('الحروف الناقصة')}</strong><span className="em-item-sub">{T('الصف الرابع والخامس: كلمة ناقصة حروف من درس الصف، والطالب يكتب الحروف الناقصة. أوفلاين جوه البرنامج، والنتيجة على الطالب.')}</span></div>
                <div className="em-game-actions">
                    <Link className="em-ghost" to="/games/luecken"><Ic n="game" s={15} />{T('العب جوه البرنامج')}</Link>
                </div>
            </div>
            <div className="em-item">
                <div className="em-item-main"><strong><img className="egt" src="/gp/g-bild.webp" alt="" /> {T('اكتب الكلمة على الصورة')}</strong><span className="em-item-sub">{T('الصف الرابع والخامس: صورة والطالب يكتب الكلمة الألمانية بتاعتها. أوفلاين جوه البرنامج، والنتيجة على الطالب.')}</span></div>
                <div className="em-game-actions">
                    <Link className="em-ghost" to="/games/bild"><Ic n="game" s={15} />{T('العب جوه البرنامج')}</Link>
                </div>
            </div>
            <div className="em-item">
                <div className="em-item-main"><strong><img className="egt" src="/gp/g-satz.webp" alt="" /> {T('اكتب جملة')}</strong><span className="em-item-sub">{T('الصف الرابع والخامس والسادس: كلمات مبعترة والطالب يكتب الجملة كاملة. أوفلاين جوه البرنامج، والنتيجة على الطالب.')}</span></div>
                <div className="em-game-actions">
                    <Link className="em-ghost" to="/games/satz"><Ic n="game" s={15} />{T('العب جوه البرنامج')}</Link>
                </div>
            </div>
            <input className="dg-type" type="search" value={gq} onChange={e => setGq(e.target.value)} placeholder={'🔍 ' + T('دوّر على لعبة')} aria-label={T('دوّر على لعبة')} style={{ width: '100%', marginBottom: 8 }} />
            {online && authed && <LivePlays />}
            <button type="button" className="dg-cta" onClick={() => { setEditing(null); setTitle(''); setWork(EMPTY); setMsg(''); setView('create'); }}>{T('＋ لعبة جديدة')}</button>

            <h2 className="dg-h2"><>{T('ألعاب الأسئلة الجاهزة')}{E('1f3ae')}</></h2>
            <p className="dg-hint">{T('مجموعات أسئلة جاهزة — تفتح في المتصفح على طول من غير ما تعمل لعبة جديدة.')}</p>
            {READY_SETS.filter(x => hit(x.title)).map(x => <div key={x.id} className="em-item em-game-row">
                <div className="em-item-main"><strong>{x.title}</strong><span className="em-item-sub">{x.n} {T('سؤال')}</span></div>
                <div className="em-game-actions">
                    <button type="button" className="em-ghost" onClick={() => window.open('https://er4-ota.pages.dev/live/solo.html', '_blank')}>{T('العب من المتصفح')}</button>
                </div>
            </div>)}
            {drafts.length === 0 && <p className="dg-hint">{T('لسه مفيش ألعاب عملتها بنفسك. اضغط «＋ لعبة جديدة» فوق، أو العب من مجموعات الأسئلة الجاهزة اللي فوق.')}</p>}
            {drafts.filter(d => hit(d.title, ...d.content.words.map(w => w.de))).map(d => <div key={d.id} className="em-item em-game-row">
                <div className="em-item-main">
                    <strong>{d.title}</strong>
                    <span className="em-item-sub">{new Date(d.updated).toLocaleDateString('ar-EG')}{d.pub ? T(' · منشورة ✓') : T(' · مسودة على الموبايل')}</span>
                </div>
                <button type="button" className="sv-open" onClick={() => openGames(d)}><Ic n="game" s={18} />{T('Spiele & Wettbewerbe')}</button>
                <button type="button" className="sv-learn" onClick={() => openLearn(d)}><Ic n="book" s={16} />{T('Lehren')}</button>
                <div className="em-game-actions">
                    <button type="button" className="em-ghost" onClick={() => { setEditing(d); setTitle(d.title); setWork(d.content); setMsg(''); setView('create'); }}>{T('✏️ عدّل')}</button>
                    {d.pub
                        ? <a className="em-ghost em-wa" href={waShare('لعبة ألماني من ' + brandName() + ': ' + api.studentLink(d.pub))} target="_blank" rel="noopener noreferrer"><Ic n="chat" s={15} />{T('ابعت اللينك')}</a>
                        : <button type="button" className="em-ghost" disabled={!online} title={online ? '' : T('محتاج نت')} onClick={() => { if (!authed) { setMsg(T('سجّل دخول المدرس من قسم المنشورة تحت الأول.')); } else void publish(d); }}><Ic n="link" s={15} />{T('نشر')}</button>}
                    <button type="button" className="em-ghost" onClick={() => { if (confirm(T('تحذف اللعبة من الموبايل؟'))) removeDraft(d.id); }}>🗑</button>
                </div>
            </div>)}
            <h2 className="dg-h2">📘 Sonnenschein</h2>
            {SONNE_CARDS.filter(c => (showHiddenReady || !hiddenReady.includes(c.id)) && hit(c.title, ...c.words.map(w => w.de))).map(c => <div key={c.id} className="em-item em-game-row">
                <div className="em-item-main"><strong>{gamePic(c.id) ? <img className="egt" src={gamePic(c.id)} alt="" loading="lazy" /> : null}{c.title}</strong><span className="em-item-sub">{c.words.length} Wörter</span></div>
                <button type="button" className="sv-open" onClick={() => openGames({ id: c.id, title: c.title, content: { words: c.words, odd: [], sents: '' }, updated: 0 })}><Ic n="game" s={18} />{T('Spiele & Wettbewerbe')}</button>
                <button type="button" className="sv-learn" onClick={() => openLearn({ id: c.id, title: c.title, content: { words: c.words, odd: [], sents: '' }, updated: 0 })}><Ic n="book" s={16} />{T('Lehren')}</button>
                <div className="em-game-actions">
                    <button type="button" className="em-ghost" onClick={() => {
                        const mine = c.id + '-mine';
                        let d = loadDrafts().find(x => x.id === mine);
                        if (!d) { d = { id: mine, title: c.title + ' (نسختي)', content: { words: c.words.map(w => ({ ...w })), odd: [], sents: '' }, updated: Date.now() }; persist([d, ...loadDrafts()]); }
                        setEditing(d); setTitle(d.title); setWork(d.content); setMsg(''); setView('create');
                    }}>{T('✏️ عدّل الكلمات')}</button>
                    {drafts.some(x => x.id === c.id + '-mine') && <button type="button" className="em-ghost" onClick={() => { if (confirm(T('ترجّع الكارت للأصل وتمسح تعديلاتك؟'))) removeDraft(c.id + '-mine'); }}>{T('↩️ رجّع الأصل')}</button>}
                    {hiddenReady.includes(c.id)
                        ? <button type="button" className="em-ghost" onClick={() => setHidden(hiddenReady.filter((x) => x !== c.id))}>{T('↩ رجّعها')}</button>
                        : <button type="button" className="em-ghost" aria-label={T('امسح الكارت')} onClick={() => { if (window.confirm(Tf('تحذف «{v0}» من القائمة على الموبايل ده؟ اللعبة نفسها على الموقع ونتايج الطلبة زي ما هي، وتقدر ترجّعها من «الألعاب المخفية».', { v0: c.title }))) setHidden([...hiddenReady, c.id]); }}><Ic n="trash" s={15} />{T('امسح')}</button>}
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
                <p className="dg-hint">{T('بعد ٥ محاولات غلط بيتقفل الدخول ١٥ دقيقة — استنى شوية وجرّب تاني.')}</p>
            </div>}
            {online && authed && <div className="em-item">
                <div className="em-item-main"><strong>{T('ألعاب منشورة')}</strong><span className="em-item-sub">{T('النتايج بتتحذف تلقائي بعد ٩٠ يوم من السيرفر.')}</span></div>
                {pubList === null && <p className="dg-hint">{T('بيحمّل…')}</p>}
                {pubList && pubList.length === 0 && <p className="dg-hint">{T('مفيش ألعاب منشورة لسه.')}</p>}
                {pubErr && <p className="dg-hint" role="alert">{pubErr}</p>}
                {pubList && pubList.filter(g => hit(g.title)).map(g => <div key={g.id} className="em-game-row">
                    <div className="em-item-main">
                        <strong>{g.title}</strong>
                        <span className="em-item-sub">{g.plays} نتيجة · {new Date(g.created_at).toLocaleDateString('ar-EG')}</span>
                    </div>
                    <div className="em-game-actions">
                        <button type="button" className="em-ghost" onClick={() => void openResults(g.id, g.title)}>{T('📊 النتايج')}</button>
                        <button type="button" className="em-ghost" onClick={async () => { const loc = drafts.find(x => x.pub === g.id); if (loc) { openGames(loc); return; } const r = await api.gameContent(g.id).catch(() => null); if (r && r.content) { const k = r.content as Custom; openGames({ id: g.id, title: g.title, content: { words: Array.isArray(k.words) ? k.words : [], odd: Array.isArray(k.odd) ? k.odd : [], sents: typeof k.sents === 'string' ? k.sents : '' }, updated: 0, pub: g.id }); } else setPubErr(T('مفيش اتصال بالنت دلوقتي.')); }}><Ic n="game" s={15} />{T('Spiele & Wettbewerbe')}</button>
                        <a className="em-ghost em-wa" href={waShare('لعبة ألماني من ' + brandName() + ': ' + api.studentLink(g.id))} target="_blank" rel="noopener noreferrer"><Ic n="chat" s={15} />{T('ابعت اللينك')}</a>
                        <button type="button" className="em-ghost" onClick={() => { void navigator.clipboard?.writeText(api.studentLink(g.id)); }}><Ic n="link" s={15} />{T('انسخ')}</button>
                        <button type="button" className="em-ghost" onClick={async () => { if (confirm(T('تحذف اللعبة والنتايج من السيرفر نهائي؟'))) { await api.deleteGame(g.id); void refreshPub(); } }}>🗑</button>
                    </div>
                </div>)}
            </div>}

            <h2 className="dg-h2"><>{T('ألعاب جاهزة من الموقع')}{E('2b50')}</></h2>
            <div className="em-item">
                <div className="em-item-main"><strong>{T('ألعاب معمولة على موقع spielen')}</strong><span className="em-item-sub">{T('بتفتح في المتصفح ومحتاجة نت. ابعت اللينك للطلبة زي أي لعبة منشورة.')}</span></div>
                {readyGames.filter((g) => (showHiddenReady || !hiddenReady.includes(g.id)) && hit(g.title, g.sub || '')).map((g) => <div key={g.id} className="em-game-row">
                    <div className="em-item-main">
                        <strong>{gamePic(g.id) ? <img className="egt" src={gamePic(g.id)} alt="" loading="lazy" /> : g.icon} <Mixed text={g.title} /></strong>
                        <span className="em-item-sub"><Mixed text={g.sub} /></span>
                    </div>
                    {READY_CARDS.filter(c => c.id === g.id).map(c => <button key={c.id} type="button" className="sv-open" onClick={() => openGames({ id: c.id, title: c.title, content: { words: c.words.map(w => ({ ...w })), odd: (c.odd || []).map(q => ({ w: [...q.w], o: q.o })), sents: c.sents || '' }, updated: 0 })}><Ic n="game" s={18} />{T('Spiele & Wettbewerbe')}</button>)}
                    <div className="em-game-actions">
                        <button type="button" className="em-ghost" onClick={() => void openPresetResults(g.id, g.title)}>{T('📊 النتايج')}</button>
                        <a className="em-ghost" href={api.apiBase() + '/g/' + g.id} target="_blank" rel="noopener noreferrer">{T('افتح')}</a>
                        <a className="em-ghost em-wa" href={waShare('لعبة ألماني من ' + brandName() + ': ' + api.apiBase() + '/g/' + g.id)} target="_blank" rel="noopener noreferrer"><Ic n="chat" s={15} />{T('ابعت اللينك')}</a>
                        <button type="button" className="em-ghost" onClick={() => { void navigator.clipboard?.writeText(api.apiBase() + '/g/' + g.id); }}><Ic n="link" s={15} />{T('انسخ')}</button>
                        {hiddenReady.includes(g.id)
                            ? <button type="button" className="em-ghost" onClick={() => setHidden(hiddenReady.filter((x) => x !== g.id))}>{T('↩ رجّعها')}</button>
                            : <button type="button" className="em-ghost" aria-label={T('امسح الكارت')} onClick={() => { if (window.confirm(Tf('تحذف «{v0}» من القائمة على الموبايل ده؟ اللعبة نفسها على الموقع ونتايج الطلبة زي ما هي، وتقدر ترجّعها من «الألعاب المخفية».', { v0: g.title }))) setHidden([...hiddenReady, g.id]); }}><Ic n="trash" s={15} />{T('امسح')}</button>}
                    </div>
            {presetView && presetView.preset === g.id && <div className="em-res-card">
                <button type="button" className="dg-link" onClick={() => setPresetView(null)}>{T('اقفل النتايج')}</button>
                {presetView.results.length === 0 && <p className="dg-sub">{T('مفيش نتايج لسه. النتايج بتتحذف تلقائي بعد ٩٠ يوم.')}</p>}
                {presetView.results.map(r => <details key={r.id} className="dg-res"><summary><b><bdi dir="auto">{r.name}</bdi></b>{r.detail?.mode === 'team' ? <>{' · '}{T('فريقين')}</> : <> · {r.correct}/{r.total}</>}{liveTag(r)}</summary>
                    {r.detail?.mode === 'team' && <div className="dg-teams">
                        <div><bdi dir="auto">{r.name}</bdi> · <bdi dir="ltr">{r.correct}/{r.total}</bdi></div>
                        {r.detail.name2 ? <div><bdi dir="auto">{r.detail.name2}</bdi> · <bdi dir="ltr">{r.detail.score2 ?? 0}/{r.total}</bdi></div> : null}
                    </div>}
                    {r.detail?.wrong?.length ? <ul>{r.detail.wrong.map((w, i) => <li key={i}>
                        <div className="dg-corr"><b>{T('الصح')}:</b> <bdi dir="ltr">{w.q}</bdi></div>
                        <div className="dg-wr"><b>{T('قال')}:</b> <bdi dir="ltr">{w.mine || '·'}</bdi></div>
                    </li>)}</ul> : <p className="dg-sub">{T('كل الإجابات صح')}</p>}
                    <small>{new Date(r.created_at).toLocaleString('ar-EG')}</small>
                    <button type="button" className="em-ghost" onClick={() => void copyText(parentText(r, presetView.title, presetView.preset), r.id)}>{copied === r.id ? T('✓ اتنسخت') : T('📋 انسخ النتيجة للأهل')}</button>
                    {sendToParent ? sendToParent(r.name, parentText(r, presetView.title, presetView.preset)) : null}
                    <button type="button" className="dg-link" onClick={async () => { if (confirm(T('تحذف النتيجة دي؟'))) { await api.deletePresetResult(r.id); setPresetView({ ...presetView, results: presetView.results.filter(x => x.id !== r.id) }); } }}>{T('احذف')}</button></details>)}
            </div>}
                </div>)}
                {hiddenReadyCount > 0 && <button type="button" className="dg-link" onClick={() => setShowHiddenReady((v) => !v)}>{showHiddenReady ? T('اقفل الألعاب المخفية') : T('الألعاب المخفية ({v0})').replace('{v0}', String(hiddenReadyCount))}</button>}
            </div>
        </main>}

        {view === 'create' && <>
            <div className="dg-main" style={{ paddingBottom: 0 }}>
                <input className="dg-type" dir="auto" maxLength={60} placeholder={T('اسم اللعبة')} aria-label={T('اسم اللعبة')} value={title} onChange={e => setTitle(e.target.value)} />
            </div>
            <Creator key={editing?.id ?? 'new'} t={(k: string) => (CR_DE[k] ? (k === 'cr_de' ? 'Deutsch' : k === 'cr_mean' ? 'المعنى' : CR_DE[k] + ' · ' + (UI[k]?.ar ?? '')) : t(k))} ready saved={work} onSave={c => setWork(c)} onBack={() => setView('home')}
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

        {styleFor && <StylePicker title={styleFor.title} onClose={() => setStyleFor(null)}
            onPlay={(m) => { const c = styleFor.content; setStyleFor(null); playContent(c, m === 'team'); }}
            onTeam={(m) => { setWork(styleFor.content); setSoloPen(m === 'solo'); setStyleFor(null); setView('team'); }}
            onOpenGame={(id, m) => {
                const words = styleFor.content.words.map((w) => [w.de, w.mean]);
                const code = encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify(words)))));
                window.open(api.apiBase() + '/g/' + id + '#w=' + code + '&m=' + m, '_blank', 'noopener,noreferrer');
            }}
            onShare={styleFor.pub ? () => { window.open(waShare('لعبة ألماني من ' + brandName() + ': ' + api.studentLink(styleFor.pub as string)), '_blank', 'noopener,noreferrer'); } : undefined} />}

        {setDraft && setMode === 'games' && <StylePicker title={setDraft.title} onClose={() => setSetDraft(null)}
            onPlay={(m) => { const c = setDraft.content; setSetDraft(null); playContent(c, m === 'team'); }}
            onTeam={(m) => { setWork(setDraft.content); setSoloPen(m === 'solo'); setSetDraft(null); setView('team'); }}
            onOpenGame={(id, m) => {
                const words = setDraft.content.words.map((w) => [w.de, w.mean]);
                const code = encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify(words)))));
                window.open(api.apiBase() + '/g/' + id + '#w=' + code + '&m=' + m, '_blank', 'noopener,noreferrer');
            }}
            onShare={setDraft.pub ? () => { window.open(waShare('لعبة ألماني من ' + brandName() + ': ' + api.studentLink(setDraft.pub as string)), '_blank', 'noopener,noreferrer'); } : undefined} />}

        {setDraft && setMode === 'learn' && <SetViewer title={setDraft.title} content={setDraft.content} onClose={() => setSetDraft(null)}
            onPlay={(m) => { const c = setDraft.content; setSetDraft(null); playContent(c, m === 'team'); }}
            onTeam={(m) => { setWork(setDraft.content); setSoloPen(m === 'solo'); setSetDraft(null); setView('team'); }}
            onOpenGame={(id, m) => {
                const words = setDraft.content.words.map((w) => [w.de, w.mean]);
                const code = encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify(words)))));
                window.open(api.apiBase() + '/g/' + id + '#w=' + code + '&m=' + m, '_blank', 'noopener,noreferrer');
            }}
            onShare={setDraft.pub ? () => { window.open(waShare('لعبة ألماني من ' + brandName() + ': ' + api.studentLink(setDraft.pub as string)), '_blank', 'noopener,noreferrer'); } : undefined} />}

        {view === 'team' && <TeamPlay content={work} solo={soloPen} onBack={() => setView('home')} />}

        {view === 'play' && <>
            <Game t={t} lang={rl} teams={quizTeams ? [T('الفريق أ'), T('الفريق ب')] : undefined} onDone={(won, xp, missed, pts) => {
                setTeamRes(pts || null);
                const stars = !won ? 0 : missed.length === 0 ? 3 : missed.length <= 2 ? 2 : 1;
                setOutcome({ won, xp, missed: missed as Outcome['missed'], stars });
                setView('end');
            }} onQuit={() => setView('home')} />
        </>}

        {view === 'end' && <End t={t} lang={rl} o={outcome as never} team={teamRes ? { names: [T('الفريق أ'), T('الفريق ب')], pts: teamRes, label: T(' كسب'), draw: T('تعادل') } : undefined} onAgain={() => setView('play')} onHome={() => setView('home')} />}



        {brand}
    </div>;
}
