// الطقس والكورة: Open-Meteo (طقس) + ESPN scoreboard + TheSportsDB (الأهلي). كله مجاني من غير مفاتيح، وبيتحفظ آخر نتيجة على الجهاز.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { netAllows } from './native';
import { Group, Header, useLocalState } from './kit';
import { leagueName, teamName } from './teamnames';
import { digits, getLang } from './i18n';
import bgSun from './assets/bg/sun.jpg';
import bgCloud from './assets/bg/cloud.jpg';
import bgRain from './assets/bg/rain.jpg';
import bgStorm from './assets/bg/storm.jpg';
import bgNight from './assets/bg/night.jpg';
import bgStadium from './assets/bg/stadium.jpg';

const L = (ar: string, de: string, en?: string): string => { const l = getLang(); return l === 'ar' ? ar : l === 'de' ? de : (en ?? de); };
const num = (n: number | string): string => digits(String(n));
const ico = (n: string) => `${import.meta.env.BASE_URL}icons/${n}.png`;

type Place = { id: string; ar: string; de: string; lat: number; lon: number };
const PLACES: Place[] = [
    { id: 'mn', ar: 'منيل شيحة', de: 'Manil Schiha', lat: 29.9530, lon: 31.2396 },
    { id: 'giza', ar: 'الجيزة', de: 'Gizeh', lat: 30.0094, lon: 31.2086 },
    { id: 'cairo', ar: 'القاهرة', de: 'Kairo', lat: 30.0444, lon: 31.2357 },
];
type Wx = { current: { temperature_2m: number; apparent_temperature: number; relative_humidity_2m: number; wind_speed_10m: number; weather_code: number; is_day: number }; hourly: { time: string[]; temperature_2m: number[]; weather_code: number[] }; daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[] } };
const wcode = (c: number, day = 1): { i: string; ar: string; de: string } => {
    if (c === 0) return { i: day ? '2600' : '1f319', ar: 'صافي', de: 'Klar' };
    if (c === 1) return { i: day ? '1f324' : '1f319', ar: 'غالبًا صافي', de: 'Meist klar' };
    if (c === 2) return { i: '26c5', ar: 'غيم خفيف', de: 'Teils bewölkt' };
    if (c === 3) return { i: '2601', ar: 'غيم', de: 'Bewölkt' };
    if (c === 45 || c === 48) return { i: '1f32b', ar: 'شبورة', de: 'Nebel' };
    if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return { i: '1f327', ar: 'مطر', de: 'Regen' };
    if ((c >= 71 && c <= 77) || c === 85 || c === 86) return { i: '2744', ar: 'ثلج', de: 'Schnee' };
    if (c >= 95) return { i: '26c8', ar: 'رعد', de: 'Gewitter' };
    return { i: '2601', ar: 'غيم', de: 'Bewölkt' };
};
/** خلفية الشاشة حسب حالة الجو */
const bgFor = (c: number, day = 1): string => {
    if (!day) return bgNight;
    if (c <= 1) return bgSun;
    if (c === 2 || c === 3 || c === 45 || c === 48) return bgCloud;
    if ((c >= 51 && c <= 67) || (c >= 80 && c <= 86)) return bgRain;
    if (c >= 95) return bgStorm;
    return bgCloud;
};

const cairoFmt = (ms: number, o: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat(getLang() === 'ar' ? 'ar-EG-u-nu-latn' : getLang() === 'de' ? 'de-DE' : 'en-GB', { timeZone: 'Africa/Cairo', ...o }).format(new Date(ms));

function useCached<T>(key: string, load: () => Promise<T>, everyMs: number): { data: T | null; err: boolean; at: number } {
    const [st, setSt] = useState<{ data: T | null; err: boolean; at: number }>(() => { try { const v = JSON.parse(localStorage.getItem(key) ?? 'null'); return v ? { data: v.data as T, err: false, at: v.at as number } : { data: null, err: false, at: 0 }; } catch { return { data: null, err: false, at: 0 }; } });
    useEffect(() => {
        let dead = false;
        const run = () => { void netAllows().then((g) => { if (!g.ok) return; load().then((d) => { if (dead) return; const at = Date.now(); setSt({ data: d, err: false, at }); try { localStorage.setItem(key, JSON.stringify({ data: d, at })); } catch { /* quota */ } }).catch(() => { if (!dead) setSt((p) => ({ ...p, err: true })); }); }); };
        run(); const t = window.setInterval(run, everyMs);
        return () => { dead = true; window.clearInterval(t); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, everyMs]);
    return st;
}

const fetchWx = async (pl: Place): Promise<Wx> => {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${pl.lat}&longitude=${pl.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=Africa%2FCairo&forecast_days=6&wind_speed_unit=kmh`;
    const r = await fetch(u); if (!r.ok) throw new Error('wx'); return (await r.json()) as Wx;
};
function WeatherView({ onBg }: { onBg?: (img: string) => void }) {
    const [pid, setPid] = useLocalState<string>('er4.feed.place', 'mn');
    const pl = PLACES.find((p) => p.id === pid) ?? PLACES[0];
    const load = useCallback(() => fetchWx(pl), [pl]);
    const { data: w, err } = useCached<Wx>(`er4.feed.wx.${pl.id}`, load, 15 * 60000);
    const nowIso = useMemo(() => cairoFmt(Date.now(), { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }), []);
    const hours = useMemo(() => {
        if (!w) return [];
        const n = Date.now() - 3600000; const out: { t: number; c: number; v: number }[] = [];
        w.hourly.time.forEach((t, i) => { const ms = Date.parse(t + ':00+02:00'); if (ms >= n && out.length < 14) out.push({ t: ms, c: w.hourly.weather_code[i], v: w.hourly.temperature_2m[i] }); });
        return out;
    }, [w, nowIso]);
    const cur = w ? wcode(w.current.weather_code, w.current.is_day) : null;
    useEffect(() => { if (w) onBg?.(bgFor(w.current.weather_code, w.current.is_day)); }, [w, onBg]);
    const r0 = (n: number) => num(Math.round(n));
    return <>
        <div className="ib-tabs fd-chips" role="tablist">{PLACES.map((p) => <button key={p.id} type="button" role="tab" aria-selected={pid === p.id} className={pid === p.id ? 'is-on' : ''} onClick={() => setPid(p.id)}>{L(p.ar, p.de)}</button>)}</div>
        {w && cur ? <>
            <Group label={L(pl.ar, pl.de)}>
                <div className="fd-now">
                    <img src={ico(cur.i)} alt="" width="84" height="84" />
                    <div className="fd-temp"><b>{r0(w.current.temperature_2m)}°</b><span>{L(cur.ar, cur.de)}</span></div>
                </div>
                <div className="fd-meta"><span><img src={ico('1f321')} alt="" width="18" height="18" /> <bdi>{r0(w.current.apparent_temperature)}°</bdi></span><span><bdi>{num(Math.round(w.current.relative_humidity_2m))}%</bdi> {L('رطوبة', 'Feuchte', 'Humidity')}</span><span><bdi>{num(Math.round(w.current.wind_speed_10m))}</bdi> {L('كم/س', 'km/h', 'km/h')}</span></div>
            </Group>
            <Group label={L('الساعات الجاية', 'Stunden', 'Hours')}>
                <div className="fd-hours" dir="ltr">{hours.map((h) => <div key={h.t} className="fd-h"><span>{cairoFmt(h.t, { hour: 'numeric', hourCycle: 'h23' })}</span><img src={ico(wcode(h.c, Number(cairoFmt(h.t, { hour: '2-digit', hourCycle: 'h23' })) >= 6 && Number(cairoFmt(h.t, { hour: '2-digit', hourCycle: 'h23' })) < 18 ? 1 : 0).i)} alt="" width="32" height="32" /><b>{r0(h.v)}°</b></div>)}</div>
            </Group>
            <Group label={L('الأيام الجاية', 'Tage', 'Days')}>
                {w.daily.time.map((d, i) => { const c = wcode(w.daily.weather_code[i]); return <div key={d} className="fd-day"><span className="fd-dn">{i === 0 ? L('النهاردة', 'Heute', 'Today') : cairoFmt(Date.parse(d + 'T12:00:00+02:00'), { weekday: 'long' })}</span><img src={ico(c.i)} alt="" width="30" height="30" /><span className="fd-dl">{L(c.ar, c.de)}</span><bdi className="fd-dt"><b>{r0(w.daily.temperature_2m_max[i])}°</b> {r0(w.daily.temperature_2m_min[i])}°</bdi></div>; })}
            </Group>
        </> : <div className="fd-empty">{err ? L('مفيش نت', 'Offline', 'Offline') : '...'}</div>}
    </>;
}

// ---------- الكورة ----------
type Match = { id: string; ts: number; lg: string; home: string; away: string; hl?: string; al?: string; hs: number | null; as: number | null; st: 'pre' | 'in' | 'post'; clock?: string };
// مفيش شعارات فرق خلاص: أسماء بس.
const TEAMS = [
    { id: 'ahly', ar: 'الأهلي', de: 'Al Ahly', m: /al ahly|الأهلي/i },
    { id: 'bayern', ar: 'بايرن', de: 'Bayern', m: /bayern/i },
    { id: 'real', ar: 'ريال مدريد', de: 'Real Madrid', m: /real madrid/i },
    { id: 'barca', ar: 'برشلونة', de: 'Barcelona', m: /barcelona/i },
];
const LG_NAME: Record<string, [string, string]> = { 'uefa.champions': ['دوري الأبطال', 'Champions League'], 'esp.1': ['الدوري الإسباني', 'La Liga'], 'ger.1': ['الدوري الألماني', 'Bundesliga'], 'esp.copa_del_rey': ['كأس الملك', 'Copa del Rey'], 'ger.dfb_pokal': ['كأس ألمانيا', 'DFB-Pokal'], 'caf.champions': ['أبطال أفريقيا', 'CAF Champions League'], 'caf.confed': ['الكونفدرالية', 'CAF Confederation Cup'], 'fifa.cwc': ['كأس العالم للأندية', 'Club World Cup'] };
// ESPN team ids per league slug (Real Madrid 86, Barcelona 83, Bayern 132)
const ESPN_TEAMS: [string, string[]][] = [['86', ['esp.1', 'uefa.champions', 'esp.copa_del_rey']], ['83', ['esp.1', 'uefa.champions', 'esp.copa_del_rey']], ['132', ['ger.1', 'uefa.champions', 'ger.dfb_pokal']]];
type EspnComp = { competitors: { homeAway: string; score?: { displayValue?: string } | string | null; team: { displayName: string; logo?: string | null; logos?: { href: string }[] } }[]; status?: { displayClock?: string; type?: { state?: string; shortDetail?: string } } };
type EspnEv = { id: string; date: string; competitions?: EspnComp[]; status?: { displayClock?: string; type: { state: string; shortDetail?: string } } };
// null لما المصدر مايبعتش نتيجة، عشان ما نعرضش ٠-٠ وهمية
const scoreOf = (x: EspnComp['competitors'][number]): number | null => { const v = typeof x.score === 'string' ? x.score : x.score?.displayValue; if (v === undefined || v === null || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
function norm(e: EspnEv, slug: string): Match | null {
    const comp = e.competitions?.[0]; const c = comp?.competitors ?? [];
    const h = c.find((x) => x.homeAway === 'home'), a = c.find((x) => x.homeAway === 'away'); if (!comp || !h || !a) return null;
    const state = comp.status?.type?.state ?? e.status?.type.state ?? 'pre';
    const st = state === 'in' ? 'in' : state === 'post' ? 'post' : 'pre';
    const logo = (t: typeof h.team) => t.logo ?? t.logos?.[0]?.href ?? undefined;
    return { id: `${slug}:${e.id}`, ts: Date.parse(e.date), lg: slug, home: h.team.displayName, away: a.team.displayName, hl: logo(h.team), al: logo(a.team), hs: st === 'pre' ? null : scoreOf(h), as: st === 'pre' ? null : scoreOf(a), st, clock: st === 'in' ? (comp.status?.type?.shortDetail ?? comp.status?.displayClock) : undefined };
}
async function loadMatches(): Promise<Match[]> {
    const seen = new Map<string, Match>();
    const add = (m: Match | null) => { if (m && !Number.isNaN(m.ts)) seen.set(`${m.ts}|${m.home}|${m.away}`, m); };
    const get = async (url: string): Promise<EspnEv[]> => { try { const r = await fetch(url); if (!r.ok) return []; return ((await r.json()) as { events?: EspnEv[] }).events ?? []; } catch { return []; } };
    const base = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
    const jobs: Promise<void>[] = [];
    ESPN_TEAMS.forEach(([id, slugs]) => slugs.forEach((slug) => {
        jobs.push(get(`${base}/${slug}/teams/${id}/schedule`).then((ev) => { [...ev].sort((x, y) => Date.parse(x.date) - Date.parse(y.date)).slice(-3).forEach((e) => add(norm(e, slug))); }));
        jobs.push(get(`${base}/${slug}/teams/${id}/schedule?fixture=true`).then((ev) => { [...ev].sort((x, y) => Date.parse(x.date) - Date.parse(y.date)).slice(0, 3).forEach((e) => add(norm(e, slug))); }));
    }));
    // today's scoreboards carry the live minute
    ['uefa.champions', 'esp.1', 'ger.1', 'caf.champions', 'caf.confed'].forEach((slug) => jobs.push(get(`${base}/${slug}/scoreboard`).then((ev) => { ev.forEach((e) => { const m = norm(e, slug); if (m && TEAMS.some((t) => t.m.test(`${m.home}|${m.away}`))) add(m); }); })));
    await Promise.all(jobs);
    const out = [...seen.values()];
    // Al Ahly's domestic league is not in ESPN: TheSportsDB (free test key) adds its last and next match
    try {
        const B = 'https://www.thesportsdb.com/api/v1/json/123';
        const [n, l] = await Promise.all([fetch(`${B}/eventsnext.php?id=138995`).then((r) => r.json()), fetch(`${B}/eventslast.php?id=138995`).then((r) => r.json())]) as [{ events?: Record<string, string>[] }, { results?: Record<string, string>[] }];
        [...(n.events ?? []), ...(l.results ?? [])].forEach((e) => {
            const ts = Date.parse(`${e.dateEvent}T${e.strTime ?? '12:00:00'}Z`); if (!ts) return;
            const dup = out.some((m) => /al ahly/i.test(`${m.home}|${m.away}`) && Math.abs(m.ts - ts) < 36 * 3600000);
            if (dup) return;
            const done = e.intHomeScore !== null && e.intHomeScore !== undefined && e.intHomeScore !== '' && Number.isFinite(Number(e.intHomeScore)) && Number.isFinite(Number(e.intAwayScore));
            out.push({ id: `tsdb:${e.idEvent}`, ts, lg: e.strLeague ?? '', home: e.strHomeTeam, away: e.strAwayTeam, hl: e.strHomeTeamBadge ? `${e.strHomeTeamBadge}/tiny` : undefined, al: e.strAwayTeamBadge ? `${e.strAwayTeamBadge}/tiny` : undefined, hs: done ? Number(e.intHomeScore) : null, as: done ? Number(e.intAwayScore) : null, st: done ? 'post' : 'pre' });
        });
    } catch { /* optional source */ }
    return out.sort((a, b) => a.ts - b.ts);
}
const cairoYmd = (ms: number): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)).replace(/-/g, '');
async function loadUcl(): Promise<Match[]> {
    const seen = new Map<string, Match>(); const now = Date.now();
    await Promise.all(Array.from({ length: 11 }, (_, i) => cairoYmd(now + (i - 2) * 86400000)).map(async (d) => {
        try { const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions/scoreboard?dates=${d}`); if (!r.ok) return; ((await r.json()) as { events?: EspnEv[] }).events?.forEach((e) => { const m = norm(e, 'uefa.champions'); if (m) seen.set(m.id, m); }); } catch { /* skip a day */ }
    }));
    return [...seen.values()].sort((a, b) => a.ts - b.ts);
}
/** النتيجة: صاحب الأرض الأول والتاني بعده، وكل رقم معزول لوحده عشان الأرقام العربية ما تتقلبش في RTL */
function Score({ a, b, cls = 'fd-sc' }: { a: number; b: number; cls?: string }) {
    return <b className={cls} dir="ltr"><bdi>{num(a)}</bdi>{' - '}<bdi>{num(b)}</bdi></b>;
}
function MatchRow({ m, dated = true }: { m: Match; dated?: boolean }) {
    const sc = m.st !== 'pre' && m.hs !== null && m.as !== null ? [m.hs, m.as] as const : null;
    const rtl = getLang() === 'ar';
    return <div className={'fd-m' + (m.st === 'in' ? ' is-live' : '')}>
        <div className="fd-mt"><span>{leagueName(m.lg)}</span><span>{m.st === 'in' ? <b className="fd-livedot">{m.clock ? num(m.clock) : L('مباشر', 'Live', 'Live')}</b> : dated ? cairoFmt(m.ts, { weekday: 'short', day: 'numeric', month: 'short' }) : null}</span></div>
        <div className="fd-mr" dir={rtl ? 'rtl' : 'ltr'}>
            <span className="fd-tn" title={teamName(m.home)}>{teamName(m.home)}</span>
            {sc ? <Score a={sc[0]} b={sc[1]} /> : <b className="fd-sc" dir="ltr"><bdi>{cairoFmt(m.ts, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}</bdi></b>}
            <span className="fd-tn" title={teamName(m.away)}>{teamName(m.away)}</span>
        </div>
    </div>;
}
/** أيام الأسبوع اللي بتتعرض: النهاردة وبعده ٦ أيام، كل يوم بقى قسم لوحده. */
function dayKeys(from = Date.now(), n = 7): { key: string; ts: number }[] {
    const out: { key: string; ts: number }[] = [];
    for (let i = 0; i < n; i++) {
        const ts = from + i * 86400000;
        const key = cairoYmd(ts);
        if (!out.some((x) => x.key === key)) out.push({ key, ts });
    }
    return out;
}

function FootballView() {
    const [tid, setTid] = useLocalState<string>('er4.feed.team', 'all');
    const [every, setEvery] = useState(10 * 60000);
    const ucl = tid === 'ucl';
    // مصدرين: ماتشات فرقه + كل ماتشات دوري الأبطال، وبنضمهم مع بعض.
    const a = useCached<Match[]>('er4.feed.matches.v1', loadMatches, every);
    const b = useCached<Match[]>('er4.feed.ucl.v1', loadUcl, every);
    const data = useMemo(() => {
        const seen = new Map<string, Match>();
        [...(a.data ?? []), ...(b.data ?? [])].forEach((m) => {
            const key = `${cairoYmd(m.ts)}|${m.home.toLowerCase()}|${m.away.toLowerCase()}`;
            if (!seen.has(key)) seen.set(key, m);
        });
        return [...seen.values()].sort((x, y) => x.ts - y.ts);
    }, [a.data, b.data]);
    const err = a.err && b.err;
    const loading = !a.data && !b.data;
    useEffect(() => { setEvery(data.some((m) => m.st === 'in') ? 60000 : 10 * 60000); }, [data]);
    const team = TEAMS.find((t) => t.id === tid);
    const list = useMemo(() => data.filter((m) => ucl ? m.id.startsWith('uefa.champions:') : !team || team.m.test(`${m.home}|${m.away}`)), [data, team, ucl]);
    const live = list.filter((m) => m.st === 'in');
    const days = useMemo(() => {
        const keys = dayKeys();
        const out = keys.map((d) => ({ ...d, rows: [] as Match[] }));
        const todayKey = keys[0].key;
        list.forEach((m) => {
            const k = cairoYmd(m.ts);
            const d = out.find((x) => x.key === k);
            // ماتشات النهاردة اللي خلصت بتظهر في يومها، فالنتايج تحت بتبقى لأيام قبل النهاردة بس.
            if (d && m.st !== 'in') d.rows.push(m);
        });
        return out;
    }, [list]);
    const todayKey = days[0]?.key ?? '';
    const last = list.filter((m) => m.st === 'post' && cairoYmd(m.ts) < todayKey).reverse().slice(0, 8);
    return <>
        <div className="ib-tabs fd-chips fd-cico" role="tablist">
            <button type="button" role="tab" aria-selected={!team && !ucl} className={'fd-ctxt' + (!team && !ucl ? ' is-on' : '')} onClick={() => setTid('all')}>{L('الكل', 'Alle', 'All')}</button>
            {TEAMS.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tid === t.id} className={'fd-ctxt' + (tid === t.id ? ' is-on' : '')} onClick={() => setTid(t.id)}>{L(t.ar, t.de)}</button>)}
            <button type="button" role="tab" aria-selected={ucl} className={'fd-ctxt' + (ucl ? ' is-on' : '')} onClick={() => setTid('ucl')}>{L('دوري الأبطال', 'Champions League', 'Champions League')}</button>
        </div>
        {live.length ? <Group label={L('مباشر', 'Live', 'Live')} heading>{live.map((m) => <MatchRow key={m.id} m={m} />)}</Group> : null}
        {days.map((d) => <Group key={d.key} heading label={d.key === todayKey ? `${L('النهاردة', 'Heute', 'Today')} · ${cairoFmt(d.ts, { weekday: 'long', day: 'numeric', month: 'long' })}` : cairoFmt(d.ts, { weekday: 'long', day: 'numeric', month: 'long' })}>
            {d.rows.length ? d.rows.map((m) => <MatchRow key={m.id} m={m} dated={false} />) : <div className="fd-empty fd-empty-day">{L('مفيش ماتشات', 'Keine Spiele', 'No matches')}</div>}
        </Group>)}
        {last.length ? <Group label={L('النتايج', 'Ergebnisse', 'Results')} heading>{last.map((m) => <MatchRow key={m.id} m={m} />)}</Group> : null}
        {err && !loading ? <div className="fd-empty">{L('مفيش نت', 'Offline', 'Offline')}</div> : null}
    </>;
}

export function FeedPage() {
    const [tab, setTab] = useLocalState<'wx' | 'fb'>('er4.feed.tab', 'wx');
    const [wxBg, setWxBg] = useState<string>(bgSun);
    const img = tab === 'wx' ? wxBg : bgStadium;
    return <div className={tab === 'fb' ? 'fd-page fd-fb' : 'fd-page'} style={{ backgroundImage: `url(${img})` }}>
        <Header title={L('الطقس والكورة', 'Wetter & Fußball', 'Weather & Football')} />
        <div className="ib-seg ib-seg-wide fd-seg" role="group">
            <button type="button" className={tab === 'wx' ? 'is-on' : ''} onClick={() => setTab('wx')}><img src={ico('26c5')} alt="" width="22" height="22" /> {L('الطقس', 'Wetter', 'Weather')}</button>
            <button type="button" className={tab === 'fb' ? 'is-on' : ''} onClick={() => setTab('fb')}><img src={ico('26bd')} alt="" width="22" height="22" /> {L('الكورة', 'Fußball', 'Football')}</button>
        </div>
        {tab === 'wx' ? <WeatherView onBg={setWxBg} /> : <FootballView />}
    </div>;
}

/** Home card: current temperature + the next match among the four clubs. Opens the full screen. */
export function HomeFeedCard() {
    const [pid] = useLocalState<string>('er4.feed.place', 'mn');
    const pl = PLACES.find((p) => p.id === pid) ?? PLACES[0];
    const load = useCallback(() => fetchWx(pl), [pl]);
    const { data: w } = useCached<Wx>(`er4.feed.wx.${pl.id}`, load, 15 * 60000);
    const { data: ms } = useCached<Match[]>('er4.feed.matches.v1', loadMatches, 10 * 60000);
    const live = (ms ?? []).find((m) => m.st === 'in');
    const next = live ?? (ms ?? []).find((m) => m.st === 'pre' && m.ts > Date.now() - 3600000);
    const c = w ? wcode(w.current.weather_code, w.current.is_day) : null;
    if (!c && !next) return null;
    return <a className="fd-home" href="#/feed">
        {c && w ? <span className="fd-hw"><img src={ico(c.i)} alt="" width="40" height="40" /><b>{num(Math.round(w.current.temperature_2m))}°</b><span>{L(pl.ar, pl.de)}</span></span> : <span />}
        {next ? <span className="fd-hm" dir={getLang() === 'ar' ? 'rtl' : 'ltr'}><span className="fd-htn">{teamName(next.home)}</span>{next.st === 'in' && next.hs !== null && next.as !== null ? <Score a={next.hs} b={next.as} cls="fd-hsc" /> : <b><bdi>{cairoFmt(next.ts, { weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}</bdi></b>}<span className="fd-htn">{teamName(next.away)}</span></span> : null}
    </a>;
}
