package dev.emadrashad.er4;

import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;

import java.util.Locale;

/**
 * تثبيت صوت عربي واحد على محرك الكلام، والتحقق إن المحرك فعلاً استخدمه.
 * كل مسارات القراءة في البرنامج (كارت الأذكار، زرار التشغيل، شريط الإشعار، وزرار التجربة)
 * بتمرق من هنا، ولو مفيش صوت عربي بنرفض بدل ما نقرا عربي بصوت لغة تانية.
 */
final class ArVoice {
    private static String last = "";

    private ArVoice() { }

    static boolean pin(TextToSpeech tts) {
        if (tts == null) { last = "no-tts"; return false; }
        try {
            int r = tts.setLanguage(Locale.forLanguageTag("ar-SA"));
            if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) {
                r = tts.setLanguage(Locale.forLanguageTag("ar-EG"));
            }
            if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) {
                r = tts.setLanguage(new Locale("ar"));
            }
            if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) { last = "no-ar-lang"; return false; }

            Voice best = null;
            try {
                for (Voice v : tts.getVoices()) {
                    if (v == null || v.getLocale() == null) continue;
                    if (!"ar".equals(v.getLocale().getLanguage())) continue;
                    if (best == null) { best = v; continue; }
                    boolean vOff = !v.isNetworkConnectionRequired();
                    boolean bOff = !best.isNetworkConnectionRequired();
                    if (vOff && !bOff) { best = v; continue; }
                    if (vOff == bOff) {
                        String c = v.getLocale().getCountry();
                        if ("SA".equals(c) || "EG".equals(c)) best = v;
                    }
                }
            } catch (Exception e) { /* ignore */ }

            if (best != null) {
                try { tts.setVoice(best); } catch (Exception e) { /* ignore */ }
            }

            Voice now = null;
            try { now = tts.getVoice(); } catch (Exception e) { /* ignore */ }
            if (now == null || now.getLocale() == null) { last = "no-voice"; return false; }
            if (!"ar".equals(now.getLocale().getLanguage())) { last = "got-" + now.getLocale(); return false; }
            // بعض المحركات (زي محرك هواوي) بترجّع صوت تاني بعد setVoice، فبنعيد المحاولة ونتأكد بالاسم.
            if (best != null && best.getName() != null && now.getName() != null && !best.getName().equals(now.getName())) {
                try { tts.setVoice(best); } catch (Exception e) { /* ignore */ }
                try { now = tts.getVoice(); } catch (Exception e) { now = null; }
                if (now == null || now.getLocale() == null || !"ar".equals(now.getLocale().getLanguage())
                        || (now.getName() != null && best.getName() != null && !best.getName().equals(now.getName()))) {
                    last = "mismatch-" + (now == null || now.getName() == null ? "?" : now.getName());
                    return false;
                }
            }
            last = now.getLocale().toString() + (now.isNetworkConnectionRequired() ? "/net" : "/off");
            return true;
        } catch (Exception e) {
            last = "ex";
            return false;
        }
    }

    /** وصف قصير للصوت المستخدم دلوقتي — بيتعرض تحت زرار التجربة عشان نعرف المحرك بيعمل إيه على الموبايل. */
    static String describe(TextToSpeech tts) {
        try {
            Voice v = tts == null ? null : tts.getVoice();
            if (v == null) return last.isEmpty() ? "no-voice" : last;
            return v.getLocale().toString() + (v.isNetworkConnectionRequired() ? "/net" : "/off") + " " + v.getName();
        } catch (Exception e) { return last; }
    }
}
