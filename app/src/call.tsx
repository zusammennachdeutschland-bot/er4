import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { T } from './i18n';

// مكالمة فيديو ١ ضد ١ من غير سيرفر في النص: الصوت والصورة بين الجهازين مباشرة (WebRTC).
// السيجنال بيمشي على WebSocket من الـWorker لغرفة واحدة (Durable Object) فالتوصيل فوري.
// الطالب بيدخل باللينك من غير حساب، وبيفضل مستني لحد ما صاحب الحصة يسمح له بالدخول.
const WORKER_URL = 'https://er4-push.er4-mgr.workers.dev';
const WS_URL = 'wss://er4-push.er4-mgr.workers.dev';
const STUN = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];

export function CallPage() {
    const { room: param } = useParams();
    const [state, setState] = useState<'starting' | 'waiting' | 'connecting' | 'live' | 'error'>('starting');
    const [note, setNote] = useState('');
    const [room, setRoom] = useState(param && param !== 'new' ? param : '');
    const [ask, setAsk] = useState(false);
    const localRef = useRef<HTMLVideoElement | null>(null);
    const remoteRef = useRef<HTMLVideoElement | null>(null);
    const pcRef = useRef<RTCPeerConnection | null>(null);
    const sendRef = useRef<((m: unknown) => void) | null>(null);

    useEffect(() => {
        let closed = false;
        let ws: WebSocket | null = null;
        let pc: RTCPeerConnection | null = null;
        let stream: MediaStream | null = null;

        const start = async () => {
            let id = param && param !== 'new' ? param : '';
            const host = !id;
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

            ws = new WebSocket(`${WS_URL}/ws/${id}`);
            const send = (m: unknown) => { try { ws?.send(JSON.stringify(m)); } catch { /* ignore */ } };
            sendRef.current = send;
            pc.onicecandidate = (ev) => { if (ev.candidate) send({ t: 'cand', c: ev.candidate.toJSON() }); };

            // المضيف مش بيفتح الكاميرا للطالب غير لما يدوس "اسمح بالدخول".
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

    const label = state === 'live' ? T('متوصل') : state === 'waiting' ? T('مستني الطرف التاني يفتح اللينك') : state === 'connecting' ? T('بيوصل…') : state === 'error' ? T('مشكلة في المكالمة') : T('بجهّز الكاميرا…');

    return <div className="em-call">
        <div className="em-call-stage">
            <video ref={remoteRef} className="em-call-remote" playsInline autoPlay />
            <video ref={localRef} className="em-call-local" playsInline autoPlay muted />
            {state !== 'live' ? <div className="em-call-overlay">
                <div className="em-call-state">{ask ? T('في حد طالب يدخل الحصة') : label}</div>
                {ask ? <button type="button" className="em-btn em-sheet-primary em-call-allow" onClick={approve}>{T('اسمح بالدخول')}</button> : null}
                {note ? <div className="em-call-note">{note}</div> : null}
                {room ? <div className="em-call-link" dir="ltr">{`${location.origin}${location.pathname}#/call/${room}`}</div> : null}
            </div> : null}
        </div>
    </div>;
}
