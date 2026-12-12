// Set viewer: a Glück-style 9-stage word trainer that runs on one saved game's words. Everything is local and offline.
// Stages: 1 learn, 2 true/false, 3 pick one of two, 4 pick from all, 5 syllables, 6 one missing letter,
// 7 two missing letters in sequence, 8 build the whole word, 9 trophy with review games.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Custom } from './creator';
import { T, Tf, isRtl } from '../i18n';

type W = Custom['words'][number];
type Item = { w: W; art: string; noun: string };

const ARTS = /^(der|die|das)\s+(.+)$/i;
const fixW = (w: W): W => { const ex = (w.ex || '').trim(); if (ex && ex.split(/\s+/).length < 3) { const o = { ...w }; delete o.ex; if (!o.pl && /^[A-ZÄÖÜ]/.test(ex)) o.pl = 'die ' + ex; return o; } return w; };
const parse = (w0: W): Item => { const w = fixW(w0); const m = ARTS.exec(w.de.trim()); return m ? { w, art: m[1].toLowerCase(), noun: m[2] } : { w, art: '', noun: w.de.trim() }; };
const shuf = <A,>(a: A[]): A[] => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const full = (it: Item) => (it.art ? it.art + ' ' : '') + it.noun;
const VOW = 'aeiouyäöüAEIOUYÄÖÜ';
const isV = (c: string) => VOW.includes(c);
const UNITS = ['sch', 'ch', 'ck', 'ph', 'th', 'qu', 'pf'];

// Rule-based German syllable split (good for everyday words, not a dictionary).
export function syllables(word: string): string[] {
    const w = word.replace(/\s+/g, '');
    const nuclei: [number, number][] = [];
    for (let i = 0; i < w.length;) {
        if (!isV(w[i])) { i++; continue; }
        let j = i + 1;
        const pair = w.slice(i, i + 2).toLowerCase();
        if (['ei', 'ie', 'au', 'eu', 'äu', 'ai', 'ey', 'ay', 'oo', 'ee', 'aa'].includes(pair)) j = i + 2;
        nuclei.push([i, j]); i = j;
    }
    if (nuclei.length < 2) return [w];
    const cuts: number[] = [];
    for (let k = 0; k < nuclei.length - 1; k++) {
        const a = nuclei[k][1], b = nuclei[k + 1][0];
        const cl = w.slice(a, b).toLowerCase();
        if (cl.length === 0) { cuts.push(a); continue; }
        if (cl.length === 1) { cuts.push(a); continue; }
        const unit = UNITS.find((u) => cl.endsWith(u));
        let onset = 1;
        if (unit) onset = unit.length; else if (cl.endsWith('st') || cl.endsWith('sp')) onset = 2;
        cuts.push(b - onset);
    }
    const out: string[] = []; let s = 0;
    for (const c of cuts) { out.push(w.slice(s, c)); s = c; }
    out.push(w.slice(s));
    return out.filter(Boolean);
}

import { nativeSpeak, nativeStop } from './nativeTts';
import CLIPS from './clipmap.json';
import SONNE_CLIPS from './sonne-clipmap.json';
// Speech: 1) a recorded clip from the course site when this exact word has one, 2) the phone's German voice (explicit voice pick),
// 3) a visible message. Failures are never silent: the sheet shows why nothing was heard.
const CLIP_BASE = 'https://dme-course.pages.dev/audio/m/';
const nk = (x: string) => x.trim().toLowerCase().replace(/\s+/g, ' ');
const CM: Record<string, string> = {};
for (const k of Object.keys(CLIPS)) CM[nk(k)] = CLIP_BASE + (CLIPS as Record<string, string>)[k] + '.mp3';
// Machine-made interim clips for the Sonnenschein words, hosted with the app updates (free). Course recordings win when both exist.
for (const k of Object.keys(SONNE_CLIPS)) if (!CM[nk(k)]) CM[nk(k)] = 'https://er4-ota.pages.dev/' + (SONNE_CLIPS as Record<string, string>)[k];
let aud: HTMLAudioElement | null = null;
let ttsTimer = 0, watch = 0;
let notify: ((m: string) => void) | null = null;
const deVoice = () => { try { const vs = window.speechSynthesis.getVoices(); return vs.find((v) => /^de[-_]DE/i.test(v.lang)) || vs.find((v) => /^de/i.test(v.lang)); } catch { return undefined; } };
try { window.speechSynthesis?.getVoices(); window.speechSynthesis?.addEventListener?.('voiceschanged', () => { /* voices ready */ }); } catch { /* none */ }
// Offline last resort: eSpeak (robotic but works for ANY typed word on a phone with no speech engine). Loaded only when needed.
type ME = { loadConfig: (c: unknown) => void; loadVoice: (v: unknown) => void; speak: (t: string, o: Record<string, unknown>, cb?: (ok: boolean) => void) => unknown; stop?: () => void };
let meP: Promise<ME> | null = null;
const loadMe = (): Promise<ME> => {
    if (!meP) meP = (async () => {
        const mod = await import('mespeak'); const m = ((mod as { default?: unknown }).default || mod) as ME;
        m.loadConfig((await import('mespeak/src/mespeak_config.json')).default); m.loadVoice((await import('mespeak/voices/de.json')).default);
        return m;
    })();
    return meP;
};
const TTS_BAD = 'er4.tts.bad';
const ttsKnownBad = () => { try { return localStorage.getItem(TTS_BAD) === '1'; } catch { return false; } };
const markTtsBad = () => { try { localStorage.setItem(TTS_BAD, '1'); } catch { /* ignore */ } };
function viaEspeak(txt: string, why: string) {
    void loadMe().then((m) => {
        let done = false;
        m.speak(txt, { voice: 'de', speed: 125, pitch: 45, amplitude: 100 }, (ok: boolean) => { done = true; if (ok === false) notify?.('espeak-fail:' + why); });
        window.setTimeout(() => { if (!done) notify?.(''); }, 300);
        notify?.('');
        try { document.body.dataset.audio = 'espeak:' + why; } catch { /* ignore */ }
    }).catch((e) => notify?.('no-audio:' + why + ':' + String(e).slice(0, 30)));
}
function viaTts(txt: string) {
    const ss = (typeof window !== 'undefined' ? window.speechSynthesis : undefined) as SpeechSynthesis | undefined;
    if (!ss || typeof SpeechSynthesisUtterance === 'undefined') { markTtsBad(); viaEspeak(txt, 'no-tts'); return; }
    if (ttsKnownBad()) { viaEspeak(txt, 'bad'); return; }
    try {
        const vs = ss.getVoices();
        if (vs.length && !deVoice()) { viaEspeak(txt, 'no-de-voice'); return; }
        ss.cancel(); window.clearTimeout(ttsTimer); window.clearTimeout(watch);
        let started = false;
        ttsTimer = window.setTimeout(() => {
            const u = new SpeechSynthesisUtterance(txt); u.lang = 'de-DE'; u.rate = 0.8;
            const v = deVoice(); if (v) u.voice = v;
            u.onstart = () => { started = true; window.clearTimeout(watch); notify?.(''); };
            u.onerror = (e) => { window.clearTimeout(watch); const c = (e as SpeechSynthesisErrorEvent).error; if (c !== 'canceled' && c !== 'interrupted') { markTtsBad(); viaEspeak(txt, 'err-' + c); } };
            ss.speak(u);
            watch = window.setTimeout(() => { if (!started && !ss.speaking) { markTtsBad(); viaEspeak(txt, 'silent'); } }, 2500);
        }, 30);
    } catch (e) { viaEspeak(txt, 'exc'); void e; }
}
function speak(txt: string) {
    if (!txt) return;
    try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
    nativeStop();
    try { aud?.pause(); } catch { /* ignore */ }
    const clip = CM[nk(txt)] || CM[nk(txt.replace(/^(der|die|das)\s+/i, ''))];
    if (clip) {
        try {
            if (!aud) aud = new Audio();
            aud.onerror = () => viaTts(txt);
            aud.src = clip;
            const pr = aud.play(); if (pr && pr.catch) pr.catch(() => viaTts(txt));
            return;
        } catch { /* fall through to the device voice */ }
    }
    if (nativeSpeak(txt, undefined, (why) => { void why; viaTts(txt); })) { try { document.body.dataset.audio = 'native'; } catch { /* ignore */ } notify?.(''); return; }
    viaTts(txt);
}
const audioMsg = (m: string) => 'مفيش صوت طلع على الموبايل ده · Kein Ton [' + m + ']';

const STAGES = ['📖', '✔️', '✌️', '🎯', '🧩', '🔤', '🔡', '✍️', '🏆'];
const GERMAN = 'ABCDEFGHIKLMNOPRSTUWZ';
const decoys = (ch: string, n: number, exclude: string[]) => {
    const up = ch === ch.toUpperCase() && ch !== ch.toLowerCase();
    const pool = shuf([...GERMAN.toLowerCase(), 'ä', 'ö', 'ü', 'ß']).filter((c) => !exclude.map((e) => e.toLowerCase()).includes(c));
    return pool.slice(0, n).map((c) => (up ? c.toUpperCase() : c));
};

import { useBackClose } from '../backstack';
export function SetViewer({ title, content, stars0 = 0, onClose, onPlay, onTeam, onShare, onOpenGame }: {
    title: string; content: Custom; stars0?: number; onClose: () => void; onPlay: (m: Mode) => void; onTeam: (m: Mode) => void; onShare?: () => void; onOpenGame?: (id: string, m: Mode) => void;
}) {
    useBackClose(true, onClose);
    const items = useMemo(() => content.words.filter((w) => w.de && w.mean).map(parse), [content]);
    const [stage, setStage] = useState(0);
    const [seed, setSeed] = useState(0);
    const [voice, setVoice] = useState(true);
    const [aMsg, setAMsg] = useState('');
    useEffect(() => { notify = setAMsg; return () => { notify = null; }; }, []);
    const [stars, setStars] = useState<number[]>(() => STAGES.map(() => 0));
    const [coins, setCoins] = useState(0);
    const bodyRef = useRef<HTMLDivElement>(null);
    useEffect(() => { bodyRef.current?.scrollTo?.({ top: 0 }); }, [stage, seed]);
    useEffect(() => () => { try { window.speechSynthesis?.cancel(); aud?.pause(); } catch { /* ignore */ } }, []);
    const say = (t: string) => { if (voice) speak(t); };
    const total = stars.reduce((a, b) => a + b, 0) + stars0;
    const finishStage = (st: number, correct: number, of: number) => {
        setCoins((c) => c + correct * 5);
        setStars((s) => s.map((x, i) => (i === st ? Math.max(x, of > 0 && correct / of >= 0.7 ? 1 : 0) : x)));
    };
    const go = (st: number) => { setStage(st); setSeed((n) => n + 1); };
    const sub = items.slice(0, 3).map((i) => i.noun).join(', ');

    return <div className="sv-overlay" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sv-sheet">
            <div className="sv-head">
                <span className="sv-logo">📖</span>
                <div className="sv-title"><strong dir="auto">{title}</strong><small dir="ltr">{sub}</small></div>
                <span className="sv-score">💰 {coins} ⭐ {total}</span>
                <button type="button" className={'sv-ib' + (voice ? ' on' : '')} aria-label={T('الصوت')} onClick={() => { setVoice((v) => !v); try { window.speechSynthesis?.cancel(); } catch { /* ignore */ } }}>{voice ? '🔊' : '🔇'}</button>
                <button type="button" className="sv-ib" aria-label={T('اخلط')} onClick={() => setSeed((n) => n + 1)}>🔀</button>
                <button type="button" className="sv-ib" aria-label={T('ابدأ من الأول')} onClick={() => { setStars(STAGES.map(() => 0)); setCoins(0); go(0); }}>↺</button>
                <button type="button" className="sv-ib" aria-label={T('اقفل')} onClick={onClose}>✕</button>
            </div>
            {aMsg && <p className="dg-audiobad" role="alert" dir="rtl">{aMsg === "" ? "" : audioMsg(aMsg)}</p>}
            <div className="sv-tabs">
                <button type="button" className="sv-tab on">📖 Wortschatz lernen ({items.length})</button>
                <button type="button" className="sv-tab" disabled>🎓 Grammatik-Lektion (0)</button>
            </div>
            <div className="sv-stages" role="tablist">
                {STAGES.map((e, i) => <button key={i} type="button" role="tab" aria-selected={stage === i} className={'sv-st' + (stage === i ? ' on' : '') + (stars[i] ? ' done' : '')} onClick={() => go(i)}>{e}</button>)}
            </div>
            <div className="sv-body" ref={bodyRef}>
                {items.length < 2 ? <p className="sv-empty">{T('ضيف كلمتين على الأقل في اللعبة عشان تشتغل هنا.')}</p>
                    : stage === 0 ? <Learn key={seed} items={items} say={say} onDone={() => { finishStage(0, 1, 1); go(1); }} />
                    : stage === 8 ? <Trophy title={title} coins={coins} total={total} onPlay={onPlay} onTeam={onTeam} onShare={onShare} onOpenGame={onOpenGame} onRestart={() => { setStars(STAGES.map(() => 0)); setCoins(0); go(0); }} />
                    : <Quiz key={stage + ':' + seed} stage={stage} items={items} say={say} onFinish={(c, o) => { finishStage(stage, c, o); go(stage + 1); }} />}
            </div>
        </div>
    </div>;
}

function Speaker({ onClick, small }: { onClick: () => void; small?: boolean }) {
    return <button type="button" className={'sv-spk' + (small ? ' sm' : '')} aria-label="Audio" onClick={onClick}>🔊</button>;
}

function Learn({ items, say, onDone }: { items: Item[]; say: (t: string) => void; onDone: () => void }) {
    const [i, setI] = useState(0);
    const it = items[i]; const w = it.w;
    useEffect(() => { say(full(it)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [i]);
    return <>
        <div className="sv-card">
            <div className="sv-count" dir={isRtl() ? 'rtl' : 'ltr'}><bdi>{Tf('كلمة {v0} من {v1}', { v0: i + 1, v1: items.length })}</bdi></div>
            {w.em ? <div className="sv-emoji">{w.em}</div> : null}
            <div className="sv-word" dir="ltr"><span>{full(it)}</span><Speaker onClick={() => speak(full(it))} /></div>
            {w.pl ? <div className="sv-plural" dir="ltr">Plural: <b>{w.pl}</b></div> : null}
            <div className="sv-mean" dir="auto">{w.mean}</div>
            {w.ex ? <div className="sv-ex">
                <small>{T('جملة توضيحية')}:</small>
                <div className="sv-ex-de" dir="ltr"><span>{w.ex}</span><Speaker small onClick={() => speak(w.ex || '')} /></div>
                {w.exAr ? <div className="sv-ex-ar" dir="auto">{w.exAr}</div> : null}
            </div> : null}
        </div>
        <div className="sv-foot">
            <button type="button" className="sv-prev" disabled={i === 0} onClick={() => setI(i - 1)}>‹ {T('الكلمة السابقة')}</button>
            <span className="sv-pos">{i + 1} / {items.length}</span>
            <button type="button" className="sv-next" onClick={() => (i + 1 < items.length ? setI(i + 1) : onDone())}>{i + 1 < items.length ? T('الكلمة التالية') : T('المرحلة التالية')} ›</button>
        </div>
    </>;
}

type Q =
    | { kind: 'tf'; it: Item; shown: Item; truth: boolean }
    | { kind: 'two' | 'all'; it: Item; opts: Item[] }
    | { kind: 'syl'; it: Item; parts: string[] }
    | { kind: 'miss'; it: Item; idx: number[]; opts: string[] }
    | { kind: 'word'; it: Item; letters: string[] };

const LEN_OK = (it: Item, min: number) => !/\s/.test(it.noun) && [...it.noun].length >= min;
function buildQs(stage: number, items: Item[]): Q[] {
    const ord = shuf(items);
    if (stage === 1) return ord.map((it) => { const truth = Math.random() < 0.5; const other = shuf(items.filter((x) => x !== it))[0] || it; return { kind: 'tf', it, shown: truth ? it : other, truth: truth || other === it } as Q; });
    if (stage === 2) return ord.map((it) => ({ kind: 'two', it, opts: shuf([it, shuf(items.filter((x) => x !== it))[0]]) }) as Q);
    if (stage === 3) return ord.map((it) => ({ kind: 'all', it, opts: shuf(items) }) as Q);
    if (stage === 4) return ord.filter((it) => !/\s/.test(it.noun) && syllables(it.noun).length >= 2).map((it) => ({ kind: 'syl', it, parts: syllables(it.noun) }) as Q);
    if (stage === 5) return ord.filter((it) => LEN_OK(it, 3)).map((it) => {
        const L = [...it.noun]; const pool = L.map((c, i) => (/\p{L}/u.test(c) ? i : -1)).filter((i) => i >= 0); const idx = pool[Math.floor(Math.random() * pool.length)];
        return { kind: 'miss', it, idx: [idx], opts: shuf([L[idx], ...decoys(L[idx], 4, [L[idx]])]) } as Q;
    });
    if (stage === 6) return ord.filter((it) => LEN_OK(it, 4)).map((it) => {
        const L = [...it.noun]; const starts: number[] = []; for (let i = 0; i < L.length - 1; i++) if (/\p{L}/u.test(L[i]) && /\p{L}/u.test(L[i + 1])) starts.push(i);
        const s = starts[Math.floor(Math.random() * starts.length)]; const two = [L[s], L[s + 1]];
        return { kind: 'miss', it, idx: [s, s + 1], opts: shuf([...two, ...decoys(two[0], 3, two)]) } as Q;
    });
    if (stage === 7) return ord.filter((it) => LEN_OK(it, 3) && [...it.noun].length <= 14).map((it) => ({ kind: 'word', it, letters: shuf([...it.noun]) }) as Q);
    return [];
}
const PROMPT: Record<number, [string, string]> = {
    1: ['المرحلة الثانية: اختبار صح أم غلط', 'اختر صح أو غلط'],
    2: ['المرحلة الثالثة: الاختيار من إجابتين', 'اختر الإجابة المناسبة'],
    3: ['المرحلة الرابعة: الاختيار من جميع كلمات الـ Set', 'اختر من كل المجموعات'],
    4: ['المرحلة الخامسة: 🧩 Silben zusammensetzen (تركيب المقاطع)', 'تركيب المقاطع الصوتية'],
    5: ['المرحلة السادسة: 🔤 Fehlender Buchstabe (حرف ناقص واحد)', 'حدد الحرف الناقص'],
    6: ['المرحلة السابعة: 🔡 Buchstabenfolge (حروف متتالية)', 'حدد الحروف المتتالية بالترتيب'],
    7: ['المرحلة الثامنة: ✍️ Wort vervollständigen (تركيب الكلمة كاملة)', 'ركّب الكلمة كاملةً بالترتيب'],
};

function Quiz({ stage, items, say, onFinish }: { stage: number; items: Item[]; say: (t: string) => void; onFinish: (correct: number, of: number) => void }) {
    const qs = useMemo(() => buildQs(stage, items), [stage, items]);
    const [i, setI] = useState(0);
    const [correct, setCorrect] = useState(0);
    const [res, setRes] = useState<null | boolean>(null);
    const [pick, setPick] = useState<string>('');
    const [filled, setFilled] = useState<number[]>([]); // indexes of chips used, in order
    useEffect(() => { setRes(null); setPick(''); setFilled([]); }, [i]);
    const sylChips = useMemo(() => { const c = qs[i]; return c && c.kind === 'syl' ? shuf(c.parts) : []; }, [qs, i]);
    if (qs.length === 0) return <>
        <p className="sv-empty">{T('مفيش كلمات مناسبة للمرحلة دي (الكلمات قصيرة أو من أكتر من كلمة).')}</p>
        <div className="sv-foot"><span /><button type="button" className="sv-next" onClick={() => onFinish(0, 0)}>{T('المرحلة التالية')} ›</button></div>
    </>;
    const q = qs[i];
    const [ptitle, phint] = PROMPT[stage];
    const done = (ok: boolean) => { if (res !== null) return; setRes(ok); if (ok) setCorrect((c) => c + 1); };
    const last = i + 1 >= qs.length;
    const next = () => { if (last) onFinish(correct, qs.length); else setI(i + 1); };
    const w = q.it.w;
    const head = <div className="sv-qhead"><span className="sv-qtitle">{T(ptitle)}</span><span className="sv-pill">{i + 1} / {qs.length}</span></div>;
    const pic = <>{w.em ? <div className="sv-emoji sm">{w.em}</div> : null}<div className="sv-mean big" dir="auto">{w.mean}</div></>;
    let body: React.ReactNode = null;

    if (q.kind === 'tf') {
        body = <>{pic}
            <p className="sv-ask">{T('هل الكلمة الألمانية المطابقة هي')}:</p>
            <div className="sv-quote" dir="ltr">"{full(q.shown)}"</div>
            <div className="sv-tf">
                {[true, false].map((v) => {
                    const state = res === null ? '' : (v === q.truth ? ' ok' : (pick === String(v) ? ' bad' : ''));
                    return <button key={String(v)} type="button" className={'sv-tfb ' + (v ? 'yes' : 'no') + state} disabled={res !== null} onClick={() => { setPick(String(v)); done(v === q.truth); say(full(q.it)); }}>
                        <b>{v ? T('صح') : T('غلط')}</b><small>({v ? 'Richtig' : 'Falsch'})</small></button>;
                })}
            </div></>;
    } else if (q.kind === 'two' || q.kind === 'all') {
        body = <>{pic}
            <p className="sv-ask">{q.kind === 'two' ? T('اختر الكلمة الألمانية المناسبة') : T('ابحث عن الكلمة الصحيحة بين جميع الخيارات')}:</p>
            <div className={q.kind === 'two' ? 'sv-opts one' : 'sv-opts grid'}>
                {q.opts.map((o) => {
                    const state = res === null ? '' : (o === q.it ? ' ok' : (pick === o.w.de ? ' bad' : ''));
                    return <button key={o.w.de} type="button" dir="ltr" className={'sv-opt' + state} disabled={res !== null} onClick={() => { setPick(o.w.de); done(o === q.it); say(full(q.it)); }}><span>{full(o)}</span></button>;
                })}
            </div></>;
    } else if (q.kind === 'syl') {
        const chips = sylChips;
        const slots = q.parts.length;
        const cur = filled.map((ci) => chips[ci]);
        const submit = (arr: number[]) => { const got = arr.map((ci) => chips[ci]).join(''); done(got === q.parts.join('')); say(full(q.it)); };
        body = <>{pic}
            <p className="sv-ask" dir="auto">{T('اختر المقاطع الصوتية بالترتيب الصحيح لتكوين الكلمة')} ({Math.min(filled.length + 1, slots)}/{slots}):</p>
            <Slots art={q.it.art} slots={slots} cur={cur} res={res} want={q.parts} />
            <Chips chips={chips} used={filled} disabled={res !== null} onPick={(ci) => { const nf = [...filled, ci]; setFilled(nf); if (nf.length === slots) submit(nf); }} />
            {res === false ? <Reveal text={full(q.it)} /> : null}</>;
    } else if (q.kind === 'miss') {
        const L = [...q.it.noun];
        const want = q.idx.map((k) => L[k]);
        const chips = q.opts;
        const cur = filled.map((ci) => chips[ci]);
        const pat = L.map((c, k) => { const pos = q.idx.indexOf(k); if (pos < 0) return { c, hole: false, v: '' }; return { c, hole: true, v: cur[pos] || '', active: pos === cur.length }; });
        body = <>{pic}
            <p className="sv-ask">{q.idx.length === 1 ? T('اختر الحرف المناسب لإكمال الكلمة بشكل صحيح') : T('اختر الحروف المتتالية الناقصة بالتسلسل الصحيح') + ` (${Math.min(filled.length + 1, 2)}/2)`}:</p>
            <div className="sv-pat" dir="ltr">
                {q.it.art ? <span className="sv-art">{q.it.art}</span> : null}
                {pat.map((p, k) => p.hole
                    ? <span key={k} className={'sv-hole' + (res === null && (p as { active?: boolean }).active ? ' act' : '') + (res === true ? ' ok' : res === false ? ' bad' : '')}>{p.v || '_'}</span>
                    : <span key={k} className="sv-letter">{p.c}</span>)}
            </div>
            <Chips chips={chips} used={filled} disabled={res !== null} onPick={(ci) => { const nf = [...filled, ci]; setFilled(nf); if (nf.length === want.length) { done(nf.map((c) => chips[c]).join('') === want.join('')); say(full(q.it)); } }} />
            {res === false ? <Reveal text={full(q.it)} /> : null}</>;
    } else if (q.kind === 'word') {
        const L = [...q.it.noun];
        const cur = filled.map((ci) => q.letters[ci]);
        body = <>{pic}
            <p className="sv-ask">{T('اختر حروف الكلمة بالترتيب من البداية وحتى النهاية')}:</p>
            <Slots art={q.it.art} slots={L.length} cur={cur} res={res} want={L} />
            <Chips chips={q.letters} used={filled} disabled={res !== null} onPick={(ci) => { const nf = [...filled, ci]; setFilled(nf); if (nf.length === L.length) { done(nf.map((c) => q.letters[c]).join('') === L.join('')); say(full(q.it)); } }} />
            {res === false ? <Reveal text={full(q.it)} /> : null}</>;
    }

    return <>
        <div className="sv-card">{head}{body}
            {res !== null ? <div className={'sv-res ' + (res ? 'ok' : 'bad')} role="status">{res ? T('صح! ما شاء الله ✓') : T('مش صح، الإجابة الصحيحة فوق ✗')}</div> : null}
        </div>
        <div className="sv-foot">
            <span className="sv-hint">{T(phint)}</span>
            <button type="button" className="sv-next" disabled={res === null} onClick={next}>{last ? T('المرحلة التالية') : T('السؤال التالي')} ›</button>
        </div>
    </>;
}

function Chips({ chips, used, disabled, onPick }: { chips: string[]; used: number[]; disabled: boolean; onPick: (i: number) => void }) {
    return <div className="sv-chips" dir="ltr">{chips.map((c, i) => <button key={i} type="button" className="sv-chip" disabled={disabled || used.includes(i)} onClick={() => onPick(i)}>{c}</button>)}</div>;
}
function Slots({ art, slots, cur, res, want }: { art: string; slots: number; cur: string[]; res: boolean | null; want: string[] }) {
    return <div className="sv-pat wrap" dir="ltr">
        {art ? <span className="sv-art">{art}</span> : null}
        {Array.from({ length: slots }).map((_, k) => <span key={k} className={'sv-hole' + (res === null && k === cur.length ? ' act' : '') + (res === true ? ' ok' : res === false ? ' bad' : '')}>{cur[k] || (res === false ? want[k] : '_')}</span>)}
    </div>;
}
function Reveal({ text }: { text: string }) { return <div className="sv-reveal" dir="ltr">✓ {text}</div>; }

export const RACES: [string, string, string][] = [
    ['sonne3', '🚀', 'سباق الصواريخ'], ['sonne4', '🏎️', 'سباق العربيات'], ['sonne5', '⛰️', 'تسلّق الجبل'], ['sonne6', '✈️', 'سباق الطيارات'],
    ['schreibrallye4', '✍️', 'سباق الكتابة'], ['woerterdschungel5', '🌴', 'سباق الأدغال'], ['satzsprint6', '📝', 'سباق الجمل'], ['spielwahl', '🎁', 'Mystery Box و Bamboozle'], ['modalverben', '💪', 'Modalverben سباق'],
];
function Trophy({ title, coins, total, onPlay, onTeam, onShare, onOpenGame, onRestart }: { title: string; coins: number; total: number; onPlay: (m: Mode) => void; onTeam: (m: Mode) => void; onShare?: () => void; onOpenGame?: (id: string, m: Mode) => void; onRestart: () => void }) {
    return <>
        <div className="sv-trophy">
            <div className="sv-cup">🏆</div>
            <h3>{T('تهانينا يا بطل!')} 🎉</h3>
            <p>{T('أكملت مراحل التعلّم والتمارين لـ')} (<bdi dir="auto">{title}</bdi>)! {T('جمعت')} {total} {T('نجمة')} ⭐ · 💰 {coins}</p>
        </div>
        <h4 className="sv-h4">{T('اختر لعبة لمراجعة الكلمات')}:</h4>
        <GameCards cards={gameCards({ onPlay, onTeam, onShare, onOpenGame })} />
        <div className="sv-foot"><button type="button" className="sv-prev" onClick={onRestart}>↺ {T('إعادة الدراسة من البداية')}</button><span /></div>
    </>;
}

const GC_BG = ['linear-gradient(160deg,#6a3df0,#2a2d8f)', 'linear-gradient(160deg,#2fa56b,#0f5e4a)', 'linear-gradient(160deg,#e8683f,#8e1f4a)', 'linear-gradient(160deg,#2b8de0,#173f7a)', 'linear-gradient(160deg,#d6a31f,#7a4a12)', 'linear-gradient(160deg,#c94fa6,#5a2a8f)', 'linear-gradient(160deg,#14a3a3,#0f3d63)', 'linear-gradient(160deg,#f08a3c,#a3341f)'];
const ART: Record<string, string> = {
    play: new URL('./art/play.jpg', import.meta.url).href,
    team: new URL('./art/team.jpg', import.meta.url).href,
    share: new URL('./art/share.jpg', import.meta.url).href,
    sonne3: new URL('./art/sonne3.jpg', import.meta.url).href,
    sonne4: new URL('./art/sonne4.jpg', import.meta.url).href,
    sonne5: new URL('./art/sonne5.jpg', import.meta.url).href,
    sonne6: new URL('./art/sonne6.jpg', import.meta.url).href,
    modalverben: new URL('./art/modalverben.jpg', import.meta.url).href,
    schreibrallye4: new URL('./art/schreibrallye4.jpg', import.meta.url).href,
    woerterdschungel5: new URL('./art/woerterdschungel5.jpg', import.meta.url).href,
    satzsprint6: new URL('./art/satzsprint6.jpg', import.meta.url).href,
    spielwahl: new URL('./art/spielwahl.jpg', import.meta.url).href,
};
export type Mode = 'solo' | 'team';
type GCard = { key: string; em: string; title: string; sub: string; badge: string; onGo: (m: Mode) => void };
function GameCards({ cards }: { cards: GCard[] }) {
    const [mode, setMode] = useState<Mode>('solo');
    return <div className="gc-list">
        <div className="sv-mode" role="tablist">
            <button type="button" role="tab" aria-selected={mode === 'solo'} className={mode === 'solo' ? 'is-on' : ''} onClick={() => setMode('solo')}>🎮 {T('لوحدي')}</button>
            <button type="button" role="tab" aria-selected={mode === 'team'} className={mode === 'team' ? 'is-on' : ''} onClick={() => setMode('team')}>👑 {T('فريقين')}</button>
        </div>
        {cards.map((c, i) => <div key={c.key} className="gc-card">
        <div className="gc-banner" style={ART[c.key] ? { background: GC_BG[i % GC_BG.length] + ', #fff', backgroundImage: 'url(' + ART[c.key] + ')', backgroundSize: 'cover', backgroundPosition: 'center' } : { background: GC_BG[i % GC_BG.length] }}>
            <span className="gc-badge">{c.badge}</span>
            {!ART[c.key] && <span className="gc-em" aria-hidden="true">{c.em}</span>}
        </div>
        <div className="gc-title" dir="auto">{c.title} {c.em}</div>
        <div className="gc-sub" dir="auto">{c.sub}</div>
        <button type="button" className="gc-go" onClick={() => c.onGo(mode)}>{T('ابدأ اللعبة')}</button>
    </div>)}</div>;
}
export function gameCards(o: { onPlay: (m: Mode) => void; onTeam: (m: Mode) => void; onShare?: () => void; onOpenGame?: (id: string, m: Mode) => void }): GCard[] {
    const out: GCard[] = [
        { key: 'play', em: '🎮', title: T('العب الكلمات'), sub: T('أسئلة متنوعة على كلمات الـ Set'), badge: '🎮 ' + T('فردي') + ' · 👑 ' + T('فريقين'), onGo: o.onPlay },
        { key: 'team', em: '⚽', title: T('ماتش ضربات الجزاء'), sub: T('كل إجابة صح جون'), badge: '⚽ ' + T('فردي') + ' · 👑 ' + T('فريقين'), onGo: o.onTeam },
    ];
    if (o.onOpenGame) { const og = o.onOpenGame; for (const [id, em, nm] of RACES) out.push({ key: id, em, title: T(nm), sub: T('محتاجة نت'), badge: '🌐 ' + T('أونلاين') + ' · ' + T('فردي') + ' · ' + T('فريقين'), onGo: (m) => og(id, m) }); }
    return out;
}
export function StylePicker({ title, onClose, onPlay, onTeam, onShare, onOpenGame }: { title: string; onClose: () => void; onPlay: (m: Mode) => void; onTeam: (m: Mode) => void; onShare?: () => void; onOpenGame?: (id: string, m: Mode) => void }) {
    useBackClose(true, onClose);
    return <div className="sv-overlay" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sv-sheet">
            <div className="sv-head">
                <div className="sv-title"><strong dir="auto">{title}</strong><small dir="auto">{T('اختر شكل اللعبة')}</small></div>
                <button type="button" className="sv-ib" aria-label="close" onClick={onClose}>✕</button>
            </div>
            <div className="sv-body"><GameCards cards={gameCards({ onPlay, onTeam, onShare, onOpenGame })} /></div>
        </div>
    </div>;
}
