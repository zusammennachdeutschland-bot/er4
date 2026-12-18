import { useEffect, useMemo, useRef, useState } from 'react';
import { nativeSpeak } from './nativeTts';
import { wordPic } from './pics';
import { AUDIO_BY_TEXT, LINES, LS, WORDS } from './data';
import type { Ex, Lang } from './data';
import { normCase, normSent } from './creator';
// er4 games integration: teacher-made games use the device German voice ('say:' keys).
// Recorded lesson clips and lesson images belong to the learning app and are not bundled here.
const AUDIO: Record<string, string> = {};
const IMGS: Record<string, string> = {};

export const UI: Record<string, { en: string; ar: string }> = {
    unit: { en: 'A1 · Lesson 1', ar: 'A1 · الدرس ١' },
    title: { en: 'Hallo! Meet Anna and Ben', ar: 'Hallo! قابل آنا وبن' },
    sub: { en: 'Greet people, say your name, ask "How are you?" and say goodbye.', ar: 'سلّم على الناس، قول اسمك، اسأل "كيف حالك؟" وودّع.' },
    start: { en: 'Start lesson', ar: 'ابدأ الدرس' },
    s1: { en: 'Watch the dialogue', ar: 'شاهد الحوار' },
    s2: { en: 'Learn 10 phrases', ar: 'اتعلم ١٠ عبارات' },
    s3: { en: 'Play 10 challenges', ar: 'العب ١٠ تحديات' },
    next2: { en: 'Next: the phrases', ar: 'التالي: العبارات' },
    next3: { en: 'Start playing', ar: 'ابدأ اللعب' },
    playAll: { en: 'Play whole dialogue', ar: 'شغّل الحوار كله' },
    stop: { en: 'Stop', ar: 'إيقاف' },
    tapLine: { en: 'Tap a line to hear it. Tap the eye to show or hide the translation.', ar: 'اضغط على أي سطر لتسمعه. العين تظهر أو تخفي الترجمة.' },
    cont: { en: 'Continue', ar: 'كمّل' },
    skipall: { en: 'Skip all new words · play now', ar: 'تخطّي كل الكلمات · العب دلوقتي' },
    skip: { en: 'Skip · next now', ar: 'تخطّي · السؤال التالي دلوقتي' },
    check: { en: 'Check', ar: 'تأكد' },
    right: { en: 'Richtig!', ar: 'Richtig! صح' },
    wrong: { en: 'Not quite. Correct:', ar: 'مش دقيق. الصح:' },
    listenQ: { en: 'Listen. What do you hear?', ar: 'اسمع. إيه اللي سمعته؟' },
    foodQ: { en: 'What is this?', ar: 'ده إيه؟' },
    colorQ: { en: 'Which color is the ball?', ar: 'الكورة دي لونها إيه؟' },
    imgQ: { en: 'Which greeting fits the picture?', ar: 'أنهي تحية تناسب الصورة؟' },
    replyQ: { en: 'Anna says this. What does Ben answer?', ar: 'آنا بتقول كده. بن هيرد بإيه؟' },
    buildQ: { en: 'Build the sentence in German', ar: 'ركّب الجملة بالألماني' },
    matchQ: { en: 'Match the pairs. Be fast!', ar: 'وصّل الأزواج. بسرعة!' },
    chatQ: { en: 'You are Ben. Reply to Anna!', ar: 'أنت بن. رد على آنا!' },
    time: { en: 'Time', ar: 'الوقت' },
    won: { en: 'Lesson complete!', ar: 'خلصت الدرس!' },
    lost: { en: 'Out of hearts. Try again, you can do it.', ar: 'القلوب خلصت. جرّب تاني، تقدر.' },
    again: { en: 'Play again', ar: 'العب تاني' },
    review: { en: 'Review: what to remember', ar: 'مراجعة: اللي تفتكره' },
    missHeard: { en: 'You heard', ar: 'اللي سمعته' },
    missPic: { en: 'Picture', ar: 'الصورة' },
    missPairs: { en: 'Pairs', ar: 'الأزواج' },
    perfect: { en: 'No mistakes. Perfect!', ar: 'من غير أخطاء. ممتاز!' },
    soon: { en: 'More lessons are coming soon', ar: 'دروس تانية جاية قريب' },
    menuT: { en: 'Choose a lesson', ar: 'اختار درس' },
    menuS: { en: 'Short lessons: listen, build, match and chat. Get every answer right to move on.', ar: 'دروس قصيرة: اسمع، ركّب، وصّل وادردش. جاوب صح عشان تكمّل.' },
    nextLesson: { en: 'Next lesson', ar: 'الدرس اللي بعده' },
    allLessons: { en: 'All lessons', ar: 'كل الدروس' },
    back: { en: 'Back to lessons', ar: 'رجوع للدروس' },
    xp: { en: 'XP', ar: 'نقاط' },
    close: { en: 'Close', ar: 'إغلاق' },
    mistakes: { en: 'mistakes', ar: 'أخطاء' },
    miss_tf: { en: 'True or false', ar: 'صح ولا غلط' },
    miss_missing: { en: 'Missing letter', ar: 'الحرف الناقص' },
    miss_spell: { en: 'Spelling', ar: 'الكتابة' },
    miss_odd: { en: 'Odd one out', ar: 'الكلمة المختلفة' },
    miss_sent: { en: 'Sentence', ar: 'الجملة' },
    cr_menu: { en: 'Game creator', ar: 'صانع الألعاب' },
    cr_menuS: { en: 'Make your own game from your words', ar: 'اعمل لعبتك من كلماتك' },
    cr_title: { en: 'Game creator', ar: 'صانع الألعاب' },
    cr_sub: { en: 'Add your words. The game goes step by step: meet the word, hear and pick, match the meaning, missing 1, 2 and 3 letters, then write the whole word.', ar: 'ضيف كلماتك. اللعبة بتمشي خطوة خطوة: تتعرف على الكلمة، تسمع وتختار، تختار الكلمة اللي معناها كده، حرف ناقص وحرفين وتلاتة، وبعدين تكتب الكلمة كاملة.' },
    cr_words: { en: 'Words (at least 2)', ar: 'الكلمات (٢ على الأقل)' },
    cr_de: { en: 'German word', ar: 'الكلمة بالألماني' },
    cr_mean: { en: 'Meaning', ar: 'المعنى' },
    cr_add: { en: '+ Add word', ar: '+ ضيف كلمة' },
    cr_odd: { en: 'Was passt hier nicht? Tap the odd one out', ar: 'Was passt hier nicht؟ اختار الكلمة المختلفة' },
    cr_oddadd: { en: '+ Add question', ar: '+ ضيف سؤال' },
    cr_sents: { en: 'Arrange the sentence: one correct sentence per line', ar: 'رتّب الجملة: جملة صحيحة في كل سطر' },
    cr_play: { en: 'Play my game', ar: 'العب لعبتي' },
    cr_save: { en: 'Save', ar: 'احفظ' },
    cr_saved: { en: 'Saved on this device', ar: 'اتحفظ على الجهاز ده' },
    cr_code: { en: 'Share code', ar: 'كود المشاركة' },
    cr_make: { en: 'Make code', ar: 'اعمل كود' },
    cr_load: { en: 'Load code', ar: 'حمّل الكود' },
    cr_bad: { en: 'This code is not valid', ar: 'الكود ده مش صحيح' },
    cr_need: { en: 'Add at least 2 words, or an odd-one-out question, or a sentence.', ar: 'ضيف كلمتين على الأقل، أو سؤال الكلمة المختلفة، أو جملة.' },
    cr_voice: { en: 'Your words are read aloud by the phone\'s German voice.', ar: 'كلماتك بيقراها صوت الموبايل الألماني.' },
    cr_introq: { en: 'New word. Listen, then say it out loud.', ar: 'كلمة جديدة. اسمعها وبعدين قولها بصوت عالي.' },
    cr_newword: { en: 'New word', ar: 'كلمة جديدة' },
    cr_gotit: { en: 'Next word', ar: 'الكلمة اللي بعدها' },
    cr_meanq: { en: 'Which word means this?', ar: 'أنهي كلمة معناها ده؟' },
    cr_missqn: { en: 'Type the missing letters, in order', ar: 'اكتب الحروف الناقصة بالترتيب' },
    miss_meaning: { en: 'Meaning', ar: 'المعنى' },
    cr_tfq: { en: 'True or false?', ar: 'صح ولا غلط؟' },
    cr_true: { en: 'True', ar: 'صح' },
    cr_false: { en: 'False', ar: 'غلط' },
    cr_missq: { en: 'Type the missing letter', ar: 'اكتب الحرف الناقص' },
    cr_spellq: { en: 'Write the whole word', ar: 'اكتب الكلمة كاملة' },
    cr_oddq: { en: 'Was passt hier nicht?', ar: 'Was passt hier nicht؟ (إيه المختلف؟)' },
    cr_sentq: { en: 'Put the words in order', ar: 'رتّب الكلمات' },
    cr_hint: { en: 'Capital letters count: German nouns start with a capital (Haus). ä = ae, ö = oe, ü = ue, ß = ss also work.', ar: 'الحروف الكبيرة مهمة: الأسماء الألمانية بتبدأ بحرف كبير (Haus). ä = ae و ö = oe و ü = ue و ß = ss مقبولين.' },
    cr_back: { en: 'Back', ar: 'رجوع' },
    cr_del: { en: 'Delete', ar: 'احذف' },
    cr_send: { en: 'Send my result to my teacher (WhatsApp)', ar: 'ابعت نتيجتي للمدرس (واتساب)' },
    cr_name: { en: 'Your name', ar: 'اسمك' },
    cr_round: { en: 'Round', ar: 'مرحلة' },
    retry: { en: 'Retry round', ar: 'جولة إعادة' },
};

let el: HTMLAudioElement | null = null;
const note = (m: string) => { try { document.body.dataset.audio = m; document.dispatchEvent(new CustomEvent('dg-audio', { detail: m })); } catch { /* ignore */ } };
const textOf = (key: string) => { const hit = Object.entries(AUDIO_BY_TEXT).find(([, k]) => k === key); return hit ? hit[0] : ''; };
// Teacher-made words have no recorded clip: they are spoken by the device's own German voice (quality varies by phone).
// Visible handling when the phone has no German voice installed: warn once instead of
// letting a wrong-language voice pretend the German audio came from the device.
let deVoiceWarned = false;
function checkGermanVoice() {
    try {
        const ss = window.speechSynthesis;
        if (!ss || deVoiceWarned) return;
        const vs = ss.getVoices();
        if (vs.length && !vs.some((v) => (v.lang || '').toLowerCase().startsWith('de'))) {
            deVoiceWarned = true;
            document.dispatchEvent(new CustomEvent('dg-audio-novoice'));
        }
    } catch { /* ignore */ }
}
try { window.speechSynthesis?.addEventListener?.('voiceschanged', checkGermanVoice); } catch { /* ignore */ }
function speakText(txt: string, onEnd?: () => void, onFail?: () => void) {
    try { el?.pause(); } catch { /* ignore */ }
    if (nativeSpeak(txt, onEnd, () => { try { const ss = window.speechSynthesis; if (ss && txt) { ss.cancel(); const u = new SpeechSynthesisUtterance(txt); u.lang = 'de-DE'; u.rate = 0.8; u.onend = () => onEnd?.(); u.onerror = () => onFail?.(); ss.speak(u); return; } } catch { /* fall through */ } document.dispatchEvent(new CustomEvent('dg-audio-fail')); onFail?.(); })) { document.dispatchEvent(new CustomEvent('dg-audio-ok')); return; }
    checkGermanVoice();
    try {
        const ss = window.speechSynthesis;
        if (ss && txt) {
            ss.cancel();
            const u = new SpeechSynthesisUtterance(txt); u.lang = 'de-DE'; u.rate = 0.8;
            u.onstart = () => document.dispatchEvent(new CustomEvent('dg-audio-ok'));
            u.onend = () => onEnd?.();
            u.onerror = () => { document.dispatchEvent(new CustomEvent('dg-audio-fail')); onFail?.(); };
            ss.speak(u); return;
        }
    } catch { /* fall through */ }
    document.dispatchEvent(new CustomEvent('dg-audio-fail')); onFail?.();
}
// Reuses ONE audio element so a phone that unlocks sound on the first tap keeps it unlocked.
// If the sound cannot start, it never pretends it played: it tries the device voice, then reports the failure.
function play(key: string | undefined, onEnd?: () => void, onFail?: () => void) {
    if (key && key.startsWith('say:')) { speakText(key.slice(4), onEnd, onFail); return; }
    if (!key || !AUDIO[key]) { onEnd?.(); return; }
    let settled = false;
    const fail = (why: string) => {
        if (settled) return; settled = true;
        note('fail:' + key + ':' + why);
        const txt = textOf(key) || (LINES[key] ? LINES[key].de : WORDS[key] ? WORDS[key].de : '');
        try {
            const ss = window.speechSynthesis;
            if (ss && txt) {
                ss.cancel();
                const u = new SpeechSynthesisUtterance(txt); u.lang = 'de-DE'; u.rate = 0.8;
                u.onstart = () => document.dispatchEvent(new CustomEvent('dg-audio-ok'));
                u.onend = () => { note('tts-ended:' + key); onEnd?.(); };
                u.onerror = () => { note('tts-error:' + key); document.dispatchEvent(new CustomEvent('dg-audio-fail')); onFail?.(); };
                note('tts:' + key); ss.speak(u); return;
            }
        } catch { /* fall through */ }
        document.dispatchEvent(new CustomEvent('dg-audio-fail')); onFail?.();
    };
    try {
        if (!el) el = new Audio();
        const a = el;
        a.onended = null; a.onerror = null; a.onplaying = null;
        a.pause(); a.src = AUDIO[key]; a.currentTime = 0;
        a.onended = () => { if (settled) return; settled = true; note('ended:' + key + ':' + a.duration.toFixed(2)); onEnd?.(); };
        a.onerror = () => fail('error' + (a.error ? a.error.code : '?'));
        a.onplaying = () => { note('playing:' + key); document.dispatchEvent(new CustomEvent('dg-audio-ok')); };
        const p = a.play();
        if (p && p.catch) p.catch((e: unknown) => fail('blocked' + ((e as { name?: string })?.name || '')));
    } catch (e) { fail('exception'); }
}
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const gloss = (t: { en: string; ar: string }, l: Lang) => (l === 'ar' ? t.ar : t.en);
type Miss = { k: 'heard' | 'build' | 'match' | 'chat' | 'img' | 'reply' | 'tf' | 'meaning' | 'missing' | 'spell' | 'odd' | 'sent'; line?: string; de?: string; img?: string };
const missKey = (m: Miss) => m.k + (m.line || '') + (m.de || '');
const withGloss = (de: string, l: Lang) => { const hit = [...Object.values(WORDS), ...Object.values(LINES)].find(x => x.de.replace(/[!.]/g, '') === de.replace(/[!.]/g, '')); return hit ? de + ' (' + gloss(hit, l) + ')' : de; };

export function Speaker({ k, label = 'Listen', big }: { k?: string; label?: string; big?: boolean }) {
    return <button type="button" data-k={k} className={'dg-spk' + (big ? ' is-big' : '')} aria-label={label} onClick={() => play(k)}>🔊</button>;
}

export function AudioBanner({ lang }: { lang: Lang }) {
    const [bad, setBad] = useState(false);
    const [noVoice, setNoVoice] = useState(false);
    useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const f = () => { setBad(true); if (timer) clearTimeout(timer); timer = setTimeout(() => setBad(false), 8000); };
        const g = () => { if (timer) clearTimeout(timer); setBad(false); };
        document.addEventListener('dg-audio-fail', f); document.addEventListener('dg-audio-ok', g);
        const nv = () => { setNoVoice(true); if (timer) clearTimeout(timer); timer = window.setTimeout(() => { setBad(false); setNoVoice(false); }, 9000); };
        document.addEventListener('dg-audio-novoice', nv);
        return () => { if (timer) clearTimeout(timer); document.removeEventListener('dg-audio-fail', f); document.removeEventListener('dg-audio-ok', g); document.removeEventListener('dg-audio-novoice', nv); };
    }, []);
    if (!bad && !noVoice) return null;
    return <>
        {bad && <p className="dg-audiobad" role="alert">{lang === 'ar' ? 'الصوت ماشتغلش على الجهاز ده. اتأكد إن صوت الوسائط مفتوح والموبايل مش صامت، وبعدين دوس على أي جملة تاني.' : "Sound didn't start on this device. Check that media volume is up and the phone isn't on silent, then tap a line again."}</p>}
        {noVoice && <p className="dg-audiobad" role="alert">{lang === 'ar' ? 'صوت الألماني مش متثبت على الجهاز ده، فالنطق ممكن يطلع غلط. نزّل صوت الألماني من إعدادات الجهاز (تحويل النص إلى كلام) وبعدين جرّب تاني.' : 'No German voice is installed on this device, so pronunciation may be wrong. Install a German text-to-speech voice in the device settings, then try again.'}</p>}
    </>;
}

export const hooks: { onAnswer?: (q: string, a: string, ok: boolean) => void } = {};
type Item = Ex & { retry?: boolean; key: string };

export const customLesson = (plan: Ex[]) => ({ id: 'custom', unit: { en: '', ar: '' }, title: { en: 'My game', ar: 'لعبتي' }, sub: { en: '', ar: '' }, s2: { en: '', ar: '' }, s3: { en: '', ar: '' }, emoji: '✏️', review: true, dialogue: [], words: [], match: [], plan, chat: [] }) as unknown as typeof LS.cur;

export function Game({ t, lang, onDone, onQuit, teams }: { t: (k: string) => string; lang: Lang; onDone: (won: boolean, xp: number, missed: Miss[], pts?: [number, number]) => void; onQuit: () => void; teams?: [string, string] }) {
    const [queue, setQueue] = useState<Item[]>(() => LS.cur.plan.map((e, i) => ({ ...e, key: 'e' + i })));
    const [pos, setPos] = useState(0);
    const [xp, setXp] = useState(0);
    const [tp, setTp] = useState<[number, number]>([0, 0]);
    const missedRef = useRef<Miss[]>([]);
    const miss = (m: Miss) => { if (!missedRef.current.some(x => missKey(x) === missKey(m))) missedRef.current = [...missedRef.current, m]; };
    const [fb, setFb] = useState<null | { ok: boolean; answer: string }>(null);
    const total = LS.cur.plan.filter(e => e.k !== 'intro').length;
    const introTotal = LS.cur.plan.length - total;
    const item = queue[pos];
    const answered = (ok: boolean, answer: string, m: Miss) => {
        setFb({ ok, answer });
        if (teams && ok && !item.retry && item.k !== 'intro') { const tn = done % 2; setTp(p => (tn ? [p[0], p[1] + 1] : [p[0] + 1, p[1]])); }
        if (ok) { setXp(x => x + (item.retry ? 5 : 10)); { let n = 0; const tick = () => { if (el && !el.paused && !el.ended && n++ < 24) autoRef.current = window.setTimeout(tick, 250); else advanceRef.current(); }; autoRef.current = window.setTimeout(tick, 1100); } }
        else {
            miss(m);
            autoRef.current = window.setTimeout(() => advanceRef.current(), 3000);
            if (!item.retry) setQueue(q => [...q, { ...item, retry: true, key: item.key + 'r' }]);
        }
    };
    const advance = () => {
        window.clearTimeout(autoRef.current);
        setFb(null);
        if (pos + 1 >= queue.length) { onDone(true, xp + 20, missedRef.current, teams ? tp : undefined); return; }
        setPos(pos + 1);
    };
    const skipIntros = () => { window.clearTimeout(autoRef.current); const nx = queue.findIndex((q, i) => i > pos && q.k !== 'intro'); if (nx < 0) { onDone(true, xp, missedRef.current, teams ? tp : undefined); return; } setFb(null); setPos(nx); };
    const autoRef = useRef<number>(0);
    const advanceRef = useRef<() => void>(() => undefined);
    advanceRef.current = advance;
    useEffect(() => () => window.clearTimeout(autoRef.current), []);
    const fbRef = useRef<HTMLDivElement>(null);
    useEffect(() => { if (fb) fbRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [fb]);
    const done = queue.filter((_, i) => i < pos).filter(q => !q.retry && q.k !== 'intro').length;
    const introNo = queue.filter((_, i) => i <= pos).filter(q => q.k === 'intro').length;
    return <main className="dg-main dg-game">
        <div className="dg-top">
            <button type="button" className="dg-x" aria-label={t('close')} onClick={onQuit}>✕</button>
            <div className="dg-bar"><i style={{ width: Math.min(100, ((pos + (fb?.ok ? 1 : 0)) / queue.length) * 100) + '%' }} /></div>
        </div>
        {teams && item.k !== 'intro' && <div className="dg-tscore"><span className={done % 2 === 0 ? 'is-on' : ''}>{teams[0]}<b>{tp[0]}</b></span><span className={done % 2 === 1 ? 'is-on' : ''}>{teams[1]}<b>{tp[1]}</b></span></div>}
        <div className="dg-count">{item.k === 'intro' ? t('cr_newword') + ' ' + introNo + '/' + introTotal : Math.min(done + 1, total) + '/' + total}{item.retry ? ' · ' + t('retry') : ''} · ⚡ {xp}</div>
        <section key={item.key} className="dg-q">
            {item.k === 'listen' && <ChoiceEx q={t('listenQ')} audio={item.audio} options={item.options} answer={item.answer} fb={fb} onAnswer={a => { !item.retry && hooks.onAnswer?.(item.answer, a, a === item.answer); answered(a === item.answer, item.answer, { k: 'heard', de: item.answer }); }} />}
            {item.k === 'img' && <ChoiceEx q={t(item.q || 'imgQ')} img={IMGS[item.img]} options={item.options} answer={item.answer} fb={fb} onAnswer={a => answered(a === item.answer, item.answer, { k: 'img', img: item.img, de: item.answer })} />}
            {item.k === 'reply' && <ReplyEx t={t} lang={lang} item={item} fb={fb} onAnswer={a => answered(a === item.answer, item.answer, { k: 'reply', line: item.line, de: item.answer })} />}
            {item.k === 'build' && <BuildEx t={t} lang={lang} item={item} fb={fb} onAnswer={(ok, ans) => answered(ok, ans, { k: 'build', line: item.line })} />}
            {item.k === 'match' && <MatchEx t={t} lang={lang} fb={fb} onAnswer={(ok) => answered(ok, '', { k: 'match' })} />}
            {item.k === 'intro' && <IntroEx t={t} item={item} onNext={advance} onSkipAll={skipIntros} />}
            {item.k === 'meaning' && <ChoiceEx q={t('cr_meanq') + '  «' + item.mean + '»'} options={item.options} answer={item.word} fb={fb} onAnswer={a => { !item.retry && hooks.onAnswer?.(item.word, a, a === item.word); answered(a === item.word, item.word, { k: 'meaning', de: item.word }); }} />}
            {item.k === 'tf' && <TfEx t={t} item={item} fb={fb} lang={lang} onAnswer={(ok, v, r) => { !item.retry && hooks.onAnswer?.(item.de, item.mean + '|' + v, ok); answered(ok, r || (item.truth ? t('cr_true') : t('cr_false')), { k: 'tf', de: item.de + ' = ' + item.mean }); }} />}
            {item.k === 'missing' && <TypeEx t={t} mode="missing" item={item} fb={fb} onAnswer={(ok, v) => { !item.retry && hooks.onAnswer?.(item.word, ok ? item.word : v, ok); answered(ok, item.word, { k: 'missing', de: item.word }); }} />}
            {item.k === 'spell' && <TypeEx t={t} mode="spell" item={item} fb={fb} onAnswer={(ok, v) => { !item.retry && hooks.onAnswer?.(item.word, v, ok); answered(ok, item.word, { k: 'spell', de: item.word }); }} />}
            {item.k === 'odd' && <ChoiceEx q={t('cr_oddq')} options={item.options} answer={item.answer} fb={fb} onAnswer={a => { !item.retry && hooks.onAnswer?.(item.answer, a, a === item.answer); answered(a === item.answer, item.answer, { k: 'odd', de: item.answer }); }} />}
            {item.k === 'sent' && <BuildEx t={t} lang={lang} item={{ k: 'build', line: '', tokens: item.sentence.split(' '), extra: [] }} custom={item} fb={fb} onAnswer={(ok, ans, typed) => { !item.retry && hooks.onAnswer?.(item.sentence, typed || '', ok); answered(ok, item.sentence, { k: 'sent', de: item.sentence }); }} />}
            {item.k === 'chat' && <ChatEx t={t} lang={lang} fb={fb} onHeart={(m) => { miss(m); }} onFinish={ok => answered(ok, '', { k: 'match' })} />}
        </section>
        {fb && <div ref={fbRef} className={'dg-fb ' + (fb.ok ? 'is-ok' : 'is-bad')} role="status">
            <div className="dg-fbrow"><img className="dg-mascot" src={fb.ok ? IMG.mcorrect : IMG.mwrong} alt="" /><b>{fb.ok ? t('right') : (t('wrong') + (fb.answer ? ' ' + fb.answer : ''))}</b></div>
            <button type="button" className="dg-cta dg-skip" onClick={advance}>{t('skip')}</button>
        </div>}
    </main>;
}

function ChoiceEx({ q, audio, img, options, answer, fb, onAnswer }: { q: string; audio?: string; img?: string; options: string[]; answer: string; fb: null | { ok: boolean }; onAnswer: (a: string) => void }) {
    const opts = useMemo(() => shuffle(options), [options]);
    const [pick, setPick] = useState<string | null>(null);
    useEffect(() => { if (audio) play(audio); }, [audio]);
    return <>
        <h2 className="dg-qt">{q}</h2>
        {audio && <div className="dg-center"><Speaker k={audio} big /></div>}
        {img && <img className="dg-qimg" src={img} alt="Scene to name" />}
        <div className="dg-opts">
            {opts.map(o => { const pic = wordPic(o); return <button type="button" key={o} disabled={!!fb} className={'dg-opt' + (pic ? ' has-pic' : '') + (fb && o === answer ? ' is-right' : '') + (fb && pick === o && o !== answer ? ' is-wrong' : '')}
                onClick={() => { setPick(o); play(AUDIO_BY_TEXT[o] || 'say:' + o); onAnswer(o); }}>{pic ? <img className="dg-optpic" src={pic} alt="" loading="lazy" /> : null}<bdi dir="ltr">{o}</bdi></button>; })}
        </div>
    </>;
}

function ReplyEx({ t, lang, item, fb, onAnswer }: { t: (k: string) => string; lang: Lang; item: Extract<Ex, { k: 'reply' }>; fb: null | { ok: boolean }; onAnswer: (a: string) => void }) {
    const l = LINES[item.line];
    const opts = useMemo(() => shuffle(item.options), [item]);
    const [pick, setPick] = useState<string | null>(null);
    useEffect(() => { play(item.line); }, [item.line]);
    return <>
        <h2 className="dg-qt">{t('replyQ')}</h2>
        <div className="dg-chat"><div className="dg-bub is-a"><button type="button" onClick={() => play(item.line)}><small>👧 Anna 🔊</small><b>{l.de}</b><em>{gloss(l, lang)}</em></button></div></div>
        <div className="dg-opts">
            {opts.map(o => <button type="button" key={o} disabled={!!fb} className={'dg-opt' + (fb && o === item.answer ? ' is-right' : '') + (fb && pick === o && o !== item.answer ? ' is-wrong' : '')}
                onClick={() => { setPick(o); play(AUDIO_BY_TEXT[o] || 'say:' + o); onAnswer(o); }}><bdi dir="ltr">{o}</bdi></button>)}
        </div>
    </>;
}

function BuildEx({ t, lang, item, fb, onAnswer, custom }: { custom?: Extract<Ex, { k: 'sent' }>; t: (k: string) => string; lang: Lang; item: Extract<Ex, { k: 'build' }>; fb: null | { ok: boolean }; onAnswer: (ok: boolean, ans: string, typed?: string) => void }) {
    const l = LINES[item.line];
    const bank = useMemo(() => (custom ? custom.tokens : shuffle([...item.tokens, ...item.extra])).map((w, i) => ({ w, i })), [item]);
    const [chosen, setChosen] = useState<number[]>([]);
    const words = chosen.map(i => bank.find(b => b.i === i)!.w);
    const answer = item.tokens.join(' ');
    return <>
        <h2 className="dg-qt">{custom ? t('cr_sentq') : t('buildQ')}</h2>
        {custom ? <div className="dg-center"><Speaker k={'say:' + custom.sentence} big /></div> : <p className="dg-target">“{gloss(l, lang)}”</p>}
        <div dir="ltr" className="dg-tray" aria-label="Your sentence">
            {words.length === 0 && <span className="dg-ph">…</span>}
            {chosen.map(i => <button type="button" key={i} disabled={!!fb} className="dg-tok is-in" onClick={() => setChosen(chosen.filter(c => c !== i))}>{bank.find(b => b.i === i)!.w}</button>)}
        </div>
        <div dir="ltr" className="dg-bank">
            {bank.map(b => <button type="button" key={b.i} disabled={!!fb || chosen.includes(b.i)} className={'dg-tok' + (chosen.includes(b.i) ? ' is-used' : '')} onClick={() => setChosen([...chosen, b.i])}>{b.w}</button>)}
        </div>
        {!fb && <button type="button" className="dg-cta" disabled={words.length === 0} onClick={() => { const ok = custom ? normSent(words.join(' ')) === normSent(answer) : words.join(' ') === answer; play(custom ? 'say:' + custom.sentence : item.line); onAnswer(ok, answer, words.join(' ')); }}>{t('check')}</button>}
    </>;
}

function IntroEx({ t, item, onNext, onSkipAll }: { t: (k: string) => string; item: Extract<Ex, { k: 'intro' }>; onNext: () => void; onSkipAll: () => void }) {
    useEffect(() => { play('say:' + item.word); }, [item.word]);
    return <>
        <img className="dg-introart" src={IMG.intro} alt="" />
        <h2 className="dg-qt">{t('cr_introq')}</h2>
        <p className="dg-intro" dir="ltr"><bdi>{item.word}</bdi></p>
        <p className="dg-target"><bdi dir="auto">{item.mean}</bdi></p>
        <div className="dg-center"><Speaker k={'say:' + item.word} big /></div>
        <button type="button" className="dg-cta dg-skipall" onClick={onSkipAll}>{t('skipall')}</button>
        <button type="button" className="dg-ghost dg-nextone" onClick={onNext}>{t('cr_gotit')}</button>
    </>;
}


// 4-choice builders (every game question is multiple choice).
const VOW = ['a', 'e', 'i', 'o', 'u', 'ä', 'ö', 'ü'];
const CONS = ['b', 'd', 'f', 'g', 'h', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'w', 'z', 'ch', 'sch', 'ß'];
const isV = (c: string) => VOW.includes(c.toLowerCase());
function mutateWord(w: string): string[] {
    const out: string[] = []; const ch = [...w];
    const idx = ch.map((c, i) => (/\p{L}/u.test(c) ? i : -1)).filter(i => i >= 0);
    for (const i of shuffle(idx)) {
        const c = ch[i]; const pool = isV(c) ? VOW : CONS;
        const r = pool.filter(x => x !== c.toLowerCase());
        const n = r[Math.floor(Math.random() * r.length)];
        const m = [...ch]; m[i] = i === 0 || c !== c.toLowerCase() ? n.charAt(0).toUpperCase() + n.slice(1) : n;
        out.push(m.join(''));
        if (out.length >= 6) break;
    }
    return out;
}
function planPool(): { de: string; mean: string }[] {
    const seen = new Map<string, string>();
    for (const e of LS.cur.plan as unknown as { word?: string; mean?: string; de?: string; answer?: string }[]) {
        const de = e.word || e.de; if (de && e.mean && !seen.has(de)) seen.set(de, e.mean);
    }
    return [...seen].map(([de, mean]) => ({ de, mean }));
}
function pickOpts(correct: string, kind: 'word' | 'chunk' | 'mean' | 'sent', hideNum = 1): string[] {
    const set = new Set<string>([correct]);
    const pool = planPool();
    if (kind === 'word') { for (const w of shuffle(pool)) { if (set.size >= 4) break; if (w.de !== correct) set.add(w.de); } for (const m of mutateWord(correct)) { if (set.size >= 4) break; set.add(m); } }
    else if (kind === 'mean') { for (const w of shuffle(pool)) { if (set.size >= 4) break; if (w.mean !== correct) set.add(w.mean); } }
    else if (kind === 'chunk') {
        const v = isV(correct.charAt(0));
        for (let g = 0; g < 60 && set.size < 4; g++) { let c = ''; for (let k = 0; k < hideNum; k++) { const pl = (v ? VOW : CONS); c += pl[Math.floor(Math.random() * pl.length)]; } if (correct === correct.toUpperCase() && correct !== correct.toLowerCase()) c = c.toUpperCase(); else if (correct.charAt(0) !== correct.charAt(0).toLowerCase()) c = c.charAt(0).toUpperCase() + c.slice(1); set.add(c); }
    } else {
        const tk = correct.split(' ');
        for (let g = 0; g < 30 && set.size < 4 && tk.length > 1; g++) { const a = Math.floor(Math.random() * (tk.length - 1)); const m = [...tk]; [m[a], m[a + 1]] = [m[a + 1], m[a]]; set.add(m.join(' ')); }
        for (let g = 0; g < 30 && set.size < 4 && tk.length > 2; g++) set.add(shuffle(tk).join(' '));
    }
    return [...set].slice(0, 4);
}
function PickEx({ q, audio, target, blank, options, answer, fb, onAnswer }: { q: string; audio?: string; target?: string; blank?: string; options: string[]; answer: string; fb: null | { ok: boolean }; onAnswer: (a: string) => void }) {
    const opts = useMemo(() => shuffle(options), [options]);
    const [pick, setPick] = useState<string | null>(null);
    useEffect(() => { if (audio) play(audio); }, [audio]);
    return <>
        <h2 className="dg-qt">{q}</h2>
        {audio && <div className="dg-center"><Speaker k={audio} big /></div>}
        {target && <p className="dg-target"><bdi dir="auto">{target}</bdi></p>}
        {blank && <p className="dg-blank" dir="ltr" style={{ fontSize: Math.max(18, Math.min(34, Math.floor(270 / (blank.length * 0.8)))) }}>{blank}</p>}
        <div className="dg-opts">
            {opts.map(o => { const pic = wordPic(o); return <button type="button" key={o} disabled={!!fb} className={'dg-opt' + (pic ? ' has-pic' : '') + (fb && o === answer ? ' is-right' : '') + (fb && pick === o && o !== answer ? ' is-wrong' : '')}
                onClick={() => { setPick(o); onAnswer(o); }}>{pic ? <img className="dg-optpic" src={pic} alt="" loading="lazy" /> : null}<bdi dir="ltr">{o}</bdi></button>; })}
        </div>
    </>;
}
function TypeEx({ t, mode, item, fb, onAnswer }: { t: (k: string) => string; mode: 'missing' | 'spell'; item: { word: string; mean: string; idx?: number; idxs?: number[] }; fb: null | { ok: boolean }; onAnswer: (ok: boolean, v: string) => void }) {
    const [v, setV] = useState('');
    const chars = [...item.word];
    const hide = item.idxs && item.idxs.length ? item.idxs : [item.idx!];
    const multi = hide.length > 1;
    const miss = hide.map(i => chars[i]).join('');
    const shown = mode === 'missing' ? chars.map((c, i) => (hide.includes(i) ? '_' : c === ' ' ? '\u00a0\u00a0' : c)).join(multi ? '\u2009' : '') : '';
    const check = () => {
        if (!v.trim() || fb) return;
        const ok = mode === 'missing' ? normCase(v.replace(/\s+/g, '')) === normCase(miss) || normCase(v) === normCase(item.word) : normCase(v) === normCase(item.word);
        onAnswer(ok, v.trim());
        try { play('say:' + item.word); } catch { /* no audio on this device */ }
    };
    const ref = useRef<HTMLInputElement>(null);
    const [shift, setShift] = useState(false);
    const ins = (ch: string) => { if (fb) return; const el = ref.current; const max = mode === 'missing' ? hide.length * 2 + 2 : 30; const a = el?.selectionStart ?? v.length, b = el?.selectionEnd ?? v.length; const nv = (v.slice(0, a) + ch + v.slice(b)).slice(0, max); setV(nv); setShift(false); const pos = Math.min(a + ch.length, nv.length); requestAnimationFrame(() => { try { el?.setSelectionRange(pos, pos); } catch { /* ignore */ } }); };
    const back = () => { if (fb) return; const el = ref.current; const a = el?.selectionStart ?? v.length, b = el?.selectionEnd ?? v.length; const from = a === b ? Math.max(0, a - 1) : a; setV(v.slice(0, from) + v.slice(b)); requestAnimationFrame(() => { try { el?.setSelectionRange(from, from); } catch { /* ignore */ } }); };
    const rows = ['qwertzuiopü', 'asdfghjklöä', 'yxcvbnmß'];
    return <>
        <h2 className="dg-qt">{t(mode === 'missing' ? (multi ? 'cr_missqn' : 'cr_missq') : 'cr_spellq')}</h2>
        <div className="dg-center"><Speaker k={'say:' + item.word} big /></div>
        <p className="dg-target"><bdi dir="auto">{item.mean}</bdi></p>
        {mode === 'missing' && <p className="dg-blank" dir="ltr" style={{ fontSize: Math.max(18, Math.min(34, Math.floor(270 / (chars.length * (multi ? 1.05 : 0.8))))) }}>{shown}</p>}
        <input ref={ref} inputMode="none" className="dg-type" dir="ltr" lang="de" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label={t('cr_missq')} disabled={!!fb} maxLength={mode === 'missing' ? hide.length * 2 + 2 : 30} value={v} onChange={e => setV(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') check(); }} />
        <p className="dg-hint">{t('cr_hint')}</p>
        {!fb && <div className="dg-kb" dir="ltr">
            {rows.map(r => <div className="dg-kbr" key={r}>{[...r].map(c => <button type="button" key={c} onMouseDown={e => e.preventDefault()} onClick={() => ins(shift ? c.toUpperCase() : c)}>{shift ? c.toUpperCase() : c}</button>)}</div>)}
            <div className="dg-kbr">
                <button type="button" className={'dg-kbw' + (shift ? ' on' : '')} onMouseDown={e => e.preventDefault()} onClick={() => setShift(!shift)}>⇧</button>
                <button type="button" className="dg-kbs" onMouseDown={e => e.preventDefault()} onClick={() => ins(' ')}>␣</button>
                <button type="button" className="dg-kbw" onMouseDown={e => e.preventDefault()} onClick={back}>⌫</button>
            </div>
        </div>}
        {!fb && <button type="button" className="dg-cta" disabled={!v.trim()} onClick={check}>{t('check')}</button>}
    </>;
}

function MissPick({ t, mode, item, fb, onAnswer }: { t: (k: string) => string; mode: 'missing' | 'spell'; item: { word: string; mean: string; idx?: number; idxs?: number[] }; fb: null | { ok: boolean }; onAnswer: (ok: boolean, v: string) => void }) {
    const chars = [...item.word];
    const hide = item.idxs && item.idxs.length ? item.idxs : [item.idx!];
    const multi = hide.length > 1;
    const miss = hide.map(i => chars[i]).join('');
    const shown = mode === 'missing' ? chars.map((c, i) => (hide.includes(i) ? '_' : c === ' ' ? '\u00a0\u00a0' : c)).join(multi ? '\u2009' : '') : '';
    const options = useMemo(() => (mode === 'missing' ? pickOpts(miss, 'chunk', hide.length) : pickOpts(item.word, 'word')), [item.word]); // eslint-disable-line react-hooks/exhaustive-deps
    const answer = mode === 'missing' ? miss : item.word;
    return <PickEx q={mode === 'missing' ? (multi ? 'Choose the missing letters' : 'Choose the missing letter') : 'Choose the correct spelling'} audio={'say:' + item.word} target={item.mean} blank={mode === 'missing' ? shown : undefined} options={options} answer={answer} fb={fb} onAnswer={a => onAnswer(a === answer, a)} />;
}

function TfPick({ t, item, fb, lang, onAnswer }: { t: (k: string) => string; lang: Lang; item: Extract<Ex, { k: 'tf' }>; fb: null | { ok: boolean }; onAnswer: (ok: boolean, v: string, right?: string) => void }) {
    const right = item.truth ? item.mean : planPool().find(w => w.de === item.de)?.mean;
    const options = useMemo(() => (right ? pickOpts(right, 'mean') : []), [item.de]); // eslint-disable-line react-hooks/exhaustive-deps
    if (!right || options.length < 2) return <TfEx t={t} item={item} fb={fb} lang={lang} onAnswer={(ok, v) => onAnswer(ok, v)} />;
    return <PickEx q={t('cr_tfq2') === 'cr_tfq2' ? 'What does it mean?' : t('cr_tfq2')} audio={'say:' + item.de} target={item.de} options={options} answer={right} fb={fb} onAnswer={a => onAnswer(a === right, a, right)} />;
}
function SentPick({ t, item, fb, onAnswer }: { t: (k: string) => string; item: Extract<Ex, { k: 'sent' }>; fb: null | { ok: boolean }; onAnswer: (ok: boolean, ans: string) => void }) {
    const options = useMemo(() => pickOpts(item.sentence, 'sent'), [item.sentence]);
    if (options.length < 2) return <BuildEx t={t} lang="en" item={{ k: 'build', line: '', tokens: item.sentence.split(' '), extra: [] }} custom={item} fb={fb} onAnswer={(ok, ans) => onAnswer(ok, ans)} />;
    return <PickEx q={t('cr_sentq')} options={options} answer={item.sentence} fb={fb} onAnswer={a => onAnswer(a === item.sentence, a)} />;
}

function TfEx({ t, item, fb, onAnswer }: { t: (k: string) => string; lang: Lang; item: Extract<Ex, { k: 'tf' }>; fb: null | { ok: boolean }; onAnswer: (ok: boolean, v: string, r?: string) => void }) {
    const [pick, setPick] = useState<boolean | null>(null);
    useEffect(() => { play('say:' + item.de); }, [item.de]);
    return <>
        <h2 className="dg-qt">{t('cr_tfq')}</h2>
        <div className="dg-center"><Speaker k={'say:' + item.de} big /></div>
        <p className="dg-target"><bdi dir="ltr">{item.de}</bdi> = <bdi dir="auto">{item.mean}</bdi></p>
        <div className="dg-opts">
            {[true, false].map(v => <button type="button" key={String(v)} disabled={!!fb} className={'dg-opt' + (fb && v === item.truth ? ' is-right' : '') + (fb && pick === v && v !== item.truth ? ' is-wrong' : '')} onClick={() => { setPick(v); onAnswer(v === item.truth, v ? 'True' : 'False'); }}>{v ? '✔ ' + t('cr_true') : '✘ ' + t('cr_false')}</button>)}
        </div>
    </>;
}

function MatchEx({ t, lang, fb, onAnswer }: { t: (k: string) => string; lang: Lang; fb: null | { ok: boolean }; onAnswer: (ok: boolean) => void }) {
    const left = useMemo(() => shuffle(LS.cur.match), []);
    const right = useMemo(() => shuffle(LS.cur.match), []);
    const [sel, setSel] = useState<string | null>(null);
    const [done, setDone] = useState<string[]>([]);
    const [bad, setBad] = useState<string | null>(null);
    const [errs, setErrs] = useState(0);
    const [secs, setSecs] = useState(0);
    const finished = done.length === LS.cur.match.length;
    useEffect(() => { if (finished || fb) return; const h = setInterval(() => setSecs(s => s + 1), 1000); return () => clearInterval(h); }, [finished, fb]);
    useEffect(() => { if (finished && !fb) setTimeout(() => onAnswer(errs <= 2), 500); }, [finished]);
    const tapL = (id: string) => { if (done.includes(id) || fb) return; play(id); setSel(id); };
    const tapR = (id: string) => {
        if (done.includes(id) || !sel || fb) return;
        if (sel === id) { setDone([...done, id]); setSel(null); }
        else { setErrs(e => e + 1); setBad(id); setTimeout(() => setBad(null), 500); }
    };
    return <>
        <h2 className="dg-qt">{t('matchQ')}</h2>
        <div className="dg-timer">⏱ {secs}s · ✕ {errs}</div>
        <div className="dg-match">
            <div>{left.map(id => <button type="button" key={id} disabled={done.includes(id)} className={'dg-m' + (sel === id ? ' is-sel' : '') + (done.includes(id) ? ' is-ok' : '')} onClick={() => tapL(id)}>{WORDS[id].de} 🔊</button>)}</div>
            <div>{right.map(id => <button type="button" key={id} disabled={done.includes(id)} className={'dg-m' + (bad === id ? ' is-bad' : '') + (done.includes(id) ? ' is-ok' : '')} onClick={() => tapR(id)}>{gloss(WORDS[id], lang)}</button>)}</div>
        </div>
    </>;
}

function ChatEx({ t, lang, fb, onHeart, onFinish }: { t: (k: string) => string; lang: Lang; fb: null | { ok: boolean }; onHeart: (m: Miss) => void; onFinish: (ok: boolean) => void }) {
    const [turn, setTurn] = useState(0);
    const [log, setLog] = useState<{ who: 'A' | 'B'; de: string; en: string; ar: string }[]>([]);
    const [, setErrs] = useState(0);
    const [bad, setBad] = useState<string | null>(null);
    const opts = useMemo(() => (turn < LS.cur.chat.length ? shuffle(LS.cur.chat[turn].options) : []), [turn]);
    const scroll = useRef<HTMLDivElement>(null);
    useEffect(() => { if (turn < LS.cur.chat.length) { const l = LINES[LS.cur.chat[turn].line]; setLog(g => [...g, { ...l, who: 'A' as const }]); play(LS.cur.chat[turn].line); } }, [turn]);
    useEffect(() => { scroll.current?.scrollTo({ top: 9999 }); }, [log]);
    const pick = (o: string) => {
        const c = LS.cur.chat[turn];
        if (o === c.answer) {
            const next = c.reply;
            setLog(g => [...g, { ...LINES[next], who: 'B' as const }]); setBad(null);
            if (turn + 1 >= LS.cur.chat.length) { setTurn(turn + 1); setTimeout(() => onFinish(true), 600); } else setTimeout(() => setTurn(turn + 1), 700);
            play(next);
        } else { setErrs(e => e + 1); setBad(o); onHeart({ k: 'chat', line: c.line, de: c.answer }); }
    };
    return <>
        <h2 className="dg-qt">{t('chatQ')}</h2>
        <div className="dg-chat dg-live" ref={scroll}>
            {log.map((m, i) => <div key={i} className={'dg-bub ' + (m.who === 'A' ? 'is-a' : 'is-b')}><div><small>{m.who === 'A' ? '👧 Anna' : '👦 Ben'}</small><b>{m.de}</b><em>{gloss(m, lang)}</em></div></div>)}
        </div>
        {turn < LS.cur.chat.length && !fb && <div className="dg-opts">
            {opts.map(o => <button type="button" key={o} className={'dg-opt' + (bad === o ? ' is-wrong' : '')} onClick={() => pick(o)}><bdi dir="ltr">{o}</bdi></button>)}
        </div>}
    </>;
}

const missView = (m: Miss, l: Lang, t: (k: string) => string) => {
    const ak = (de: string) => AUDIO_BY_TEXT[de] || AUDIO_BY_TEXT[de.replace(/[!.]/g, '')];
    if (m.k === 'heard') return { q: t('missHeard'), qd: 'auto' as const, a: <bdi dir="ltr">{withGloss(m.de!, l)}</bdi>, k: ak(m.de!) };
    if (m.k === 'tf' || m.k === 'meaning' || m.k === 'missing' || m.k === 'spell' || m.k === 'odd' || m.k === 'sent') return { q: t('miss_' + m.k), qd: 'auto' as const, a: <bdi dir="ltr">{m.de}</bdi>, k: m.k === 'odd' ? undefined : 'say:' + (m.de || '').split(' = ')[0] };
    if (m.k === 'build') { const L = LINES[m.line!]; return { q: gloss(L, l), qd: 'auto' as const, a: <bdi dir="ltr">{L.de}</bdi>, k: ak(L.de) }; }
    if (m.k === 'img') return { q: <>{t('missPic')} <img className="dg-mini" src={IMGS[m.img!]} alt="" /></>, qd: 'auto' as const, a: <bdi dir="ltr">{withGloss(m.de!, l)}</bdi>, k: ak(m.de!) };
    if (m.k === 'chat' || m.k === 'reply') return { q: <>{l === 'ar' ? 'آنا: ' : 'Anna: '}<bdi dir="ltr">{LINES[m.line!].de}</bdi></>, qd: 'auto' as const, a: <bdi dir="ltr">{withGloss(m.de!, l)}</bdi>, k: ak(m.de!) };
    return { q: t('missPairs'), qd: 'auto' as const, a: <>{LS.cur.match.map(id => <span key={id} className="dg-pr"><bdi dir="ltr">{WORDS[id].de}</bdi> = <bdi dir="auto">{gloss(WORDS[id], l)}</bdi></span>)}</>, k: undefined };
};
const IMG = {
    mcorrect: new URL('./art/mcorrect.jpg', import.meta.url).href,
    mwrong: new URL('./art/mwrong.jpg', import.meta.url).href,
    win: new URL('./art/win.jpg', import.meta.url).href,
    intro: new URL('./art/intro.jpg', import.meta.url).href,
};
export function End({ t, lang, o, onAgain, onHome, onNext, team }: { t: (k: string) => string; lang: Lang; team?: { names: [string, string]; pts: [number, number]; label: string; draw: string }; o: { won: boolean; xp: number; missed: Miss[]; stars: number }; onAgain: () => void; onHome: () => void; onNext?: () => void }) {
    return <main className="dg-main dg-end">
        {o.won && <img className="dg-endart" src={IMG.win} alt="" />}
        <div className="dg-bigstars" aria-label={o.stars + ' stars'}>{[1, 2, 3].map(i => <span key={i} className={i <= o.stars ? 'is-on' : ''}>★</span>)}</div>
        <h1 className="dg-h1">{team ? (team.pts[0] === team.pts[1] ? team.draw : team.names[team.pts[0] > team.pts[1] ? 0 : 1] + team.label) : o.won ? t('won') : t('lost')}</h1>
        {team && <p className="dg-sub">{team.names[0]} {team.pts[0]} : {team.pts[1]} {team.names[1]}</p>}
        {o.won && <p className="dg-sub">⚡ {o.xp} {t('xp')}</p>}
        {o.missed.length ? <div className="dg-rev"><b>{t('review')}</b><ul>{o.missed.map(m => { const r = missView(m, lang, t); return <li key={missKey(m)}><small>{r.q}</small><b>{r.a}</b>{r.k && <Speaker k={r.k} />}</li>; })}</ul></div> : o.won ? <p className="dg-sub">{t('perfect')}</p> : null}
        {onNext && <button type="button" className="dg-cta" onClick={onNext}>{t('nextLesson')}</button>}
        <button type="button" className={onNext ? 'dg-link' : 'dg-cta'} onClick={onAgain}>{t('again')}</button>
        <button type="button" className="dg-link" onClick={onHome}>{t('allLessons')}</button>
        {!onNext && LS.cur.id !== 'custom' && <p className="dg-soon">🔒 {t('soon')}</p>}
    </main>;
}
