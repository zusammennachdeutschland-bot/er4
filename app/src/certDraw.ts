// شهادات الإتمام: بترسم A4 على canvas (عربي أو ألماني) وبتطلع PDF جاهز للطباعة أو المشاركة.
// الشعار واسم صاحب البرنامج بييجوا من بروفايل الجهاز، فمفيش أي بيانات متشحنة في الملفات.
import logoMain from './logo.png';
import { GUEST } from './variant';

export type CertLang = 'ar' | 'de';
export type CertTemplateId = 'classic' | 'ornament' | 'modern' | 'emerald' | 'minimal' | 'royal' | 'gold' | 'kids';

export type CertContent = {
    name: string;
    level: string;
    course: string;
    lang: CertLang;
    date: string;
    serial: string;
    teacher: string;
    subject: string;
    note?: string;
};

export const TEMPLATE_IDS: CertTemplateId[] = ['classic', 'ornament', 'modern', 'emerald', 'minimal', 'royal', 'gold', 'kids'];

const SERIF = '"Noto Naskh Arabic","Amiri",Georgia,"Times New Roman",serif';
const SANS = '"Noto Sans Arabic","Segoe UI",system-ui,Roboto,Arial,sans-serif';
const GOLD = '#bf9a43';
const NAVY = '#173d5c';
const CREAM = '#fdfaf2';

type Theme = { ink: string; sub: string; gold: string; font: string; align: 'center' | 'start'; seal: boolean; logoW: number };
const THEMES: Record<CertTemplateId, Theme> = {
    classic: { ink: NAVY, sub: '#5b6b7d', gold: GOLD, font: SERIF, align: 'center', seal: true, logoW: 150 },
    ornament: { ink: '#3a2d16', sub: '#7a6a4a', gold: GOLD, font: SERIF, align: 'center', seal: true, logoW: 150 },
    modern: { ink: '#14213d', sub: '#5b6b7d', gold: GOLD, font: SANS, align: 'start', seal: false, logoW: 132 },
    emerald: { ink: '#f6efdc', sub: '#cfe0d2', gold: GOLD, font: SERIF, align: 'center', seal: true, logoW: 150 },
    minimal: { ink: '#20262e', sub: '#6b7280', gold: '#20262e', font: SANS, align: 'center', seal: false, logoW: 128 },
    royal: { ink: '#f4e9d0', sub: '#d9c9a6', gold: '#e0b95f', font: SERIF, align: 'center', seal: true, logoW: 150 },
    gold: { ink: '#2a2418', sub: '#6b5b3a', gold: '#a8842f', font: SERIF, align: 'center', seal: true, logoW: 148 },
    kids: { ink: '#1f3556', sub: '#4b6584', gold: '#2f8fd6', font: SANS, align: 'center', seal: false, logoW: 130 },
};

let logoCache: Promise<HTMLImageElement | null> | null = null;
function loadLogo(): Promise<HTMLImageElement | null> {
    if (!logoCache) {
        logoCache = new Promise((res) => {
            const img = new Image();
            img.onload = () => res(img);
            img.onerror = () => res(null);
            img.src = GUEST ? 'logo-guest.png' : logoMain;
        });
    }
    return logoCache;
}

const font = (weight: number | string, size: number, fam: string): string => `${weight} ${size}px ${fam}`;

/** يصغّر الخط لحد ما النص يدخل في العرض المطلوب. */
function fit(g: CanvasRenderingContext2D, text: string, maxW: number, size: number, weight: number | string, fam: string): number {
    let s = size;
    for (; s > 12; s -= 1.5) {
        g.font = font(weight, s, fam);
        if (g.measureText(text).width <= maxW) break;
    }
    return s;
}

function wrap(g: CanvasRenderingContext2D, text: string, maxW: number): string[] {
    const words = text.split(/\s+/).filter(Boolean);
    const out: string[] = [];
    let line = '';
    for (const w of words) {
        const tryLine = line ? line + ' ' + w : w;
        if (g.measureText(tryLine).width <= maxW || !line) line = tryLine;
        else { out.push(line); line = w; }
    }
    if (line) out.push(line);
    return out;
}

function star(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string): void {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 === 0 ? r : r * 0.42;
        const x = cx + Math.cos(a) * rr;
        const y = cy + Math.sin(a) * rr;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
    g.fillStyle = color;
    g.fill();
}

function seal(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, gold: string, dark: boolean): void {
    g.save();
    g.strokeStyle = gold;
    g.lineWidth = 3;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 1.2;
    g.beginPath(); g.arc(cx, cy, r - 9, 0, Math.PI * 2); g.stroke();
    if (!dark) { g.fillStyle = 'rgba(191,154,67,.10)'; g.beginPath(); g.arc(cx, cy, r - 9, 0, Math.PI * 2); g.fill(); }
    star(g, cx, cy - 6, r * 0.46, gold);
    g.fillStyle = gold;
    g.font = font(700, 12, SANS);
    g.textAlign = 'center';
    g.direction = 'ltr';
    g.fillText('ER4', cx, cy + r * 0.52);
    g.restore();
}

function cornerFlourish(g: CanvasRenderingContext2D, x: number, y: number, sx: number, sy: number, color: string): void {
    g.strokeStyle = color;
    g.lineWidth = 2;
    [44, 70].forEach((d) => {
        g.beginPath();
        g.moveTo(x + d * sx, y);
        g.quadraticCurveTo(x, y, x, y + d * sy);
        g.stroke();
    });
    g.beginPath();
    g.moveTo(x + 12 * sx, y + 12 * sy);
    g.lineTo(x + 26 * sx, y + 12 * sy);
    g.lineTo(x + 12 * sx, y + 26 * sy);
    g.closePath();
    g.fillStyle = color;
    g.fill();
}

function drawFrame(g: CanvasRenderingContext2D, tpl: CertTemplateId, t: Theme): void {
    if (tpl === 'classic') {
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1000, 1414);
        g.fillStyle = NAVY;
        g.fillRect(0, 0, 1000, 24); g.fillRect(0, 1390, 1000, 24);
        g.fillRect(0, 0, 24, 1414); g.fillRect(976, 0, 24, 1414);
        g.strokeStyle = GOLD; g.lineWidth = 2.6; g.strokeRect(54, 54, 892, 1306);
        return;
    }
    if (tpl === 'ornament') {
        g.fillStyle = CREAM; g.fillRect(0, 0, 1000, 1414);
        g.strokeStyle = GOLD; g.lineWidth = 4; g.strokeRect(44, 44, 912, 1326);
        g.lineWidth = 1.4; g.strokeRect(64, 64, 872, 1286);
        cornerFlourish(g, 64, 64, 1, 1, GOLD);
        cornerFlourish(g, 936, 64, -1, 1, GOLD);
        cornerFlourish(g, 64, 1350, 1, -1, GOLD);
        cornerFlourish(g, 936, 1350, -1, -1, GOLD);
        [500].forEach((x) => {
            [64, 1350].forEach((y) => {
                g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 7, y); g.lineTo(x, y + 7); g.lineTo(x - 7, y);
                g.closePath(); g.fillStyle = GOLD; g.fill();
            });
        });
        return;
    }
    if (tpl === 'modern') {
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1000, 1414);
        g.fillStyle = NAVY; g.fillRect(0, 0, 82, 1414);
        g.fillStyle = GOLD; g.fillRect(82, 0, 5, 1414);
        return;
    }
    if (tpl === 'emerald') {
        const lg = g.createLinearGradient(0, 0, 1000, 1414);
        lg.addColorStop(0, '#0b3629'); lg.addColorStop(1, '#155a41');
        g.fillStyle = lg; g.fillRect(0, 0, 1000, 1414);
        g.strokeStyle = GOLD; g.lineWidth = 3; g.strokeRect(56, 56, 888, 1302);
        g.lineWidth = 1.1; g.strokeRect(74, 74, 852, 1266);
        return;
    }
    if (tpl === 'royal') {
        const lg = g.createLinearGradient(0, 0, 0, 1414);
        lg.addColorStop(0, '#2b1b52'); lg.addColorStop(1, '#3d2263');
        g.fillStyle = lg; g.fillRect(0, 0, 1000, 1414);
        g.strokeStyle = '#e0b95f'; g.lineWidth = 6; g.strokeRect(38, 38, 924, 1338);
        g.lineWidth = 1.6; g.strokeRect(60, 60, 880, 1294);
        [[500, 38], [500, 1376]].forEach(([x, y]) => {
            g.beginPath(); g.moveTo(x, y - 10); g.lineTo(x + 10, y); g.lineTo(x, y + 10); g.lineTo(x - 10, y);
            g.closePath(); g.fillStyle = '#e0b95f'; g.fill();
        });
        return;
    }
    if (tpl === 'gold') {
        g.fillStyle = '#fffdf7'; g.fillRect(0, 0, 1000, 1414);
        g.strokeStyle = '#a8842f'; g.lineWidth = 10; g.strokeRect(30, 30, 940, 1354);
        g.strokeStyle = '#d8c58c'; g.lineWidth = 2; g.strokeRect(52, 52, 896, 1310);
        g.fillStyle = 'rgba(168,132,47,.06)'; g.fillRect(52, 52, 896, 40); g.fillRect(52, 1322, 896, 40);
        return;
    }
    if (tpl === 'kids') {
        g.fillStyle = '#f2f9ff'; g.fillRect(0, 0, 1000, 1414);
        g.strokeStyle = '#7cc0ec'; g.lineWidth = 8; g.strokeRect(34, 34, 932, 1346);
        g.strokeStyle = '#ffd166'; g.lineWidth = 4; g.strokeRect(56, 56, 888, 1302);
        ['#ff9aa2', '#ffd166', '#8ad6a0', '#7cc0ec'].forEach((c, i) => {
            g.fillStyle = c;
            g.beginPath(); g.arc(90 + i * 26, 90, 7, 0, Math.PI * 2); g.fill();
            g.beginPath(); g.arc(910 - i * 26, 1324, 7, 0, Math.PI * 2); g.fill();
        });
        return;
    }
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1000, 1414);
    g.strokeStyle = '#20262e'; g.lineWidth = 1.4; g.strokeRect(72, 72, 856, 1270);
}

export const CERT_TEXT = {
    ar: {
        overline: (level: string) => `المستوى ${level}`,
        title: 'شهادة إتمام دورة',
        lead: 'تشهد إدارة البرنامج أن',
        body: (course: string) => `قد أتم بنجاح دورة «${course}».`,
        date: 'التاريخ',
        serial: 'رقم الشهادة',
    },
    de: {
        overline: (level: string) => `Stufe ${level}`,
        title: 'URKUNDE',
        lead: 'Hiermit wird bestätigt, dass',
        body: (course: string) => `den Kurs „${course}“ erfolgreich abgeschlossen hat.`,
        date: 'Datum',
        serial: 'Urkunden-Nr.',
    },
};

/** بترسم الشهادة على canvas. العرض بالبكسل، والرسم كله بوحدات منطقية 1000×1414 (نسبة A4). */
export async function drawCert(canvas: HTMLCanvasElement, tpl: CertTemplateId, c: CertContent, widthPx = 1240): Promise<void> {
    const k = widthPx / 1000;
    canvas.width = Math.round(widthPx);
    canvas.height = Math.round(1414 * k);
    const g = canvas.getContext('2d');
    if (!g) return;
    g.save();
    g.scale(k, k);
    const t = THEMES[tpl];
    const rtl = c.lang === 'ar';
    const center = t.align === 'center';
    const dark = tpl === 'emerald';
    g.direction = rtl ? 'rtl' : 'ltr';
    g.textBaseline = 'alphabetic';
    drawFrame(g, tpl, t);

    const img = await loadLogo();
    if (img) {
        const lw = t.logoW;
        const lh = (lw * img.height) / img.width;
        const lx = center ? 500 - lw / 2 : (rtl ? 872 - lw : 128);
        g.drawImage(img, lx, 132, lw, lh);
    }

    const tx = CERT_TEXT[c.lang];
    const x0 = center ? 500 : (rtl ? 872 : 128);
    g.textAlign = center ? 'center' : (rtl ? 'right' : 'left');

    // المستوى فوق
    g.fillStyle = t.gold;
    g.letterSpacing = '3px';
    const ov = tx.overline(c.level || '');
    const ovS = fit(g, ov, 620, 18, 700, SANS);
    g.font = font(700, ovS, SANS);
    g.fillText(ov, x0, 384);
    g.letterSpacing = '0px';

    // العنوان
    g.fillStyle = t.ink;
    const titleS = fit(g, tx.title, 780, center ? 46 : 42, 700, t.font);
    g.font = font(700, titleS, t.font);
    g.fillText(tx.title, x0, 462);

    // خط تحت العنوان
    g.strokeStyle = t.gold;
    g.lineWidth = 1.8;
    g.beginPath();
    if (center) { g.moveTo(410, 488); g.lineTo(590, 488); }
    else if (rtl) { g.moveTo(x0, 488); g.lineTo(x0 - 130, 488); }
    else { g.moveTo(x0, 488); g.lineTo(x0 + 130, 488); }
    g.stroke();

    // سطر التمهيد
    g.fillStyle = t.sub;
    g.font = font(400, 20, t.font);
    g.fillText(tx.lead, x0, 548);

    // اسم الطالب
    g.fillStyle = t.ink;
    const nameMax = center ? 780 : 700;
    const nameS = fit(g, c.name, nameMax, center ? 62 : 56, 700, t.font);
    g.font = font(700, nameS, t.font);
    g.fillText(c.name, x0, 654);

    // خط تحت الاسم
    const nw = Math.min(520, Math.max(260, g.measureText(c.name).width + 60));
    g.strokeStyle = dark ? 'rgba(246,239,220,.45)' : 'rgba(0,0,0,.18)';
    g.lineWidth = 1.2;
    g.beginPath();
    if (center) { g.moveTo(500 - nw / 2, 686); g.lineTo(500 + nw / 2, 686); }
    else if (rtl) { g.moveTo(x0, 686); g.lineTo(x0 - nw, 686); }
    else { g.moveTo(x0, 686); g.lineTo(x0 + nw, 686); }
    g.stroke();

    // نص الشهادة
    g.fillStyle = t.sub;
    g.font = font(400, 21, t.font);
    const lines = wrap(g, tx.body(c.course), center ? 730 : 640);
    let y = 756;
    lines.slice(0, 3).forEach((ln) => { g.fillText(ln, x0, y); y += 33; });

    // ملاحظة (تقدير مثلًا)
    if (c.note && c.note.trim()) {
        g.fillStyle = t.ink;
        const noteS = fit(g, c.note.trim(), 620, 21, 600, t.font);
        g.font = font(600, noteS, t.font);
        g.fillText(c.note.trim(), x0, y + 22);
    }

    // فاصل زخرفي بين نص الشهادة والتوقيع
    const dy = y + 104;
    g.strokeStyle = t.gold;
    g.lineWidth = 1.2;
    g.beginPath();
    if (center) { g.moveTo(330, dy); g.lineTo(463, dy); g.moveTo(537, dy); g.lineTo(670, dy); }
    else if (rtl) { g.moveTo(x0, dy); g.lineTo(x0 - 130, dy); g.moveTo(x0 - 204, dy); g.lineTo(x0 - 334, dy); }
    else { g.moveTo(x0, dy); g.lineTo(x0 + 130, dy); g.moveTo(x0 + 204, dy); g.lineTo(x0 + 334, dy); }
    g.stroke();
    g.beginPath();
    const dx = center ? 500 : (rtl ? x0 - 167 : x0 + 167);
    g.moveTo(dx, dy - 7); g.lineTo(dx + 7, dy); g.lineTo(dx, dy + 7); g.lineTo(dx - 7, dy);
    g.closePath();
    g.fillStyle = t.gold;
    g.fill();

    if (t.seal) seal(g, 500, 1180, 60, t.gold, dark);

    // التاريخ ورقم الشهادة (عمود على جنب)
    const dateX = rtl ? 848 : 152;
    const dAlign: CanvasTextAlign = rtl ? 'right' : 'left';
    g.textAlign = dAlign;
    g.fillStyle = t.gold;
    g.font = font(700, 15, SANS);
    g.fillText(tx.date, dateX, 1148);
    g.fillText(tx.serial, dateX, 1224);
    g.fillStyle = t.ink;
    g.font = font(500, 19, SANS);
    g.fillText(c.date, dateX, 1180);
    g.fillText(c.serial, dateX, 1256);

    // التوقيع
    const sigCx = rtl ? 270 : 730;
    g.strokeStyle = dark ? 'rgba(246,239,220,.55)' : 'rgba(0,0,0,.35)';
    g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(sigCx - 132, 1150); g.lineTo(sigCx + 132, 1150); g.stroke();
    g.textAlign = 'center';
    g.fillStyle = t.ink;
    const tnS = fit(g, c.teacher, 270, 21, 700, t.font);
    g.font = font(700, tnS, t.font);
    g.fillText(c.teacher, sigCx, 1188);
    g.fillStyle = t.sub;
    g.font = font(400, 15, t.font);
    g.fillText(c.subject, sigCx, 1216);
    g.restore();
}

/** صورة جاهزة للـPDF: بنشفّرها على طول عشان الشهادات الكتير ما تاخدش ذاكرة. */
export type PdfImage = { jpeg: Uint8Array; w: number; h: number };
export function encodeCanvas(c: HTMLCanvasElement, q = 0.95): PdfImage {
    const url = c.toDataURL('image/jpeg', q);
    const bin = atob(url.slice(url.indexOf(',') + 1));
    const jpeg = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) jpeg[i] = bin.charCodeAt(i);
    return { jpeg, w: c.width, h: c.height };
}

/** PDF من كذا شهادة: صفحة A4 لكل واحدة (شهادات مجموعة كاملة في ملف واحد). */
export function certsPdf(imgs: PdfImage[]): { base64: string; bytes: Uint8Array } {
    const pw = 595.28;
    const ph = 841.89;
    const enc = (s: string): Uint8Array => {
        const u = new Uint8Array(s.length);
        for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255;
        return u;
    };
    const n = imgs.length;
    const content = `q\n${pw} 0 0 ${ph} 0 0 cm\n/Im0 Do\nQ\n`;
    const parts: Uint8Array[] = [];
    let offset = 0;
    const offs: number[] = [];
    const push = (u: Uint8Array) => { parts.push(u); offset += u.length; };
    const obj = (idx: number, dict: string, stream?: Uint8Array) => {
        offs[idx] = offset;
        push(enc(`${idx} 0 obj\n${dict}\n`));
        if (stream) { push(enc('stream\n')); push(stream); push(enc('\nendstream\n')); }
        push(enc('endobj\n'));
    };
    const pageIds = imgs.map((_, i) => 3 + i * 3);
    const count = 2 + n * 3;
    push(enc('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n'));
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, `<< /Type /Pages /Kids [${pageIds.map((p) => `${p} 0 R`).join(' ')}] /Count ${n} >>`);
    imgs.forEach((im, i) => {
        const p = 3 + i * 3;
        obj(p, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${p + 1} 0 R >> >> /Contents ${p + 2} 0 R >>`);
        obj(p + 1, `<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.jpeg.length} >>`, im.jpeg);
        obj(p + 2, `<< /Length ${content.length} >>`, enc(content));
    });
    const xref = offset;
    let table = `xref\n0 ${count + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= count; i++) table += `${String(offs[i]).padStart(10, '0')} 00000 n \n`;
    table += `trailer\n<< /Size ${count + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    push(enc(table));
    const bytes = new Uint8Array(offset);
    let at = 0;
    parts.forEach((p) => { bytes.set(p, at); at += p.length; });
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { base64: btoa(s), bytes };
}

/** PDF من صورة الشهادة: صفحة A4 واحدة فيها الصورة كاملة. */
export function certPdf(canvas: HTMLCanvasElement): { base64: string; bytes: Uint8Array } {
    const url = canvas.toDataURL('image/jpeg', 0.95);
    const bin = atob(url.slice(url.indexOf(',') + 1));
    const jpeg = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) jpeg[i] = bin.charCodeAt(i);
    const W = canvas.width;
    const H = canvas.height;
    const pw = 595.28;
    const ph = 841.89;
    const content = `q\n${pw} 0 0 ${ph} 0 0 cm\n/Im0 Do\nQ\n`;
    const enc = (s: string): Uint8Array => {
        const u = new Uint8Array(s.length);
        for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255;
        return u;
    };
    const parts: Uint8Array[] = [];
    let offset = 0;
    const offs: number[] = [];
    const push = (u: Uint8Array) => { parts.push(u); offset += u.length; };
    const obj = (n: number, dict: string, stream?: Uint8Array) => {
        offs[n] = offset;
        push(enc(`${n} 0 obj\n${dict}\n`));
        if (stream) { push(enc('stream\n')); push(stream); push(enc('\nendstream\n')); }
        push(enc('endobj\n'));
    };
    push(enc('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n'));
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
    obj(4, `<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg);
    obj(5, `<< /Length ${content.length} >>`, enc(content));
    const xref = offset;
    let table = `xref\n0 6\n0000000000 65535 f \n`;
    for (let n = 1; n <= 5; n++) table += `${String(offs[n]).padStart(10, '0')} 00000 n \n`;
    table += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    push(enc(table));
    const bytes = new Uint8Array(offset);
    let at = 0;
    parts.forEach((p) => { bytes.set(p, at); at += p.length; });
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { base64: btoa(s), bytes };
}
