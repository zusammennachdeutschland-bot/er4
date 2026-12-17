import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { T } from './i18n';

// مكالمة جماعية من غير سيرفر في النص: كل مشارك موصول بالتاني مباشرة (mesh) عن طريق WebRTC،
// والـWorker بيمشي السيجنال بس على WebSocket من غرفة واحدة (Durable Object).
// لينك واحد للاتنين: الدور بيتحدد من الهوية — المضيف عنده مفتاح الغرفة محفوظ على جهازه (بيجيبه بتوكن التطبيق)،
// وأي حد تاني بيفتح نفس اللينك بيبقى ضيف بيكتب اسمه وبيستنى موافقة المضيف. المستحيل إن حد يبقى مضيف بمجرد إنه معاه اللينك.
export const WORKER_URL = 'https://er4-push.er4-mgr.workers.dev';
export const WS_URL = 'wss://er4-push.er4-mgr.workers.dev';
export const CALL_BASE = 'https://er4-ota.pages.dev/call';
export const MAX_IN_CALL = 5;
// STUN بس: الاتصال مباشر بين الجهازين. مفيش TURN مجاني موثوق، وده اللي بيخلي الشبكات المقفولة تفشل.
const STUN = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
// السيرفرات بتيجي من الـWorker: STUN دايمًا، وTURN لو المفتاح متظبط (الصوت والصورة مشفّرين على أي حال)
let ICE: RTCIceServer[] = STUN;
async function loadIce() {
    try {
        const r = await fetch(`${WORKER_URL}/turn`);
        const j = (await r.json()) as { iceServers?: RTCIceServer[] };
        if (j && Array.isArray(j.iceServers) && j.iceServers.length) ICE = j.iceServers;
    } catch { /* بنكمل بـSTUN */ }
}

/** غرفة ثابتة لكل طالب: نفس اللينك كل حصة، مشتق من معرّف الطالب. */
export async function studentRoom(sid: string): Promise<string> {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('er4-student:' + sid));
    const hex = Array.from(new Uint8Array(buf)).slice(0, 5).map((b) => b.toString(16).padStart(2, '0')).join('');
    return 's' + hex;
}

export const callLink = (room: string) => `${CALL_BASE}#${room}`;

function appToken(): string {
    try { return localStorage.getItem('er4.token') || ''; } catch { return ''; }
}

async function claimHostKey(room: string): Promise<string> {
    const tok = appToken();
    if (!tok) return '';
    try {
        const r = await fetch(`${WORKER_URL}/call/hostkey`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: `Bearer ${tok}` },
            body: JSON.stringify({ room }),
        });
        if (!r.ok) return '';
        const j = (await r.json()) as { hostKey?: string };
        if (j.hostKey) { try { localStorage.setItem(`er4.hostkey.${room}`, j.hostKey); } catch { /* ignore */ } return j.hostKey; }
    } catch { /* مفيش نت */ }
    return '';
}

function storedKey(room: string): string {
    try { return localStorage.getItem(`er4.hostkey.${room}`) || ''; } catch { return ''; }
}

type PeerView = { id: string; name: string; role: string; stream: MediaStream | null; camOff?: boolean };

export function CallPage() {
    const { room: param } = useParams();
    const [status, setStatus] = useState<'starting' | 'waiting' | 'live' | 'error'>('starting');
    const [note, setNote] = useState('');
    const [room, setRoom] = useState(param && param !== 'new' ? param : '');
    const [isHost, setIsHost] = useState(false);
    const [peers, setPeers] = useState<PeerView[]>([]);
    const [localStream, setLocalStream] = useState<MediaStream | null>(null);
    const [ask, setAsk] = useState<{ id: string; name: string } | null>(null);
    const [control, setControl] = useState(false);
    const [sharing, setSharing] = useState(false);
    const [board, setBoard] = useState(false);
    const [appOpen, setAppOpen] = useState(false);
    const [guestName, setGuestName] = useState('');
    const [hostCode, setHostCode] = useState('');
    const [members, setMembers] = useState<string[]>([]);
    const [showMembers, setShowMembers] = useState(false);
    const [camOff, setCamOff] = useState(false);
    const [needCode, setNeedCode] = useState(false);
    const [needName, setNeedName] = useState(false);
    const [copied, setCopied] = useState(false);
    const [copiedAlt, setCopiedAlt] = useState(false);

    const wsRef = useRef<WebSocket | null>(null);
    const sendRef = useRef<((m: unknown) => void) | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const camRef = useRef<MediaStreamTrack | null>(null);
    const shareRef = useRef<MediaStream | null>(null);
    const pcsRef = useRef<Map<string, { pc: RTCPeerConnection; sender: RTCRtpSender | null; offered: boolean }>>(new Map());
    const hostRef = useRef(false);
    const startedRef = useRef(false);
    const nameRef = useRef('');

    const setPeerName = (id: string, name: string, role: string) => {
        setPeers((prev) => {
            const i = prev.findIndex((p) => p.id === id);
            if (i < 0) return [...prev, { id, name, role, stream: null }];
            const next = prev.slice();
            next[i] = { ...next[i], name: name || next[i].name, role: role || next[i].role };
            return next;
        });
    };
    const setPeerStream = (id: string, stream: MediaStream) => {
        setPeers((prev) => {
            const i = prev.findIndex((p) => p.id === id);
            if (i < 0) return [...prev, { id, name: '', role: 'guest', stream }];
            const next = prev.slice();
            next[i] = { ...next[i], stream };
            return next;
        });
    };
    const dropPeer = (id: string) => {
        const e = pcsRef.current.get(id);
        if (e) { try { e.pc.close(); } catch { /* ignore */ } pcsRef.current.delete(id); }
        setPeers((prev) => prev.filter((p) => p.id !== id));
    };

    const start = (name: string, opts?: { noCam?: boolean }) => {
        const noCam = Boolean(opts && opts.noCam);
        if (startedRef.current) return;
        startedRef.current = true;
        nameRef.current = name;
        let closed = false;
        let myId = '';

        void (async () => {
            let id = param && param !== 'new' ? param : '';
            let key = '';
            if (id) key = storedKey(id);
            if (!id) {
                const r = await fetch(`${WORKER_URL}/call/new`, { method: 'POST' });
                const j = await r.json().catch(() => null);
                if (!j || !j.room) { setStatus('error'); setNote(T('معرفتش أفتح المكالمة. جرّب تاني.')); return; }
                id = String(j.room);
                key = String(j.hostKey || '');
                if (key) { try { localStorage.setItem(`er4.hostkey.${id}`, key); } catch { /* ignore */ } }
                setRoom(id);
                try { window.history.replaceState(null, '', `#/call/${id}`); } catch { /* ignore */ }
            }
            if (!key) key = await claimHostKey(id);
            if (!key) {
                // الهوية مش معروفة على الجهاز: مفتاح الغرفة بيتجاب بكود المضيف مرة واحدة ويفضل محفوظ.
                startedRef.current = false;
                setRoom(id);
                setNeedCode(true);
                setStatus('waiting');
                return;
            }
            const host = Boolean(key);
            hostRef.current = host;
            setIsHost(host);
            setRoom(id);
            if (!host && !name) { startedRef.current = false; setNeedName(true); setStatus('waiting'); return; }

            let stream: MediaStream;
            try {
                stream = await navigator.mediaDevices.getUserMedia({ video: noCam ? false : { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true });
            } catch {
                setStatus('error');
                setNote(T('محتاج إذن الكاميرا والميكروفون عشان المكالمة تشتغل.'));
                return;
            }
            streamRef.current = stream;
            camRef.current = stream.getVideoTracks()[0] ?? null;
            setCamOff(!camRef.current);
            setLocalStream(stream);

            const peerFor = (pid: string, answering?: boolean) => {
                const had = pcsRef.current.get(pid);
                if (had) return had;
                const pc = new RTCPeerConnection({ iceServers: ICE });
                let sender: RTCRtpSender | null = null;
                for (const tr of stream.getTracks()) {
                    const s = pc.addTrack(tr, stream);
                    if (tr.kind === 'video') sender = s;
                }
                if (!sender && !answering) { try { sender = pc.addTransceiver('video', { direction: 'sendonly' }).sender; } catch { /* ignore */ } }
                const entry = { pc, sender, offered: false };
                pcsRef.current.set(pid, entry);
                pc.onicecandidate = (ev) => { if (ev.candidate) sendRef.current?.({ t: 'sig', to: pid, m: { t: 'cand', c: ev.candidate.toJSON() } }); };
                pc.ontrack = (ev) => { if (ev.streams[0]) setPeerStream(pid, ev.streams[0]); };
                pc.onconnectionstatechange = () => { if (pc.connectionState === 'connected') setStatus('live'); };
                return entry;
            };

            await loadIce();
            const ws = new WebSocket(`${WS_URL}/ws/${id}${host && key ? `?h=${encodeURIComponent(key)}` : ''}`);
            wsRef.current = ws;
            const send = (m: unknown) => { try { ws.send(JSON.stringify(m)); } catch { /* ignore */ } };
            sendRef.current = send;

            const offerTo = async (pid: string) => {
                const e = pcsRef.current.get(pid);
                if (!e) return;
                try {
                    const o = await e.pc.createOffer();
                    await e.pc.setLocalDescription(o);
                    send({ t: 'sig', to: pid, m: { t: 'offer', sdp: o.sdp } });
                } catch { /* ignore */ }
            };

            ws.onopen = () => {
                if (!host && name) { send({ t: 'hello', name }); setStatus('waiting'); setNote(T('مستني موافقة صاحب الحصة')); }
                else { setStatus('waiting'); setNote(''); }
            };
            ws.onmessage = async (ev) => {
                let m: any;
                try { m = JSON.parse(String(ev.data)); } catch { return; }
                if (m.t === 'you') {
                    myId = String(m.id || '');
                    const r = String(m.role || 'guest');
                    hostRef.current = r === 'host';
                    setIsHost(r === 'host');
                    return;
                }
                if (m.t === 'peers') {
                    const list = Array.isArray(m.list) ? (m.list as { id: string; name: string; role: string }[]) : [];
                    const seen = new Set(list.map((q) => q.id));
                    for (const q of list) {
                        setPeerName(q.id, q.name, q.role);
                        const e = peerFor(q.id);
                        // واحد بس من الطرفين يبدأ الاتصال: اللي معرّفه أصغر
                        if (!e.offered && myId && myId < q.id) { e.offered = true; void offerTo(q.id); }
                    }
                    for (const pid of [...pcsRef.current.keys()]) if (!seen.has(pid)) dropPeer(pid);
                    return;
                }
                if (m.t === 'members') { setMembers(Array.isArray(m.list) ? (m.list as string[]) : []); return; }
                if (m.t === 'join' && hostRef.current) { setAsk({ id: String(m.id || ''), name: String(m.name || T('طالب')) }); return; }
                if (m.t === 'allowed') { setStatus('waiting'); setNote(T('مستني صاحب الحصة يفتح الصوت والصورة')); return; }
                if (m.t === 'denied') { setStatus('error'); setNote(T('صاحب الحصة رفض الدخول.')); return; }
                if (m.t === 'full') { setStatus('error'); setNote(T('المكالمة كاملة — ٥ مشاركين على الأكثر.')); return; }
                if (m.t === 'hostgone') { setStatus('error'); setNote(T('صاحب الحصة قفل المكالمة.')); return; }
                if (m.t === 'gone') { dropPeer(String(m.id || '')); return; }
                if (m.t === 'ctl') {
                    const c = m.m || {};
                    if (c.t === 'control') setControl(Boolean(c.on));
                    if (c.t === 'cam') {
                        const from = String(m.from || '');
                        setPeers((prev) => prev.map((p) => (p.id === from ? { ...p, camOff: !c.on } : p)));
                    }
                    return;
                }
                if (m.t === 'sig') {
                    const from = String(m.from || '');
                    const mm = m.m || {};
                    if (mm.t === 'offer') {
                        const e = peerFor(from, true);
                        try {
                            await e.pc.setRemoteDescription({ type: 'offer', sdp: String(mm.sdp || '') });
                            if (!e.sender) {
                                const tr = e.pc.getTransceivers().find((x) => x.receiver && x.receiver.track && x.receiver.track.kind === 'video');
                                if (tr) e.sender = tr.sender;
                            }
                            const ans = await e.pc.createAnswer();
                            await e.pc.setLocalDescription(ans);
                            send({ t: 'sig', to: from, m: { t: 'answer', sdp: ans.sdp } });
                        } catch { /* ignore */ }
                    } else if (mm.t === 'answer') {
                        const e = pcsRef.current.get(from);
                        if (e) { try { await e.pc.setRemoteDescription({ type: 'answer', sdp: String(mm.sdp || '') }); } catch { /* ignore */ } }
                    } else if (mm.t === 'cand' && mm.c) {
                        const e = pcsRef.current.get(from);
                        if (e) { try { await e.pc.addIceCandidate(mm.c); } catch { /* ignore */ } }
                    }
                }
            };
            ws.onerror = () => { if (!closed) { setStatus('error'); setNote(T('الاتصال اتقطع. افتح اللينك تاني.')); } };
            void closed;
        })();
    };

    useEffect(() => () => {
        try { wsRef.current?.close(); } catch { /* ignore */ }
        for (const [, e] of pcsRef.current) { try { e.pc.close(); } catch { /* ignore */ } }
        streamRef.current?.getTracks().forEach((t) => t.stop());
    }, []);

    useEffect(() => {
        if (!param || param === 'new') { if (!startedRef.current) start(''); return; }
        if (!startedRef.current) {
            // التطبيق ده بتاع صاحب الحصة: بنحاول نبقى مضيف على طول، ولو مفيش مفتاح بنطلب كود البرنامج مرة واحدة
            const k = storedKey(param);
            if (k) setIsHost(true);
            start('');
        }
    }, [param]);

    const unlockHost = () => {
        const code = hostCode.trim();
        if (!code) return;
        void (async () => {
            const r = await fetch(`${WORKER_URL}/unlock`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) });
            if (!r.ok) { setNote(T('الكود مش صح — اتأكد وابعتلي في الشات لو واقف.')); return; }
            const j = (await r.json().catch(() => null)) as { token?: string } | null;
            if (!j || !j.token) { setNote(T('الكود مش صح — اتأكد وابعتلي في الشات لو واقف.')); return; }
            try { localStorage.setItem('er4.token', j.token); } catch { /* ignore */ }
            setNeedCode(false);
            setNote('');
            start('');
        })();
    };

    const allow = () => {
        if (!ask) return;
        sendRef.current?.({ t: 'allow', id: ask.id });
        setAsk(null);
        setStatus('waiting');
    };
    const deny = () => {
        if (!ask) return;
        sendRef.current?.({ t: 'deny', id: ask.id });
        setAsk(null);
    };
    const toggleControl = () => {
        const next = !control;
        setControl(next);
        sendRef.current?.({ t: 'ctl', m: { t: 'control', on: next } });
    };
    const startShare = () => {
        void (async () => {
            try {
                const ds = await (navigator.mediaDevices as MediaDevices & { getDisplayMedia: (c?: unknown) => Promise<MediaStream> }).getDisplayMedia({ video: { frameRate: 15 } });
                const t = ds.getVideoTracks()[0];
                if (!t) return;
                shareRef.current = ds;
                t.addEventListener('ended', () => stopShare());
                for (const [, e] of pcsRef.current) { if (e.sender) await e.sender.replaceTrack(t); }
                setLocalStream(ds);
                setSharing(true);
            } catch { /* المستخدم قفل نافذة الاختيار */ }
        })();
    };
    const stopShare = () => {
        shareRef.current?.getTracks().forEach((t) => t.stop());
        shareRef.current = null;
        const cam = camRef.current;
        if (cam) for (const [, e] of pcsRef.current) { if (e.sender) void e.sender.replaceTrack(cam); }
        setLocalStream(streamRef.current);
        setSharing(false);
    };

    const toggleCam = () => {
        void (async () => {
            if (!camOff) {
                camRef.current?.stop();
                camRef.current = null;
                for (const [, e] of pcsRef.current) { if (e.sender) await e.sender.replaceTrack(null); }
                setCamOff(true);
                sendRef.current?.({ t: 'ctl', m: { t: 'cam', on: false } });
                return;
            }
            try {
                const vs = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } } });
                const t = vs.getVideoTracks()[0];
                if (!t) return;
                camRef.current = t;
                streamRef.current?.addTrack(t);
                for (const [, e] of pcsRef.current) { if (e.sender) await e.sender.replaceTrack(t); }
                setCamOff(false);
                setLocalStream(streamRef.current);
                sendRef.current?.({ t: 'ctl', m: { t: 'cam', on: true } });
            } catch { /* مفيش إذن كاميرا */ }
        })();
    };
    const revoke = (name: string) => sendRef.current?.({ t: 'revoke', name });

    const link = room ? callLink(room) : '';

    if (needCode) {
        return <div className="em-call">
            <div className="em-call-gate">
                <div className="em-call-gate-t">{T('كود البرنامج (اللي بتفتح بيه التطبيق) — مش كود الغرفة')}</div>
                <div className="em-call-note">{T('لو انت اللي بتفتح الغرفة: اعملها من تاب المكالمة ← ميتينج الآن، ومش هيتطلب منك كود.')}</div>
                <input className="em-input" dir="ltr" inputMode="numeric" value={hostCode} onChange={(e) => setHostCode(e.target.value)} placeholder={T('كود البرنامج')} aria-label={T('كود البرنامج')} onKeyDown={(e) => { if (e.key === 'Enter') unlockHost(); }} />
                <button type="button" className="em-btn em-sheet-primary" disabled={!hostCode.trim()} onClick={unlockHost}>{T('ادخل')}</button>
                <button type="button" className="em-call-btn" onClick={() => { setNeedCode(false); setNeedName(true); }}>{T('ادخل كضيف بالاسم')}</button>
                {note ? <div className="em-call-note">{note}</div> : null}
            </div>
        </div>;
    }

    if (needName && !startedRef.current) {
        return <div className="em-call">
            <div className="em-call-gate">
                <div className="em-call-gate-t">{T('اكتب اسمك عشان صاحب الحصة يعرفك')}</div>
                <input className="em-input" value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder={T('اسمك')} aria-label={T('اسمك')} onKeyDown={(e) => { if (e.key === 'Enter' && guestName.trim()) start(guestName.trim()); }} />
                <button type="button" className="em-btn em-sheet-primary" disabled={!guestName.trim()} onClick={() => start(guestName.trim())}>{T('اطلب الدخول')}</button>
                <button type="button" className="em-call-btn" disabled={!guestName.trim()} onClick={() => start(guestName.trim(), { noCam: true })}>{T('ادخل من غير كاميرا')}</button>
            </div>
        </div>;
    }

    const label = status === 'live' ? T('متوصل') : status === 'error' ? T('مشكلة في المكالمة') : status === 'starting' ? T('بجهّز الكاميرا…') : (isHost ? T('مستني حد يدخل') : T('مستني موافقة صاحب الحصة'));

    return <div className="em-call">
        <div className="em-call-stage">
            <div className={'em-call-grid' + (peers.length ? '' : ' solo')}>
                <div className={'em-call-tile me' + (camOff ? ' nocam' : '')}>
                    {localStream ? <video ref={(el) => { if (el) { el.srcObject = localStream; void el.play().catch(() => undefined); } }} className="em-call-remote" playsInline autoPlay muted /> : null}
                    <span className="em-call-av">{T('أنا').slice(0, 1)}</span>
                    <span className="em-call-nm">{T('أنا')}</span>
                </div>
                {peers.map((p) => <div key={p.id} className={'em-call-tile' + (p.role === 'host' ? ' main' : '') + (p.camOff ? ' nocam' : '')}>
                    <video ref={(el) => { if (el && p.stream) { el.srcObject = p.stream; void el.play().catch(() => undefined); } }} className="em-call-remote" playsInline autoPlay />
                    <span className="em-call-av">{(p.role === 'host' ? T('صاحب الحصة') : (p.name || T('طالب'))).slice(0, 1)}</span>
                    <span className="em-call-nm">{p.role === 'host' ? T('صاحب الحصة') : (p.name || T('طالب'))}</span>
                </div>)}
            </div>
            {board ? <div className="em-call-board">
                <iframe title={T('السبورة')} src={`/board/#${room}`} style={{ width: '100%', height: '100%', border: 0 }} />
            </div> : null}
            {appOpen ? <div className="em-call-board">
                <iframe title={T('التطبيق')} src="/#/games" style={{ width: '100%', height: '100%', border: 0 }} />
            </div> : null}
            {status === 'live' ? <div className="em-call-bar">
                <button type="button" className={'em-call-btn' + (camOff ? '' : ' is-on')} onClick={toggleCam}>{camOff ? T('شغّل الكاميرا') : T('الكاميرا')}</button>
                <button type="button" className="em-call-btn" onClick={() => { if (sharing) stopShare(); else startShare(); }}>{sharing ? T('ارجع للكاميرا') : T('شارك الشاشة')}</button>
                {isHost ? <>
                    <button type="button" className="em-call-btn" onClick={() => setBoard(!board)}>{board ? T('اقفل السبورة') : T('افتح السبورة')}</button>
                    <button type="button" className="em-call-btn" onClick={() => setAppOpen(!appOpen)}>{appOpen ? T('اقفل التطبيق') : T('افتح التطبيق')}</button>
                    <button type="button" className={'em-call-btn' + (control ? ' is-on' : '')} onClick={toggleControl}>{control ? T('اقفل التحكم') : T('اسمح بالتحكم')}</button>
                    <button type="button" className="em-call-btn" onClick={() => setShowMembers(!showMembers)}>{T('المسموح لهم')}</button>
                </> : null}
            </div> : null}
            {showMembers && isHost ? <div className="em-call-overlay">
                <div className="em-call-state">{T('المسموح لهم')}</div>
                {members.length ? members.map((nm) => <div key={nm} className="em-call-row">
                    <span>{nm}</span>
                    <button type="button" className="em-call-btn" onClick={() => revoke(nm)}>{T('شيله')}</button>
                </div>) : <div className="em-call-note">{T('لسه محدش معتمد.')}</div>}
                <button type="button" className="em-call-btn" onClick={() => setShowMembers(false)}>{T('اقفل')}</button>
            </div> : null}
            {status !== 'live' ? <div className="em-call-overlay">
                <div className="em-call-state">{ask ? `${ask.name} ${T('عايز يدخل')}` : label}</div>
                {ask ? <div className="em-call-bar">
                    <button type="button" className="em-btn em-sheet-primary em-call-allow" onClick={allow}>{T('اسمح بالدخول')}</button>
                    <button type="button" className="em-call-btn" onClick={deny}>{T('ارفض')}</button>
                </div> : null}
                {note ? <div className="em-call-note">{note}</div> : null}
                {isHost && link ? <div className="em-call-bar">
                    <button type="button" className="em-call-btn" onClick={() => { void navigator.clipboard.writeText(link).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1800); }); }}>{copied ? T('اتنسخ') : T('انسخ لينك المكالمة')}</button>
                    <button type="button" className="em-call-btn" onClick={() => { void navigator.clipboard.writeText(`${WORKER_URL}/call#${room}`).then(() => { setCopiedAlt(true); window.setTimeout(() => setCopiedAlt(false), 1800); }); }}>{copiedAlt ? T('اتنسخ') : T('لينك بديل')}</button>
                </div> : null}
                {isHost && link ? <div className="em-call-link" dir="ltr">{link}</div> : null}
            </div> : null}
        </div>
    </div>;
}
