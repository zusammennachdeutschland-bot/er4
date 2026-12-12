import { Fragment, useEffect, useMemo, useState } from 'react';
import { Ic } from '../kit';
import type { Ex } from './data';
import * as api from './api';

export type Word = { de: string; mean: string; em?: string; pl?: string; ex?: string; exAr?: string };
export type Custom = { words: Word[]; odd: { w: string[]; o: number }[]; sents: string };
export const EMPTY: Custom = { words: [{ de: '', mean: '' }, { de: '', mean: '' }], odd: [], sents: '' };
export const MAX_WORDS = 100, MAX_ODD = 4, MAX_SENTS = 6;

export const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
export const normCase = (s: string) => s.trim().replace(/\s+/g, ' ').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss');
export const normSent = (s: string) => normCase(s).replace(/[.!?,;:]+/g, '').replace(/ +/g, ' ').trim();
const shuf = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

export const clean = (c: Custom): Custom => ({
    words: c.words.map(w => {
        const o: Word = { de: w.de.trim(), mean: w.mean.trim() };
        const em = (w.em || '').trim().slice(0, 8), pl = (w.pl || '').trim().slice(0, 40), ex = (w.ex || '').trim().slice(0, 120), exAr = (w.exAr || '').trim().slice(0, 120);
        if (em) o.em = em; if (pl) o.pl = pl; if (ex) o.ex = ex; if (exAr) o.exAr = exAr;
        return o;
    }).filter(w => w.de && w.mean).slice(0, MAX_WORDS),
    odd: c.odd.map(q => ({ w: q.w.map(x => x.trim()), o: q.o })).filter(q => q.w.length === 4 && q.w.every(Boolean)).slice(0, MAX_ODD),
    sents: c.sents.split('\n').map(s => s.trim()).filter(s => s.split(' ').length >= 2).slice(0, MAX_SENTS).join('\n'),
});
export const playable = (c: Custom) => c.words.length >= 2 || c.odd.length > 0 || c.sents.length > 0;
export const encode = (c: Custom) => btoa(unescape(encodeURIComponent(JSON.stringify(c))));
export const decode = (s: string): Custom | null => {
    try {
        const j = JSON.parse(decodeURIComponent(escape(atob(s.trim()))));
        if (!j || !Array.isArray(j.words) || !Array.isArray(j.odd) || typeof j.sents !== 'string') return null;
        return clean(j);
    } catch { return null; }
};

// Learning sequence per word, in rounds: 1 meet the word (see + hear, not scored), 2 hear and pick, 3 pick the word that matches the meaning,
// 4 to 6 missing 1 / 2 / 3 letters, 7 write the whole word. A masking level only runs for words long enough to keep at least one letter visible,
// so short words (Ei, Tee) skip the levels that would hide the whole word.
export function buildPlan(c0: Custom): Ex[] {
    const c = clean(c0), W = c.words, plan: Ex[] = [];
    if (W.length >= 2) {
        const letters = (w: string) => [...w].map((ch, i) => (/\p{L}/u.test(ch) ? i : -1)).filter(i => i >= 0);
        for (const w of W) plan.push({ k: 'intro', word: w.de, mean: w.mean });
        for (const w of shuf(W)) {
            const others = shuf(W.filter(x => x !== w)).slice(0, 3).map(x => x.de);
            plan.push({ k: 'listen', audio: 'say:' + w.de, answer: w.de, options: [w.de, ...others] });
        }
        for (const w of shuf(W)) {
            const others = shuf(W.filter(x => x !== w && x.mean !== w.mean)).slice(0, 3).map(x => x.de);
            plan.push({ k: 'meaning', word: w.de, mean: w.mean, options: [w.de, ...others] });
        }
        for (const n of [1, 2, 3]) {
            for (const w of shuf(W)) {
                const L = letters(w.de);
                if (L.length - n < 1) continue;
                const idxs = shuf(L).slice(0, n).sort((x, y) => x - y);
                plan.push({ k: 'missing', word: w.de, mean: w.mean, idx: idxs[0], idxs });
            }
        }
        for (const w of shuf(W)) plan.push({ k: 'spell', word: w.de, mean: w.mean });
    }
    for (const q of c.odd) plan.push({ k: 'odd', options: q.w, answer: q.w[q.o] });
    for (const s of c.sents.split('\n').filter(Boolean)) {
        const toks = s.split(' ');
        let sh = shuf(toks), n = 0;
        while (sh.join(' ') === toks.join(' ') && n++ < 10) sh = shuf(toks);
        plan.push({ k: 'sent', sentence: s, tokens: sh });
    }
    return plan;
}

type T = (k: string) => string;

const EMO = /\p{Extended_Pictographic}/u;
const GEM_PROMPT = `I am a German teacher for Arabic-speaking children. Turn the words below into a vocabulary list.
Reply with ONLY the lines, one word per line, in exactly this format with the | symbol. No numbering, no table, no bold, no headings, no extra text:
German word with article | Arabic meaning | plural | short simple German example sentence (level A1) | one fitting emoji
Example:
der Tisch | الطاولة | die Tische | Der Tisch ist groß. | 🪑
Rules: nouns always with der/die/das. Verbs in the infinitive without an article. If a word has no plural write - . Keep Arabic meanings short and for children.
My words (or the photo I attach):
`;
export const isSentence = (x?: string) => !!x && x.trim().split(/\s+/).length >= 3;
export function parsePaste(text: string): Word[] {
    const out: Word[] = [];
    for (let raw of text.split(/\r?\n/)) {
        let l = raw.replace(/[*_`#]/g, '').replace(/^\s*(?:[-•▪●]|\d+[.)])\s+/, '').trim();
        if (!l || /^[\s|:\-–—]+$/.test(l)) continue;
        l = l.replace(/^\|/, '').replace(/\|\s*$/, '');
        let parts = l.includes('|') ? l.split('|') : l.includes('\t') ? l.split('\t') : /[;؛]/.test(l) ? l.split(/[;؛]/) : l.split(/\s+[–—-]\s+|\s*=\s*/);
        parts = parts.map(x => x.trim());
        if (parts.length < 2) continue;
        const [de, mean, ...rest] = parts;
        if (!de || !mean || /^(deutsch|german|wort|الألماني|ألماني)$/i.test(de)) continue;
        const w: Word = { de: de.slice(0, 30), mean: mean.slice(0, 40) };
        for (const x of rest) {
            if (!x || x === '-' || x === '–' || x === '—') continue;
            if (EMO.test(x) && x.length <= 8 && !w.em) w.em = x.slice(0, 8);
            else if (!w.pl && /^(die|der|das)\s+\S+/i.test(x) && x.split(' ').length <= 3) w.pl = x.slice(0, 40);
            else if (!w.pl && !w.ex && /^[A-ZÄÖÜ][\wäöüßÄÖÜ-]*$/.test(x)) w.pl = 'die ' + x.slice(0, 36);
            else if (!w.ex && /[a-zäöüß]/i.test(x)) w.ex = x.slice(0, 120);
        }
        if (w.ex && !w.em) { const m = /^(.*?)\s*(\p{Extended_Pictographic}\uFE0F?)\s*$/u.exec(w.ex); if (m && m[1]) { w.ex = m[1]; w.em = m[2]; } }
        out.push(w);
    }
    return out;
}
export function Creator({ t, ready, saved, onSave, onPlay, onBack, onPublish, publishText }: { t: T; ready: boolean; saved: Custom; onSave: (c: Custom) => void; onPlay: (c: Custom) => void; onBack: () => void; onPublish?: (c: Custom) => void; publishText?: string }) {
    const [d, setD] = useState<Custom>(EMPTY);
    const [loaded, setLoaded] = useState(false);
    const [code, setCode] = useState('');
    const [msg, setMsg] = useState('');
    useEffect(() => { if (ready && !loaded) { setLoaded(true); if (saved && saved.words) setD({ ...EMPTY, ...saved, words: saved.words.length ? saved.words : EMPTY.words }); } }, [ready]);
    const [openW, setOpenW] = useState<number | null>(null);
    const [paste, setPaste] = useState('');
    const [pasteMsg, setPasteMsg] = useState('');
    const addWords = (ws: Word[]) => {
        if (!ws.length) { setPasteMsg('Keine Zeile erkannt · ما لقيتش سطور مفهومة. كل سطر: الكلمة | المعنى'); return; }
        const have = new Set(d.words.map(w => norm(w.de)));
        const fresh = ws.filter(w => { const k = norm(w.de); if (have.has(k)) return false; have.add(k); return true; });
        const base = d.words.filter(w => w.de.trim() || w.mean.trim());
        const room = MAX_WORDS - base.length, add = fresh.slice(0, Math.max(0, room));
        setD({ ...d, words: [...base, ...add] });
        setPasteMsg('✓ ' + add.length + ' Wörter · كلمة اتضافت' + (ws.length - add.length > 0 ? ' · ' + (ws.length - add.length) + ' اتخطّت (مكررة أو زيادة عن ' + MAX_WORDS + ')' : ''));
        return add.length;
    };
    const doPaste = () => { if (addWords(parsePaste(paste))) setPaste(''); };
    const [aiWords, setAiWords] = useState('');
    const [aiBusy, setAiBusy] = useState(false);
    const runAi = async (image?: string) => {
        setAiBusy(true); setPasteMsg('⏳ KI arbeitet · الذكاء الاصطناعي بيشتغل…');
        try {
            const r = await api.aiFill(aiWords, image);
            if (r.lines) { if (addWords(parsePaste(r.lines))) setAiWords(''); setPasteMsg(m => m + ' · راجع الكلمات قبل الحفظ (الـAI ممكن يغلط)'); }
            else setPasteMsg(r.error === 'quota' ? 'Tageslimit erreicht · الحصة المجانية خلصت النهاردة، جرّب بكرة' : r.error === 'ai-failed' ? 'KI antwortet gerade nicht · الـAI مش بيرد، جرّب تاني' : 'Fehler · حصلت مشكلة (' + r.error + ')');
        } catch (e) { setPasteMsg(e instanceof api.AuthError ? 'Zuerst Lehrer-Login (Spiele-Tab) · سجّل دخول المدرس الأول' : 'Kein Internet · مفيش نت'); }
        setAiBusy(false);
    };
    const fixSentences = async () => {
        const need = d.words.filter(w => w.de.trim() && (!isSentence(w.ex) || !w.pl && /^(der|die|das)\s/i.test(w.de.trim()) || !w.em)).slice(0, 30);
        if (!need.length) { setPasteMsg('✓ كل الكلمات عندها جمل'); return; }
        setAiBusy(true); setPasteMsg('⏳ KI schreibt Sätze · الـAI بيكتب الجمل…');
        try {
            const r = await api.aiFill(need.map(w => w.de.trim()).join('\n'));
            if (!r.lines) { setPasteMsg(r.error === 'quota' ? 'Tageslimit erreicht · الحصة المجانية خلصت النهاردة' : 'KI antwortet gerade nicht · جرّب تاني'); setAiBusy(false); return; }
            const got = new Map(parsePaste(r.lines).map(w => [norm(w.de), w]));
            let n = 0;
            setD(cur => ({ ...cur, words: cur.words.map(w => {
                const g = got.get(norm(w.de)); if (!g) return w;
                const o = { ...w };
                if (!isSentence(o.ex) && g.ex && isSentence(g.ex)) { o.ex = g.ex; n++; }
                if (!o.pl && g.pl) o.pl = g.pl;
                if (!o.em && g.em) o.em = g.em;
                if (isSentence(w.ex) === false && w.ex && !g.ex) o.ex = w.ex;
                return o;
            }) }));
            setPasteMsg('✓ جمل اتضافت لـ ' + got.size + ' كلمة · راجعها قبل الحفظ (الـAI ممكن يغلط)');
        } catch (e) { setPasteMsg(e instanceof api.AuthError ? 'Zuerst Lehrer-Login (Spiele-Tab) · سجّل دخول المدرس الأول' : 'Kein Internet · مفيش نت'); }
        setAiBusy(false);
    };
    const pickPhoto = (f: File | undefined) => {
        if (!f) return;
        const url = URL.createObjectURL(f), img = new Image();
        img.onload = () => {
            const k = Math.min(1, 1100 / Math.max(img.width, img.height)), c = document.createElement('canvas');
            c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
            c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
            void runAi(c.toDataURL('image/jpeg', 0.7));
        };
        img.onerror = () => { URL.revokeObjectURL(url); setPasteMsg('Bild nicht lesbar · الصورة مش مقروءة'); };
        img.src = url;
    };
    const setW = (i: number, f: 'de' | 'mean' | 'em' | 'pl' | 'ex' | 'exAr', v: string) => setD({ ...d, words: d.words.map((w, j) => (j === i ? { ...w, [f]: v } : w)) });
    const setO = (i: number, j: number | 'o', v: string | number) => setD({ ...d, odd: d.odd.map((q, k) => (k !== i ? q : j === 'o' ? { ...q, o: v as number } : { ...q, w: q.w.map((x, m) => (m === j ? (v as string) : x)) })) });
    const cl = useMemo(() => clean(d), [d]);
    const ok = playable(cl);
    return <main className="dg-main dg-cr">
        <h1 className="dg-h1">✏️ {t('cr_title')}</h1>
        <p className="dg-sub">{t('cr_sub')}</p>
        <p className="dg-hint">{t('cr_voice')}</p>
        <h2 className="dg-h2">{t('cr_words')}</h2>
        <details className="dg-paste">
            <summary>📋 Wörter einfügen · الصق قايمة كلمات</summary>
            <div className="dg-ai">
                <strong>✨ KI ausfüllen · املا بالذكاء الاصطناعي</strong>
                <p className="dg-hint">{'اكتب الكلمات الألماني (كلمة في كل سطر) أو صوّر صفحة الكتاب، والـAI يكتب المعنى والجمع والجملة والإيموجي. محتاج دخول المدرس ونت. لازم تراجع النتيجة.'}</p>
                <textarea dir="ltr" lang="de" rows={3} aria-label="KI Wörter" placeholder={'Tisch\nBauernhaus\nlaufen'} value={aiWords} onChange={e => setAiWords(e.target.value)} />
                <div className="dg-btns2">
                    <button type="button" className="dg-ghost" disabled={aiBusy || !aiWords.trim()} onClick={() => void runAi()}>✨ Aus Wörtern · من الكلمات</button>
                    <button type="button" className="dg-ghost" disabled={aiBusy} onClick={() => void fixSentences()}>🧩 Sätze ergänzen · كمّل الجمل الناقصة</button>
                    <label className={'dg-ghost dg-file' + (aiBusy ? ' off' : '')}>📷 كاميرا<input type="file" accept="image/*" capture="environment" hidden disabled={aiBusy} onChange={e => { pickPhoto(e.target.files?.[0]); e.target.value = ''; }} /></label>
                    <label className={'dg-ghost dg-file' + (aiBusy ? ' off' : '')}>🖼️ من الصور<input type="file" accept="image/*" hidden disabled={aiBusy} onChange={e => { pickPhoto(e.target.files?.[0]); e.target.value = ''; }} /></label>
                </div>
            </div>
            <p className="dg-hint">{'اطلب من Gemini القايمة بالشكل ده، وبعدين الصقها هنا. كل سطر: كلمة | معنى | جمع | جملة | إيموجي (الأهم أول اتنين).'}</p>
            <textarea dir="ltr" rows={4} readOnly aria-label="Gemini prompt" value={GEM_PROMPT} onFocus={e => e.currentTarget.select()} />
            <button type="button" className="dg-ghost" onClick={() => { void navigator.clipboard?.writeText(GEM_PROMPT); setPasteMsg('✓ Prompt kopiert · البرومبت اتنسخ'); }}>📄 Prompt kopieren · انسخ البرومبت</button>
            <textarea dir="auto" rows={5} aria-label="Einfügen" placeholder={'der Tisch | الطاولة | die Tische | Der Tisch ist groß. | 🪑'} value={paste} onChange={e => setPaste(e.target.value)} />
            <button type="button" className="dg-ghost" disabled={!paste.trim()} onClick={doPaste}>➕ Hinzufügen · ضيف الكلمات</button>
            {pasteMsg && <p className="dg-hint" role="status">{pasteMsg}</p>}
        </details>
        {d.words.map((w, i) => <Fragment key={i}><div className="dg-row">
            <input dir="ltr" lang="de" aria-label={t('cr_de')} placeholder={t('cr_de')} value={w.de} maxLength={30} onChange={e => setW(i, 'de', e.target.value)} />
            <input dir="auto" aria-label={t('cr_mean')} placeholder={t('cr_mean')} value={w.mean} maxLength={40} onChange={e => setW(i, 'mean', e.target.value)} />
            <button type="button" className="dg-x2" aria-label="Details" aria-expanded={openW === i} onClick={() => setOpenW(openW === i ? null : i)}>{openW === i || w.em || w.pl || w.ex ? '▾' : '⋯'}</button>
            <button type="button" className="dg-x2" aria-label={t('cr_del')} onClick={() => setD({ ...d, words: d.words.filter((_, j) => j !== i) })}>✕</button>
        </div>
        {openW === i && <div className="dg-det">
            <div className="dg-row">
                <input aria-label="Emoji" placeholder="🏠" value={w.em || ''} maxLength={4} style={{ flex: '0 0 64px', textAlign: 'center' }} onChange={e => setW(i, 'em', e.target.value)} />
                <input dir="ltr" lang="de" aria-label="Plural" placeholder="Plural: die Häuser" value={w.pl || ''} maxLength={40} onChange={e => setW(i, 'pl', e.target.value)} />
            </div>
            <input dir="ltr" lang="de" aria-label="Beispielsatz" placeholder="Das Haus ist sehr groß." value={w.ex || ''} maxLength={120} onChange={e => setW(i, 'ex', e.target.value)} />
            <input dir="auto" aria-label="ترجمة الجملة" placeholder="ترجمة الجملة" value={w.exAr || ''} maxLength={120} onChange={e => setW(i, 'exAr', e.target.value)} />
            <p className="dg-hint">{'الأرتيكل (der/die/das) بيتقرا لوحده من «das Haus». الباقي اختياري.'}</p>
        </div>}
        </Fragment>)}
        {d.words.length < MAX_WORDS && <button type="button" className="dg-ghost" onClick={() => setD({ ...d, words: [...d.words, { de: '', mean: '' }] })}>{t('cr_add')}</button>}
        <h2 className="dg-h2">{t('cr_odd')}</h2>
        {d.odd.map((q, i) => <div className="dg-odd" key={i}>
            {q.w.map((x, j) => <div className="dg-orow" key={j}>
                <input type="radio" name={'odd' + i} aria-label={'odd ' + (j + 1)} checked={q.o === j} onChange={() => setO(i, 'o', j)} />
                <input dir="ltr" lang="de" placeholder={'Wort ' + (j + 1)} value={x} maxLength={30} onChange={e => setO(i, j, e.target.value)} />
            </div>)}
            <button type="button" className="dg-x2" aria-label={t('cr_del')} onClick={() => setD({ ...d, odd: d.odd.filter((_, k) => k !== i) })}>✕</button>
        </div>)}
        {d.odd.length < MAX_ODD && <button type="button" className="dg-ghost" onClick={() => setD({ ...d, odd: [...d.odd, { w: ['', '', '', ''], o: 3 }] })}>{t('cr_oddadd')}</button>}
        <h2 className="dg-h2">{t('cr_sents')}</h2>
        <textarea dir="ltr" lang="de" rows={3} placeholder="Ich heiße Ben." value={d.sents} maxLength={600} onChange={e => setD({ ...d, sents: e.target.value })} />
        <button type="button" className="dg-cta" disabled={!ok} onClick={() => { onSave(cl); onPlay(cl); }}>{t('cr_play')}</button>
        {onPublish && <button type="button" className="dg-cta dg-pub" disabled={!ok} onClick={() => onPublish(cl)}><Ic n="link" s={16} /> {publishText}</button>}
        {!ok && <p className="dg-hint">{t('cr_need')}</p>}
        <div className="dg-btns2">
            <button type="button" className="dg-ghost" onClick={() => { onSave(cl); setMsg(t('cr_saved')); }}>{t('cr_save')}</button>
            <button type="button" className="dg-ghost" onClick={() => { setCode(encode(cl)); setMsg(''); }}>{t('cr_make')}</button>
            <button type="button" className="dg-ghost" onClick={() => { const c = decode(code); if (c) { setD({ words: c.words.length ? c.words : EMPTY.words, odd: c.odd, sents: c.sents }); setMsg(t('cr_saved').replace(/.*/, '✓')); } else setMsg(t('cr_bad')); }}>{t('cr_load')}</button>
        </div>
        <textarea dir="ltr" rows={3} aria-label={t('cr_code')} placeholder={t('cr_code')} value={code} onChange={e => setCode(e.target.value)} />
        {msg && <p className="dg-hint" role="status">{msg}</p>}
        <button type="button" className="dg-link" onClick={onBack}>{t('cr_back')}</button>
    </main>;
}
