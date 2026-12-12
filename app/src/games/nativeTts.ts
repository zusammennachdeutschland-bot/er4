import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

// Android text-to-speech through the APK (Google's engine). Only exists in an APK built with the plugin; everywhere else this returns false and the callers fall back.
export const hasNativeTts = (): boolean => { try { return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('TextToSpeech'); } catch { return false; } };
export function nativeSpeak(text: string, onEnd?: () => void, onFail?: (why: string) => void): boolean {
    if (!text || !hasNativeTts()) return false;
    void TextToSpeech.stop().catch(() => { /* nothing playing */ }).then(() => TextToSpeech.speak({ text, lang: 'de-DE', rate: 0.85, pitch: 1.0, volume: 1.0, category: 'ambient', queueStrategy: 0 }))
        .then(() => onEnd?.()).catch((e) => onFail?.(String(e && (e as Error).message || e).slice(0, 40)));
    return true;
}
export const nativeStop = () => { if (hasNativeTts()) void TextToSpeech.stop().catch(() => { /* ignore */ }); };
