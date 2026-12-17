import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { T } from './i18n';

// مكالمة فيديو ١ ضد ١ من غير سيرفر في النص: الصوت والصورة بين الجهازين مباشرة (WebRTC).
// السيجنال بيمشي على WebSocket من الـWorker لغرفة واحدة (Durable Object) فالتوصيل فوري.
// الطالب بيدخل باللينك من غير حساب، وبيفضل مستني لحد ما صاحب الحصة يسمح له بالدخول.
// وفيه سبورة: لو المضيف سمح بالتحكم، دوسة الطالب بتتنفذ فعلًا على سبورة المضيف.
const WORKER_URL = 'https://er4-push.er4-mgr.workers.dev';
const WS_URL = 'wss://er4-push.er4-mgr.workers.dev';
const STUN = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
const BOARD = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];

export function CallPage() {
    const { room: param } = useParams();
    const [state, setState] = useState<'starting' | 'waiting' | 'connecting' | 'live' | 'error'>('starting');
    const [note, setNote] = useState('');
    const [room, setRoom] = useState(param && param !== 'new' ? param : '');
    const [ask, setAsk] = useState(false);
    const [sharing, setSharing] = useState(false);
    const [board, setBoard] = useState(false);
    const [hits, setHits] = useState<Record<number, number>>({});
    const [control, setControl] = useState(false);
    const [guestCtl, setGuestCtl] = useState(false);
    const localRef = useRef<HTMLVideoElement | null>(null);
    const remoteRef = useRef<HTMLVideoElement | null>(null);
    const pcRef = useRef<RTCPeerConnection | null>(null);
    const sendRef = useRef<((m: unknown) => void) | null>(null);
    const dcRef = useRef<RTCDataChannel | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const camTrackRef = useRef<MediaStreamTrack | null>(null);
    const senderRef = useRef<RTCRtpSender | null>(null);
    const shareRef = useRef<MediaStream | null>(null);
    const hostRef = useRef(false);

    const bump = (i: number) => setHits((p) => ({ ...p, [i]: (p[i] ?? 0) + 1 }));

    useEffect(() => {
        let closed = false;
        let ws: WebSocket | null = null;
        let pc: RTCPeerConnection | null = null;
        let stream: MediaStream | null = null;

        // دوسة الطالب بتيجي إحداثيات نسبة، والمضيف بينفذها على اللي تحتها في شاشته.
        const applyClick = (fx: number, fy: number) => {
            const x = Math.round(fx * window.innerWidth);
            const y = Math.round(fy * window.innerHeight);
            const el = document.elementFromPoint(x, y) as HTMLElement | null;
            if (!el) return;
            const cell = el.closest('[data-cell]');
            if (cell) { bump(Number((cell as HTMLElement).dataset.cell)); return; }
            el.click();
        };
        const onCtl = (m: any) => {
            if (m.t === 'control') setGuestCtl(Boolean(m.on));
            if (m.t === 'click' && hostRef.current) applyClick(Number(m.x), Number(m.y));
        };

        const start = async () => {
            let id = param && param !== 'new' ? param : '';
            const host = !id;
            hostRef.current = host;
            if (host) {
                const r = await fetch(`${WORKER_URL}/call/new`, { method: 'POST' });
                const j = await r.json().catch(() => null);
                if (!j || !j.room) { setState('error'); setNote(T('معرفتش أفتح المكالمة. جرّب تاني.')); return; }
                id = j.room as string;
                setRoom(id);
                try { window.history.replaceState(null, '', `#/call/${id}`); } catch { /* non-fatal */ }
            }
            try {
                stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true });
            } catch {
                setState('error');
                setNote(T('محتاج إذن الكاميرا والميكروفون عشان المكالمة تشتغل.'));
                return;
            }
            if (localRef.current) { localRef.current.srcObject = stream; void localRef.current.play().catch(() => undefined); }

            pc = new RTCPeerConnection({ iceServers: STUN });
            pcRef.current = pc;
            for (const tr of stream.getTracks()) pc.addTrack(tr, stream);
            streamRef.current = stream;
            camTrackRef.current = stream.getVideoTracks()[0] ?? null;
            senderRef.current = pc.getSenders().find((x) => x.track && x.track.kind === 'video') ?? null;
            pc.ontrack = (ev) => {
                if (remoteRef.current && ev.streams[0]) {
                    remoteRef.current.srcObject = ev.streams[0];
                    void remoteRef.current.play().catch(() => undefined);
                }
            };
            pc.onconnectionstatechange = () => {
                const s = pc?.connectionState;
                if (s === 'connected') setState('live');
                else if (s === 'connecting') setState('connecting');
                else if (s === 'failed') { setState('error'); setNote(T('الاتصال اتقطع. افتح اللينك تاني.')); }
            };

            // قناة بيانات للتحكم: المضيف بيفتحها والطالب بيستقبلها.
            if (host) {
                const dc = pc.createDataChannel('ctl');
                dcRef.current = dc;
                dc.onmessage = (ev) => { try { onCtl(JSON.parse(String(ev.data))); } catch { /* ignore */ } };
            } else {
                pc.ondatachannel = (ev) => {
                    dcRef.current = ev.channel;
                    ev.channel.onmessage = (e2) => { try { onCtl(JSON.parse(String(e2.data))); } catch { /* ignore */ } };
                };
            }

            ws = new WebSocket(`${WS_URL}/ws/${id}`);
            const send = (m: unknown) => { try { ws?.send(JSON.stringify(m)); } catch { /* ignore */ } };
            sendRef.current = send;
            pc.onicecandidate = (ev) => { if (ev.candidate) send({ t: 'cand', c: ev.candidate.toJSON() }); };

            ws.onopen = () => {
                if (!host || !pc) { setState('connecting'); send({ t: 'hello' }); return; }
                setState('waiting');
            };
            ws.onmessage = async (ev) => {
                if (!pc) return;
                let m: any;
                try { m = JSON.parse(String(ev.data)); } catch { return; }
                if (m.t === 'hello' && host) {
                    setAsk(true);
                } else if (m.t === 'offer' && !host) {
                    await pc.setRemoteDescription({ type: 'offer', sdp: String(m.sdp || '') });
                    const ans = await pc.createAnswer();
                    await pc.setLocalDescription(ans);
                    send({ t: 'answer', sdp: ans.sdp });
                    setState('connecting');
                } else if (m.t === 'answer' && host) {
                    await pc.setRemoteDescription({ type: 'answer', sdp: String(m.sdp || '') });
                } else if (m.t === 'cand' && m.c) {
                    try { await pc.addIceCandidate(m.c); } catch { /* candidate قديم */ }
                }
            };
            ws.onerror = () => { if (!closed) { setState('error'); setNote(T('الاتصال اتقطع. افتح اللينك تاني.')); } };
        };
        void start();
        return () => {
            closed = true;
            try { ws?.close(); } catch { /* ignore */ }
            try { pc?.close(); } catch { /* ignore */ }
            stream?.getTracks().forEach((t) => t.stop());
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // مشاركة الشاشة: بنبدّل مسار الفيديو في نفس الاتصال (replaceTrack) فالمكالمة ما تتقطعش،
    // ولما نقفل المشاركة بنرجّع الكاميرا تاني.
    const startShare = () => {
        void (async () => {
            try {
                const ds = await (navigator.mediaDevices as MediaDevices & { getDisplayMedia: (c?: unknown) => Promise<MediaStream> }).getDisplayMedia({ video: { frameRate: 15 } });
                const t = ds.getVideoTracks()[0];
                if (!t || !senderRef.current) return;
                shareRef.current = ds;
                t.addEventListener('ended', () => { stopShare(); });
                await senderRef.current.replaceTrack(t);
                if (localRef.current) { localRef.current.srcObject = ds; void localRef.current.play().catch(() => undefined); }
                setSharing(true);
            } catch { /* المستخدم قفل نافذة الاختيار */ }
        })();
    };
    const stopShare = () => {
        shareRef.current?.getTracks().forEach((t) => t.stop());
        shareRef.current = null;
        const cam = camTrackRef.current;
        if (cam && senderRef.current) void senderRef.current.replaceTrack(cam);
        if (localRef.current && streamRef.current) {
            localRef.current.srcObject = streamRef.current;
            void localRef.current.play().catch(() => undefined);
        }
        setSharing(false);
    };
    const approve = () => {
        setAsk(false);
        setState('connecting');
        const pc = pcRef.current;
        if (!pc) return;
        void (async () => {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            sendRef.current?.({ t: 'offer', sdp: offer.sdp });
        })();
    };
    const toggleControl = () => {
        const next = !control;
        setControl(next);
        try { dcRef.current?.send(JSON.stringify({ t: 'control', on: next })); } catch { /* ignore */ }
    };
    const guestClick = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!guestCtl) return;
        const v = remoteRef.current;
        if (!v) return;
        const rect = v.getBoundingClientRect();
        const vw = v.videoWidth || 16;
        const vh = v.videoHeight || 9;
        const scale = Math.min(rect.width / vw, rect.height / vh);
        const w = vw * scale;
        const h = vh * scale;
        const left = rect.left + (rect.width - w) / 2;
        const top = rect.top + (rect.height - h) / 2;
        const fx = (e.clientX - left) / w;
        const fy = (e.clientY - top) / h;
        if (fx < 0 || fy < 0 || fx > 1 || fy > 1) return;
        try { dcRef.current?.send(JSON.stringify({ t: 'click', x: fx, y: fy })); } catch { /* ignore */ }
    };

    const label = state === 'live' ? T('متوصل') : state === 'waiting' ? T('مستني الطرف التاني يفتح اللينك') : state === 'connecting' ? T('بيوصل…') : state === 'error' ? T('مشكلة في المكالمة') : T('بجهّز الكاميرا…');

    return <div className="em-call">
        <div className="em-call-stage">
            <video ref={remoteRef} className="em-call-remote" playsInline autoPlay />
            <video ref={localRef} className="em-call-local" playsInline autoPlay muted />
            {board ? <div className="em-call-board">
                {BOARD.map((ch, i) => <button key={ch} type="button" data-cell={i} className={'em-call-cell' + ((hits[i] ?? 0) > 0 ? ' is-hit' : '')} onClick={() => bump(i)}>
                    <span>{ch}</span><b>{hits[i] ?? 0}</b>
                </button>)}
            </div> : null}
            {state === 'live' ? <div className="em-call-bar">
                <button type="button" className="em-call-btn" onClick={() => { if (sharing) stopShare(); else startShare(); }}>{sharing ? T('ارجع للكاميرا') : T('شارك الشاشة')}</button>
                {hostRef.current ? <>
                    <button type="button" className="em-call-btn" onClick={() => setBoard(!board)}>{board ? T('اقفل السبورة') : T('افتح السبورة')}</button>
                    <button type="button" className={'em-call-btn' + (control ? ' is-on' : '')} onClick={toggleControl}>{control ? T('اقفل التحكم') : T('اسمح بالتحكم')}</button>
                </> : null}
            </div> : null}
            {!hostRef.current && guestCtl ? <div className="em-call-click" onPointerDown={guestClick} /> : null}
            {state !== 'live' ? <div className="em-call-overlay">
                <div className="em-call-state">{ask ? T('في حد طالب يدخل الحصة') : label}</div>
                {ask ? <button type="button" className="em-btn em-sheet-primary em-call-allow" onClick={approve}>{T('اسمح بالدخول')}</button> : null}
                {note ? <div className="em-call-note">{note}</div> : null}
                {room ? <div className="em-call-link" dir="ltr">{`${location.origin}${location.pathname}#/call/${room}`}</div> : null}
            </div> : null}
        </div>
    </div>;
}
