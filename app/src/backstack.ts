// Android Back: every open dialog, sheet or game screen owns one history entry, so Back closes it instead of leaving the app.
import { useEffect, useRef } from 'react';

type Entry = { fn: () => void };
const stack: Entry[] = [];
let ignore = 0;
let pending = 0;
let leaving = 0;

/** استخدمها قبل التنقل لصفحة تانية من جوه شيت/ديالوج: بتمنع history.back() من إلغاء التنقل. */
export function leaveThrough() { leaving++; }
let wired = false;

function wire() {
    if (wired || typeof window === 'undefined') return;
    wired = true;
    window.addEventListener('popstate', () => {
        if (ignore > 0) { ignore--; return; }
        const top = stack.pop();
        if (top) top.fn();
    });
}

export function useBackClose(active: boolean, close: () => void) {
    const ref = useRef(close);
    ref.current = close;
    useEffect(() => {
        if (!active) return;
        wire();
        const e: Entry = { fn: () => ref.current() };
        stack.push(e);
        if (pending > 0) pending--; else window.history.pushState(window.history.state, '');
        return () => {
            const i = stack.indexOf(e);
            if (i < 0) return;
            stack.splice(i, 1);
            if (leaving > 0) { leaving--; return; }
            pending++;
            window.setTimeout(() => { if (pending > 0) { pending--; ignore++; window.history.back(); } }, 0);
        };
    }, [active]);
}
