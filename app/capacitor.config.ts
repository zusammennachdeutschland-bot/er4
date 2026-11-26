import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
    appId: 'dev.emadrashad.er4',
    appName: 'er4',
    webDir: 'dist',
    android: { allowMixedContent: false },
    plugins: {
        // Self-hosted manual updates only: no Capgo cloud, no stats or channel calls.
        CapacitorUpdater: { autoUpdate: false, updateUrl: '', statsUrl: '', channelUrl: '', resetWhenUpdate: true, appReadyTimeout: 10000 },
    },
};

export default config;
