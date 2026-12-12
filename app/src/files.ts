// تخزين ملفات المجموعات على الجهاز (IndexedDB) — مفيش رفع لأي سيرفر.
export type StoredFile = { id: string; groupId: string; name: string; mime: string; size: number; at: number };

const DB = 'er4-groupfiles';
const STORE = 'files';
const META = 'er4.group.files';

const open = (): Promise<IDBDatabase> =>
    new Promise((res, rej) => {
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(STORE);
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
    });

export const listFiles = (groupId?: string): StoredFile[] => {
    try {
        const all = JSON.parse(localStorage.getItem(META) ?? '[]') as StoredFile[];
        const arr = Array.isArray(all) ? all : [];
        return groupId ? arr.filter((f) => f.groupId === groupId) : arr;
    } catch {
        return [];
    }
};

const setMeta = (arr: StoredFile[]) => { try { localStorage.setItem(META, JSON.stringify(arr)); } catch { /* ignore */ } };

export const putFile = async (groupId: string, f: File): Promise<StoredFile | null> => {
    try {
        const db = await open();
        const id = `f${Date.now().toString(36)}`;
        await new Promise<void>((res, rej) => {
            const tx = db.transaction(STORE, 'readwrite');
            tx.objectStore(STORE).put(f, id);
            tx.oncomplete = () => res();
            tx.onerror = () => rej(tx.error);
        });
        db.close();
        const rec: StoredFile = { id, groupId, name: f.name.slice(0, 80), mime: f.type || 'application/octet-stream', size: f.size, at: Date.now() };
        setMeta([...listFiles(), rec]);
        return rec;
    } catch {
        return null;
    }
};

export const getFile = async (id: string): Promise<Blob | null> => {
    try {
        const db = await open();
        const out = await new Promise<Blob | null>((res, rej) => {
            const tx = db.transaction(STORE, 'readonly');
            const rq = tx.objectStore(STORE).get(id);
            rq.onsuccess = () => res((rq.result as Blob) ?? null);
            rq.onerror = () => rej(rq.error);
        });
        db.close();
        return out;
    } catch {
        return null;
    }
};

export const deleteFile = async (id: string): Promise<void> => {
    try {
        const db = await open();
        await new Promise<void>((res, rej) => {
            const tx = db.transaction(STORE, 'readwrite');
            tx.objectStore(STORE).delete(id);
            tx.oncomplete = () => res();
            tx.onerror = () => rej(tx.error);
        });
        db.close();
        setMeta(listFiles().filter((f) => f.id !== id));
    } catch {
        /* ignore */
    }
};

export const blobToBase64 = (b: Blob): Promise<string> =>
    new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result ?? ''));
        r.onerror = () => rej(r.error);
        r.readAsDataURL(b);
    });
