// سجل محاولات التحديث: سطر واحد لكل محاولة، آخر ٥ محاولات، بيتقري من الإعدادات.
// الهدف إن لما التحديث يفشل يبقى فيه دليل مكتوب (وصل لأي خطوة ووقف فين) بدل التخمين.
const KEY = 'er4.updlog.v1';
const CUR = 'er4.updlog.cur';

type Attempt = { t: string; steps: string[] };

const clock = (): string => {
    const d = new Date();
    return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
};
const readList = (): string[] => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.map(String) : []; } catch { return []; } };
const writeList = (l: string[]): void => { try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, 5))); } catch { /* ignore */ } };
const readCur = (): Attempt | null => { try { const v = JSON.parse(localStorage.getItem(CUR) || 'null'); return v && typeof v.t === 'string' && Array.isArray(v.steps) ? (v as Attempt) : null; } catch { return null; } };
const writeCur = (a: Attempt | null): void => { try { if (a) localStorage.setItem(CUR, JSON.stringify(a)); else localStorage.removeItem(CUR); } catch { /* ignore */ } };
const line = (a: Attempt): string => a.t + ' · ' + a.steps.join(' · ');

/** محاولة جديدة. لو فيه محاولة مفتوحة من نفس اللحظة (أقل من ٣ ثواني) بنكمل عليها. */
export function updStart(): void {
    const cur = readCur();
    if (cur) return;
    writeCur({ t: clock(), steps: [] });
}

/** خطوة وصلها: «فحص» + علامة ✓ أو ✗ مع سبب قصير. */
export function updStep(step: string, ok: boolean, note?: string): void {
    let cur = readCur();
    if (!cur) { cur = { t: clock(), steps: [] }; }
    const clean = String(note ?? '').replace(/\s+/g, ' ').slice(0, 90);
    cur.steps.push(step + (ok ? '✓' : '✗') + (clean && !ok ? '(' + clean + ')' : ''));
    writeCur(cur);
}

/** يقفل المحاولة ويحفظها في آخر ٥. */
export function updEnd(ok: boolean): void {
    const cur = readCur();
    if (!cur) return;
    if (!cur.steps.length) cur.steps.push(ok ? 'خلص✓' : 'خلص✗');
    const list = readList();
    list.unshift(line(cur));
    writeList(list);
    writeCur(null);
}

/** آخر المحاولات (الأحدث الأول) + المحاولة اللي لسه شغالة لو فيه. */
export function updLines(): string[] {
    const list = readList();
    const cur = readCur();
    return cur ? [line(cur) + ' …', ...list] : list;
}

export function updClear(): void {
    writeList([]);
    writeCur(null);
}
