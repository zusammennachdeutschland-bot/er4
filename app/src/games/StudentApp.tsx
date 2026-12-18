// Student page (/p/:id): name first, then the full card (Lehren + games). Each finished game sends one result to the teacher.
import { useEffect, useRef, useState } from 'react';
import { StylePicker, SetViewer } from './SetViewer';
import { TeamPlay } from './GamesPage';
import { buildPlan } from './creator';
import type { Custom } from './creator';
import { LS } from './data';
import { AudioBanner, End, Game, UI, customLesson, hooks } from './runtime';
import { useBackClose } from '../backstack';
import { setLang } from '../i18n';
import './style.css';

type Data = { title: string; content: Custom };
type Ans = { q: string; a: string; ok: boolean };
const NAME_KEY = 'spielen.student.name';
const t = (k: string) => (UI[k] ? UI[k].en : k);

const BLANK = ['', 'Spiel ohne Namen', 'لعبة بدون اسم', 'Game', 'Unnamed game'];
export function StudentApp({ id }: { id: string }) {
    const teamLink = location.pathname.startsWith('/t/');
    setLang('de');
    const [data, setData] = useState<Data | null>(null);
    const [err, setErr] = useState('');
    const [name, setName] = useState(() => { if (teamLink) return 'Teams'; try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; } });
    const [ready, setReady] = useState(teamLink);
    const [sheet, setSheet] = useState<'learn' | 'games' | null>(null);
    const [view, setView] = useState<'home' | 'play' | 'end' | 'team'>('home');
    const [soloPen, setSoloPen] = useState(false);
    const [quizTeams, setQuizTeams] = useState(false);
    const [outcome, setOutcome] = useState<{ won: boolean; xp: number; missed: { k: string; de?: string }[]; stars: number } | null>(null);
    const [teamRes, setTeamRes] = useState<[number, number] | null>(null);
    const [sent, setSent] = useState('');
    useBackClose(view !== 'home', () => setView('home'));
    const answers = useRef<Ans[]>([]);
    const t0 = useRef(0);
    useEffect(() => {
        void fetch('/api/play/' + id).then(async (r) => { if (!r.ok) throw new Error('x'); const d = await r.json() as Data; if (BLANK.includes((d.title || '').trim())) d.title = 'Wörter: ' + d.content.words.slice(0, 3).map((w) => w.de).join(', '); setData(d); }).catch(() => setErr('Dieses Spiel gibt es nicht oder du bist offline.'));
    }, [id]);
    const posted = useRef(0);
    const sid = useRef(Math.random().toString(36).slice(2, 12));
    const planN = useRef(0), liveT = useRef(0), liveTimer = useRef<ReturnType<typeof setTimeout> | null>(null), liveKind = useRef('quiz');
    const liveNow = (done?: boolean) => {
        const a = answers.current; if (!a.length && !done) return;
        liveT.current = Date.now();
        try { void fetch('/api/play/' + id + '/live', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sid: sid.current, name, kind: liveKind.current, n: a.length, of: planN.current, correct: a.filter((x) => x.ok).length, last: a.length ? (a[a.length - 1].ok ? 'ok' : 'no') : '', secs: Math.round((Date.now() - t0.current) / 1000), done: !!done }) }); } catch { /* ignore */ }
    };
    const liveSoon = () => { const gap = Date.now() - liveT.current; if (gap >= 2500) liveNow(); else if (!liveTimer.current) liveTimer.current = setTimeout(() => { liveTimer.current = null; liveNow(); }, 2500 - gap); };
    const viewRef = useRef(view); viewRef.current = view;
    const begin = () => { posted.current = 0; sid.current = Math.random().toString(36).slice(2, 12); liveT.current = 0; answers.current = []; t0.current = Date.now(); hooks.onAnswer = (q, a, ok) => { answers.current.push({ q, a, ok }); liveSoon(); }; };
    const send = async (kind: string) => {
        const a = answers.current; if (!a.length) return; liveNow(true);
        setSent('…');
        try {
            const r = await fetch('/api/play/' + id + '/result', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, answers: a, secs: Math.round((Date.now() - t0.current) / 1000), kind }) });
            setSent(r.ok ? 'sent' : 'fail');
        } catch { setSent('fail'); }
    };
    const partial = () => {
        const a = answers.current; if (viewRef.current !== 'play' && viewRef.current !== 'team') return; if (!a.length || a.length === posted.current) return;
        posted.current = a.length; liveNow(false);
        try { void fetch('/api/play/' + id + '/result', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, answers: a, secs: Math.round((Date.now() - t0.current) / 1000), kind: 'quiz' }) }); } catch { /* ignore */ }
    };
    useEffect(() => {
        const h = () => { if (document.visibilityState === 'hidden') partial(); };
        document.addEventListener('visibilitychange', h); window.addEventListener('pagehide', partial);
        return () => { document.removeEventListener('visibilitychange', h); window.removeEventListener('pagehide', partial); };
    }); // eslint-disable-line react-hooks/exhaustive-deps
    const sendTeams = async (tn: [string, string], tp: [number, number], total: number) => {
        const a = answers.current; liveNow(true); setSent('…');
        const nm = (tn[0] + ' ' + tp[0] + ' : ' + tp[1] + ' ' + tn[1]).slice(0, 61);
        try {
            const r = await fetch('/api/play/' + id + '/result', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ race: true, name: nm, correct: tp[0] + tp[1], total: Math.max(1, total), wrong: a.filter((x) => !x.ok).map((x) => ({ q: x.q, mine: x.a })), secs: Math.round((Date.now() - t0.current) / 1000), kind: 'race-team' }) });
            setSent(r.ok ? 'sent' : 'fail');
        } catch { setSent('fail'); }
    };
    const playContent = (c: Custom, team = false) => { begin(); liveKind.current = team ? 'team-quiz' : 'quiz'; try { planN.current = buildPlan(c).length; } catch { planN.current = 0; } setSent(''); setQuizTeams(team); setTeamRes(null); LS.cur = customLesson(buildPlan(c)); setView('play'); };
    const openGame = (gid: string, m: string) => {
        if (!data) return;
        const words = data.content.words.map((w) => [w.de, w.mean]);
        const code = encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify(words)))));
        window.open('/g/' + gid + '#w=' + code + '&m=' + m + '&n=' + encodeURIComponent(name) + '&g=' + id, '_blank', 'noopener');
    };
    const goName = () => { const n = name.trim().slice(0, 30); if (!n) return; setName(n); try { localStorage.setItem(NAME_KEY, n); } catch { /* ignore */ } setReady(true); };

    return <div className="dg-app em-games" dir="ltr" lang="de">
        <div className="dg-flag"><i /><i /><i /></div>
        <AudioBanner lang="en" />
        {err && <main className="dg-main"><p className="dg-sub">{err}</p></main>}
        {!err && !data && <main className="dg-main"><p className="dg-sub">…</p></main>}
        {data && !ready && <main className="dg-main">
            <h1 className="dg-h1" dir="auto">{data.title}</h1>
            <p className="dg-hint">Wie heißt du?</p>
            <input className="dg-type" dir="auto" maxLength={30} placeholder="Dein Name" aria-label="Dein Name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') goName(); }} />
            <button type="button" className="dg-cta" disabled={!name.trim()} onClick={goName}>Los geht's</button>
            <p className="dg-hint">Dein Lehrer sieht deinen Namen und dein Ergebnis.</p>
        </main>}
        {data && ready && view === 'home' && <main className="dg-main">
            <h1 className="dg-h1" dir="auto">{data.title}</h1>
            {!teamLink && <p className="dg-hint">Hallo, <b dir="auto">{name}</b>!</p>}
            <button type="button" className="dg-cta" onClick={() => setSheet('learn')}>📖 Lehren</button>
            <button type="button" className="dg-cta" onClick={() => setSheet('games')}>🎮 Spiele &amp; Wettbewerbe</button>
            {!teamLink && <button type="button" className="dg-link" onClick={() => setReady(false)}>Name ändern</button>}
        </main>}
        {data && sheet === 'games' && <StylePicker title={data.title} onClose={() => setSheet(null)}
            onPlay={(m) => { setSheet(null); playContent(data.content, teamLink || m === 'team'); }}
            onTeam={(m) => { begin(); liveKind.current = 'penalty'; planN.current = 0; setSoloPen(teamLink ? false : m === 'solo'); setSheet(null); setView('team'); }}
            onOpenGame={(gid, m) => openGame(gid, m)} />}
        {data && sheet === 'learn' && <SetViewer title={data.title} content={data.content} onClose={() => setSheet(null)}
            onPlay={(m) => { setSheet(null); playContent(data.content, teamLink || m === 'team'); }}
            onTeam={(m) => { begin(); liveKind.current = 'penalty'; planN.current = 0; setSoloPen(teamLink ? false : m === 'solo'); setSheet(null); setView('team'); }}
            onOpenGame={(gid, m) => openGame(gid, m)} />}
        {data && view === 'team' && <TeamPlay key={name} autoName={teamLink ? undefined : name} content={data.content} solo={soloPen} onBack={() => { partial(); setView('home'); }} onAns={(q, a, ok) => { answers.current.push({ q, a, ok }); liveSoon(); }} onFinish={(_p, tot, tn, tp) => { if (teamLink && tn && tp) void sendTeams(tn, tp, tot); else void send('penalty'); }} />}
        {data && view === 'play' && <Game t={t} lang="en" teams={quizTeams ? ['Team A', 'Team B'] : undefined} onDone={(won, xp, missed, pts) => {
            setTeamRes(pts || null);
            setOutcome({ won, xp, missed: missed as never, stars: !won ? 0 : missed.length === 0 ? 3 : missed.length <= 2 ? 2 : 1 });
            if (teamLink && pts) void sendTeams(['Team A', 'Team B'], pts, pts[0] + pts[1] + missed.length); else void send(quizTeams ? 'team-quiz' : 'quiz');
            setView('end');
        }} onQuit={() => { partial(); setView('home'); }} />}
        {data && view === 'end' && <>
            <End t={t} lang="en" o={outcome as never} team={teamRes ? { names: ['Team A', 'Team B'], pts: teamRes, label: ' gewinnt', draw: 'Unentschieden' } : undefined} onAgain={() => playContent(data.content, quizTeams)} onHome={() => setView('home')} />
            {sent && <p className="dg-hint" role="status" style={{ textAlign: 'center' }}>{sent === 'sent' ? '✓ Dein Ergebnis wurde an deinen Lehrer gesendet.' : sent === 'fail' ? 'Ergebnis konnte nicht gesendet werden (kein Internet?).' : '…'}</p>}
        </>}
        <footer className="dg-foot">spielen</footer>
    </div>;
}
