// فحص قاموس الترجمة: أي نص عربي بيمر على T()/Tf() ولازم يكون له مدخل في القاموس (de/en).
// بيتشغل قبل كل بناء (vite.config.ts) وبيقف البناء لو فيه نص ناقص، عشان ما ترجعش تخلط عربي في واجهة إنجليزي.
import fs from 'node:fs';
import path from 'node:path';

const AR = /[\u0600-\u06FF]/;

export function findMissing(root = process.cwd()) {
    const src = path.join(root, 'src');
    const keys = new Set();
    for (const f of ['i18n.dict.ts', 'i18n.extra.ts']) {
        const p = path.join(src, f);
        if (!fs.existsSync(p)) continue;
        const s = fs.readFileSync(p, 'utf8');
        for (const m of s.matchAll(/^\s*'((?:[^'\\]|\\.)+)'\s*:\s*\{/gm)) keys.add(m[1]);
    }
    const missing = [];
    const walk = (dir) => {
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
            const p = path.join(dir, e.name);
            if (e.isDirectory()) { walk(p); continue; }
            if (!/\.(ts|tsx)$/.test(e.name)) continue;
            const s = fs.readFileSync(p, 'utf8');
            for (const m of s.matchAll(/\bT[f]?\(\s*'((?:[^'\\]|\\.)*)'/g)) {
                const k = m[1];
                if (AR.test(k) && !keys.has(k)) missing.push({ file: path.relative(root, p), key: k });
            }
        }
    };
    walk(src);
    const uniq = new Map();
    for (const m of missing) uniq.set(m.file + '\u0000' + m.key, m);
    return [...uniq.values()];
}

export function i18nCheckPlugin() {
    return {
        name: 'er4-i18n-check',
        buildStart() {
            const missing = findMissing();
            if (missing.length) {
                const list = missing.map((m) => `  ${m.file}: ${m.key}`).join('\n');
                this.error(`i18n: ${missing.length} Arabic string(s) have no de/en entry:\n${list}`);
            }
        },
    };
}
