// صورة جدول الأسبوع للمشاركة (واتساب وغيره) — بتترسم على canvas جوه التطبيق.
export type ExportSession = { d: string; name: string; start: number; end: number; online?: boolean };

const DAYS_AR = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
const ar = (n: number | string): string => String(n).replace(/\d/g, (c) => AR_DIGITS[Number(c)]);
const hhmm = (m: number): string => ar(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
const ymd = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** returns a PNG data URL for one week starting Saturday. */
export function weekImage(opts: {
    days: Date[];
    sessions: ExportSession[];
    title: string;
    subtitle?: string;
    accent?: string;
    font?: string;
}): string {
    const { days, sessions } = opts;
    const W = 1080;
    const pad = 40;
    const labelW = 66;
    const headH = 190;
    const colW = (W - pad * 2 - labelW) / 7;
    const rowH = 96;
    const keys = days.map(ymd);
    const list = sessions.filter((s) => keys.includes(s.d));
    const minStart = list.length ? Math.min(...list.map((s) => s.start)) : 8 * 60;
    const maxEnd = list.length ? Math.max(...list.map((s) => s.end)) : 14 * 60;
    const from = Math.floor(minStart / 60) * 60;
    const to = Math.ceil(maxEnd / 60) * 60;
    const rows = Math.max(1, Math.round((to - from) / 60));
    // 1.14.152: الارتفاع كان ناقص مسافة عناوين الأيام (٩٠px) فآخر حصة كانت بتتقص من تحت.
    const H = headH + 90 + rows * rowH + 40;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    if (!g) return '';
    const accent = opts.accent || '#1d4e74';
    const font = opts.font || 'system-ui, "Segoe UI", Tahoma, sans-serif';
    g.fillStyle = '#f4f6f9';
    g.fillRect(0, 0, W, H);
    // header
    g.fillStyle = accent;
    g.fillRect(0, 0, W, headH - 30);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.direction = 'rtl';
    g.font = `bold 44px ${font}`;
    g.fillText(opts.title, W / 2, 74);
    if (opts.subtitle) {
        g.font = `28px ${font}`;
        g.fillStyle = 'rgba(255,255,255,.85)';
        g.fillText(opts.subtitle, W / 2, 122);
    }
    // day columns
    const gridTop = headH;
    g.fillStyle = '#ffffff';
    g.fillRect(pad + labelW, gridTop - 10, W - pad * 2 - labelW, 90 + rows * rowH + 20);
    for (let i = 0; i < 7; i++) {
        const x = pad + labelW + i * colW;
        const d = days[i];
        const isToday = ymd(new Date()) === ymd(d);
        g.fillStyle = isToday ? accent : '#1f2937';
        g.font = `bold 26px ${font}`;
        g.textAlign = 'center';
        g.direction = 'rtl';
        g.fillText(DAYS_AR[(d.getDay() + 1) % 7], x + colW / 2, gridTop + 34);
        g.fillStyle = isToday ? accent : '#6b7280';
        g.font = `24px ${font}`;
        g.fillText(ar(d.getDate()), x + colW / 2, gridTop + 66);
        g.strokeStyle = '#e5e7eb';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x, gridTop + 80);
        g.lineTo(x, gridTop + rows * rowH + 10);
        g.stroke();
    }
    // hour lines + labels
    for (let r = 0; r <= rows; r++) {
        const y = gridTop + 90 + r * rowH;
        g.strokeStyle = '#eef1f4';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(pad + labelW, y);
        g.lineTo(W - pad, y);
        g.stroke();
        if (r < rows) {
            g.fillStyle = '#9ca3af';
            g.font = `20px ${font}`;
            g.textAlign = 'left';
            g.direction = 'ltr';
            g.fillText(ar(Math.floor((from + r * 60) / 60)) + ':00', pad, y + 28);
        }
    }
    // session chips
    for (let i = 0; i < 7; i++) {
        const key = keys[i];
        const daySessions = list.filter((s) => s.d === key).sort((a, b) => a.start - b.start);
        for (const s of daySessions) {
            const x = pad + labelW + i * colW + 6;
            const y = gridTop + 90 + ((s.start - from) / 60) * rowH + 4;
            const h = Math.max(58, ((s.end - s.start) / 60) * rowH - 8);
            const w = colW - 12;
            g.fillStyle = s.online ? '#dbeafe' : '#fde2e4';
            g.strokeStyle = s.online ? '#93c5fd' : '#f9a8b4';
            g.lineWidth = 2;
            const rr = 12;
            g.beginPath();
            g.moveTo(x + rr, y);
            g.arcTo(x + w, y, x + w, y + h, rr);
            g.arcTo(x + w, y + h, x, y + h, rr);
            g.arcTo(x, y + h, x, y, rr);
            g.arcTo(x, y, x + w, y, rr);
            g.closePath();
            g.fill();
            g.stroke();
            g.fillStyle = s.online ? '#1e3a8a' : '#7f1d1d';
            g.textAlign = 'center';
            g.direction = 'rtl';
            g.font = `bold 22px ${font}`;
            g.fillText(s.name.slice(0, 10), x + w / 2, y + 26);
            g.font = `20px ${font}`;
            g.fillText(hhmm(s.start), x + w / 2, y + 52);
        }
    }
    return c.toDataURL('image/png');
}
