// جسر النسخ الاحتياطي والمشاركة: فولدر بيختاره المستخدم مرة واحدة (بيشتغل مع فولدر Drive من منتقي النظام)، ومشاركة ملف من التطبيق.
import { registerPlugin } from '@capacitor/core';
import { isNative } from './native';

export type BackupBridge = {
    pickFolder(): Promise<{ ok: boolean; name?: string }>;
    status(): Promise<{ ok: boolean; name?: string; last?: number }>;
    forget(): Promise<unknown>;
    save(o: { name: string; content: string }): Promise<{ ok: boolean; name?: string }>;
    share(o: { name: string; mime?: string; base64?: string; text?: string }): Promise<{ ok: boolean }>;
    apkVersion(): Promise<{ name?: string; code?: number }>;
};

export const Backup = registerPlugin<BackupBridge>('Backup');

/** إصدار الـAPK المثبت على الموبايل (اسم + رقم). فاضي على أي بناء قديم أو على المتصفح. */
export const apkVersion = async (): Promise<string> => {
    if (!isNative) return '';
    try {
        const r = await Backup.apkVersion();
        const n = (r?.name ?? '').trim();
        const c = Number(r?.code ?? 0);
        if (!n && !c) return '';
        return c ? `${n} (${c})` : n;
    } catch {
        return '';
    }
};

/** فولدر نسخة احتياطية على الجهاز ده بس (مفيش نت ومفيش حساب). */
export const backupReady = (): boolean => isNative;

export const backupStatus = async (): Promise<{ ok: boolean; name: string; last: number }> => {
    if (!isNative) return { ok: false, name: '', last: 0 };
    try {
        const r = await Backup.status();
        return { ok: !!r.ok, name: r.name ?? '', last: Number(r.last ?? 0) };
    } catch {
        return { ok: false, name: '', last: 0 };
    }
};

export const pickBackupFolder = async (): Promise<{ ok: boolean; name: string }> => {
    if (!isNative) return { ok: false, name: '' };
    try {
        const r = await Backup.pickFolder();
        return { ok: !!r.ok, name: r.name ?? '' };
    } catch {
        return { ok: false, name: '' };
    }
};

export const writeBackup = async (content: string, name = 'er4-backup.json'): Promise<boolean> => {
    if (!isNative) return false;
    try {
        const r = await Backup.save({ name, content });
        return !!r.ok;
    } catch {
        return false;
    }
};

/** يفتح مشاركة أندرويد (واتساب وغيره) بملف جاهز. */
export const shareFile = async (name: string, mime: string, base64: string, text?: string): Promise<boolean> => {
    if (!isNative) return false;
    try {
        const r = await Backup.share({ name, mime, base64, text });
        return !!r.ok;
    } catch {
        return false;
    }
};

/** data:image/png;base64,... أو data:...;base64,... → base64 خالص */
export const stripDataUrl = (s: string): string => {
    const i = s.indexOf(',');
    return i >= 0 ? s.slice(i + 1) : s;
};

/** نص → base64 (UTF-8) للمشاركة كملف. */
const b64utf8 = (s: string): string => {
    const bytes = new TextEncoder().encode(s);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
};

/** يحفظ نص كملف حقيقي على الجهاز عن طريق مشاركة أندرويد (Downloads / Drive / واتساب). */
export const shareText = async (name: string, text: string, mime = 'application/json'): Promise<boolean> => shareFile(name, mime, b64utf8(text));
