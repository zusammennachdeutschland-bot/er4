import type { CapacitorConfig } from '@capacitor/cli';

const guest = process.env.VITE_VARIANT === 'guest';
// نسخة الضيف (Boda): app id مستقل عشان تتثبت جنب نسخة عماد من غير تداخل، واسم محايد.
const config: CapacitorConfig = {
    appId: guest ? 'dev.er4.guest' : 'dev.emadrashad.er4',
    appName: guest ? 'ER4' : 'er4',
    webDir: 'dist',
    android: { allowMixedContent: false },
    plugins: {
        // Self-hosted manual updates only: no Capgo cloud, no stats or channel calls.
        CapacitorUpdater: { autoUpdate: false, updateUrl: '', statsUrl: '', channelUrl: '', resetWhenUpdate: true, appReadyTimeout: 60000 },
    },
};

export default config;
