/**
 * Local stand-ins for the hosted-File kit components, so the same app code
 * runs as a standalone PWA. Routing: react-router-dom. State: localStorage.
 */
import React, { useEffect, useState } from 'react';
import { T as tr } from './i18n';
import { Link as RLink, NavLink as RNavLink, Routes as RRoutes, Route as RRoute } from 'react-router-dom';

export function FileCard({ children, lang, dir }: { children: React.ReactNode; lang?: string; dir?: string }) {
    return <div className="file-card" lang={lang} dir={dir as 'rtl' | 'ltr' | undefined}>{children}</div>;
}

export function Header({ title, fact, intro }: { title: string; fact?: string; intro?: string }) {
    return <header className="file-header">
        <h1 className="file-title">{title}</h1>
        {fact ? <p className="file-caption">{fact}</p> : null}
        {intro ? <p className="file-intro">{intro}</p> : null}
    </header>;
}

export function Caption({ children }: { children: React.ReactNode }) {
    return <p className="file-caption">{children}</p>;
}

// أيقونات outline مضمونة الرسم (SVG) — بنمط Glück، من غير اعتماد على خط الإيموجي في الجهاز.
const ICONS: Record<string, React.ReactNode> = {
    home: <><path d="M3.5 11 12 3.8 20.5 11" /><path d="M6 9.8V20h12V9.8" /><path d="M9.8 20v-5.4h4.4V20" /></>,
    cap: <><path d="M2.8 9.3 12 4.8l9.2 4.5L12 13.8z" /><path d="M6.4 11.3v4.2c0 1.6 2.5 2.9 5.6 2.9s5.6-1.3 5.6-2.9v-4.2" /><path d="M21.2 9.3v5.2" /></>,
    users: <><circle cx="8.6" cy="8.2" r="3.1" /><path d="M3.4 19.2c.5-3 2.6-4.6 5.2-4.6s4.7 1.6 5.2 4.6" /><circle cx="16.4" cy="9.4" r="2.5" /><path d="M15.9 14.9c2.7.3 4.3 1.8 4.7 4.3" /></>,
    check: <><circle cx="12" cy="12" r="8.6" /><path d="M8.2 12.3l2.6 2.6 5-5.4" /></>,
    book: <><path d="M6.2 3.8h11.6v16.4H7.6a2 2 0 0 1-1.4-2V5.6a1.8 1.8 0 0 1 1.8-1.8z" /><path d="M9 8.4h5.8 M9 12h5.8" /></>,
    card: <><rect x="2.4" y="5.8" width="19.2" height="13" rx="1.8" /><path d="M2.4 10h19.2 M6 14.6h4" /></>,
    doc: <><path d="M6.5 3.5h7.2l4 4v13H6.5z" /><path d="M13.2 3.5v4.4h4.4" /><path d="M9.3 12.4h5.4 M9.3 15.8h5.4" /></>,
    chart: <><path d="M4 4v15.4h16" /><path d="M8.2 15.6v-4.4 M12.2 15.6V8.6 M16.2 15.6v-2.6" /></>,
    game: <><path d="M7.2 7.6h9.6a4.6 4.6 0 0 1 4.6 4.6c0 2.7-1.9 4.4-3.9 4.4-1.2 0-2-.7-2.8-1.6H9.3c-.8.9-1.6 1.6-2.8 1.6-2 0-3.9-1.7-3.9-4.4A4.6 4.6 0 0 1 7.2 7.6z" /><path d="M8.4 10.6v3.2 M6.8 12.2h3.2" /><path d="M15.9 11h.01 M17.9 13h.01" /></>,
    gear: <><path d="M4.5 7.2h6.4 M14.9 7.2h4.6" /><circle cx="12.7" cy="7.2" r="1.8" /><path d="M4.5 12h9.6 M18.1 12h1.4" /><circle cx="15.9" cy="12" r="1.8" /><path d="M4.5 16.8h4.2 M12.7 16.8h6.8" /><circle cx="10.5" cy="16.8" r="1.8" /></>,
    plus: <path d="M12 5v14 M5 12h14" />,
    clock: <><circle cx="12" cy="12" r="8.6" /><path d="M12 7.2V12l3.2 2" /></>,
    chat: <><path d="M4 5.2h16a1.4 1.4 0 0 1 1.4 1.4v8.8a1.4 1.4 0 0 1-1.4 1.4h-7.4l-4.4 3.8v-3.8H4a1.4 1.4 0 0 1-1.4-1.4V6.6A1.4 1.4 0 0 1 4 5.2z" /><path d="M8 9.4h8 M8 12.4h5" /></>,
    link: <><path d="M10 14.2a4.2 4.2 0 0 0 6 0l2.8-2.8a4.24 4.24 0 0 0-6-6L11.5 6.7" /><path d="M14 9.8a4.2 4.2 0 0 0-6 0l-2.8 2.8a4.24 4.24 0 0 0 6 6l1.3-1.3" /></>,
};
export function Ic({ n, s = 20, w = 1.8 }: { n: string; s?: number; w?: number }) {
    return <svg className="em-svg" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[n] ?? null}</svg>;
}

export function Group({ label, heading, icon, children }: { label: string; heading?: boolean | string; icon?: string; children: React.ReactNode }) {
    return <section className="file-group" aria-label={label}>
        {heading ? <h2>{icon ? <img className="em-ico" src={`icons/${icon}.png`} alt="" /> : null}{typeof heading === 'string' ? heading : label}</h2> : null}
        {children}
    </section>;
}

export function Callout({ title, children }: { title: string; tone?: string; children: React.ReactNode }) {
    return <aside className="file-group">
        <h2>{title}</h2>
        <p className="file-caption">{children}</p>
    </aside>;
}

export function Closing({ children }: { children: React.ReactNode }) {
    return <footer className="file-caption">{children}</footer>;
}

export function FileButton({ variant, disabled, onClick, children }: { variant?: string; disabled?: boolean; onClick?: () => void; children: React.ReactNode }) {
    return <button type="button" className={variant === 'primary' ? 'em-btn' : 'em-ghost'} disabled={disabled} onClick={onClick}>{children}</button>;
}

export function CopyButton({ text, label, variant }: { text: string; label: string; variant?: string }) {
    const [done, setDone] = useState(false);
    return <>
        <button type="button" className={variant === 'primary' ? 'em-btn' : 'em-ghost'} onClick={() => {
            void navigator.clipboard.writeText(text).then(() => {
                setDone(true);
                setTimeout(() => setDone(false), 2000);
            });
        }}>{label}</button>
        {done ? <p role="status" className="file-caption">{tr('تم النسخ')}</p> : null}
    </>;
}

export const Link = RLink;
export const NavLink = RNavLink;
export const Routes = RRoutes;
export const Route = RRoute;

type Saved = { ready: boolean; message: string };

export function useLocalState<T>(key: string, initial: T): [T, (v: T | ((p: T) => T)) => void, Saved] {
    const [value, setValue] = useState<T>(() => {
        try {
            const raw = localStorage.getItem(key);
            return raw ? (JSON.parse(raw) as T) : initial;
        } catch {
            return initial;
        }
    });
    const [saved, setSaved] = useState<Saved>({ ready: true, message: '' });
    useEffect(() => {
        try {
            localStorage.setItem(key, JSON.stringify(value));
            setSaved({ ready: true, message: tr('بيتسجل على الجهاز ده بس — مسح بيانات المتصفح بيمسحه، ومفيش مزامنة بين الأجهزة. خد نسخة احتياطية من صفحة التقرير والنسخ.') });
        } catch {
            setSaved({ ready: false, message: tr('مساحة التخزين على الجهاز مش متاحة — التعديلات مش بتتحفظ.') });
        }
    }, [key, value]);
    return [value, setValue, saved];
}

export function useFileContext() {
    return { isOwnerUser: true };
}
