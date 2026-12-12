package dev.emadrashad.er4;

import android.content.Intent;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Build;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * بيقرأ الذكر اللي على الشاشة بصوت حقيقي (ملفات mp3 جوه الـ APK) بنفس طريقة صوت الصلاة على النبي:
 * نفس المشغّل ونفس قناة صوت المنبه (ALARM/SPEECH) عشان الصوت يطلع زي البوب-أب بالظبط.
 * بيقبل أكتر من مقطع ويتشغلوا ورا بعض، وبيبعت حدث "ended" لما يخلص.
 */
@CapacitorPlugin(name = "AdhkarAudio")
public class AdhkarAudioPlugin extends Plugin {
    private static MediaPlayer mp;
    private static TextToSpeech tts;
    private static boolean ttsReady;
    private static boolean arabicOk;
    private boolean speaking;
    private static AdhkarAudioPlugin live;
    private final List<String> q = new ArrayList<>();
    private int qi = 0;

    @PluginMethod
    public void play(PluginCall call) {
        JSArray arr = call.getArray("clips");
        java.util.ArrayList<String> list = new java.util.ArrayList<>();
        if (arr != null) {
            try {
                for (int i = 0; i < arr.length(); i++) {
                    String s = arr.getString(i);
                    if (s != null && s.length() > 0) list.add(s);
                }
            } catch (Exception e) { list.clear(); }
        }
        if (list.isEmpty()) { call.resolve(); return; }
        String title = call.getString("title", "");
        // التشغيل بيمشي في خدمة أمامية (mediaPlayback) عشان الصوت يفضل شغال والشاشة مقفولة.
        if (startService(new Intent(getContext(), AdhkarSetService.class)
                .putExtra("clips", list.toArray(new String[0]))
                .putExtra("title", title == null ? "" : title))) {
            live = this;
            JSObject r = new JSObject();
            r.put("started", true);
            call.resolve(r);
            return;
        }
        // لو الخدمة رفضت تشتغل (نادر): بنشغّل جوه التطبيق زي الأول.
        stopNow();
        q.clear();
        q.addAll(list);
        qi = 0;
        live = this;
        if (!next()) { call.resolve(); return; }
        JSObject r = new JSObject();
        r.put("started", true);
        call.resolve(r);
    }

    /** تشغيل الخدمة الأمامية (بترمي لو أندرويد رافض، فبنرجع false). */
    private boolean startService(Intent i) {
        try {
            if (Build.VERSION.SDK_INT >= 26) getContext().startForegroundService(i); else getContext().startService(i);
            return true;
        } catch (Throwable t) { return false; }
    }

    private boolean next() {
        while (qi < q.size()) {
            String name = q.get(qi++);
            int res = getContext().getResources().getIdentifier(name, "raw", getContext().getPackageName());
            if (res == 0) continue;
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build();
            mp = MediaPlayer.create(getContext(), res, attrs, 0);
            if (mp == null) continue;
            mp.setOnCompletionListener(m -> { release(); next(); });
            mp.setOnErrorListener((m, w, x) -> { release(); next(); return true; });
            mp.start();
            return true;
        }
        finishAll();
        return false;
    }

    private void release() {
        if (mp != null) { try { mp.stop(); } catch (Exception e) { } mp.release(); mp = null; }
    }

    private void finishAll() {
        release();
        q.clear();
        qi = 0;
        if (live != null) live.notifyListeners("ended", new JSObject());
    }

    /**
     * قراية الذكر بصوت جوجل اللي في الموبايل: نفس زرار التشغيل، من غير أي تسجيل أو ترخيص.
     * بيبعت "ended" لما القراية تخلص عشان الأيقونة ترجع.
     */
    @PluginMethod
    public void speak(PluginCall call) {
        final String text = call.getString("text", "");
        if (text == null || text.trim().length() == 0) { call.resolve(); return; }
        final String title = call.getString("title", "");
        live = this;
        // القراية نفسها بتتم في الخدمة الأمامية كمان، عشان تكمل والشاشة مقفولة.
        if (tts != null && ttsReady) {
            arabicOk = pickArabicVoice();
            if (!arabicOk) { reply(call, false); return; }
            reply(call, startService(new Intent(getContext(), AdhkarSetService.class)
                .putExtra("text", text)
                .putExtra("title", title == null ? "" : title)));
            return;
        }
        // أول مرة: بنجهّز المحرك عشان نعرف فيه صوت عربي على الموبايل ولا لأ.
        tts = new TextToSpeech(getContext(), status -> {
            if (status != TextToSpeech.SUCCESS || tts == null) { ttsReady = false; arabicOk = false; reply(call, false); return; }
            arabicOk = pickArabicVoice();
            ttsReady = true;
            if (!arabicOk) { reply(call, false); return; }
            reply(call, startService(new Intent(getContext(), AdhkarSetService.class)
                .putExtra("text", text)
                .putExtra("title", title == null ? "" : title)));
        });
    }

    /** صوت عربي صريح من ArVoice. لو الموبايل مفيهوش صوت عربي بنرفض بدل ما نقرا بصوت لغة تانية. */
    private static boolean pickArabicVoice() {
        return ArVoice.pin(tts);
    }

    @PluginMethod
    public void voice(PluginCall call) {
        JSObject o = new JSObject();
        o.put("ok", arabicOk);
        o.put("name", ArVoice.describe(tts));
        call.resolve(o);
    }

    private static void reply(PluginCall call, boolean started) {
        if (call == null) return;
        JSObject r = new JSObject();
        r.put("started", started);
        call.resolve(r);
    }

    /** هل فيه صوت عربي على الموبايل؟ الويب بيستخدمها عشان يخفي زرار القراية بدل ما يقرا بصوت غلط. */
    @PluginMethod
    public void hasArabic(PluginCall call) {
        if (tts != null && ttsReady) { JSObject r = new JSObject(); r.put("ar", arabicOk); call.resolve(r); return; }
        final PluginCall c = call;
        tts = new TextToSpeech(getContext(), status -> {
            if (status != TextToSpeech.SUCCESS || tts == null) { JSObject r = new JSObject(); r.put("ar", false); c.resolve(r); return; }
            arabicOk = pickArabicVoice();
            ttsReady = true;
            JSObject r = new JSObject();
            r.put("ar", arabicOk);
            c.resolve(r);
        });
    }

    private boolean say(String text) {
        // بنعيد تثبيت الصوت العربي قبل كل قراية: المحرك بيرجّع الافتراضي بتاعه (اللي ممكن يكون هندي).
        arabicOk = pickArabicVoice();
        if (!arabicOk) { finishSpeak(); return false; }
        try { tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "adh" + System.currentTimeMillis()); return true; }
        catch (Exception e) { finishSpeak(); return false; }
    }

    private void finishSpeak() {
        if (!speaking) return;
        speaking = false;
        if (live != null) live.notifyListeners("ended", new JSObject());
    }

    /** تشغيل الطقم كله في الخلفية (خدمة أمامية + MediaSession) عشان الصوت يكمل والتليفون مقفول. */
    @PluginMethod
    public void setPlay(PluginCall call) {
        String url = call.getString("url", "");
        String set = call.getString("set", "");
        String cache = call.getString("cache", "");
        if (url == null || url.trim().length() == 0) { call.reject("no url"); return; }
        try {
            Intent i = new Intent(getContext(), AdhkarSetService.class);
            i.putExtra("url", url);
            i.putExtra("set", set);
            // اسم الملف على الجهاز: الطقم بيتنزّل مرة واحدة ويشتغل بعد كده من غير نت.
            if (cache != null && cache.length() > 0) i.putExtra("cache", cache);
            if (Build.VERSION.SDK_INT >= 26) getContext().startForegroundService(i); else getContext().startService(i);
        } catch (Exception e) { call.reject("start failed"); return; }
        JSObject r = new JSObject();
        r.put("started", true);
        call.resolve(r);
    }

    @PluginMethod
    public void setStop(PluginCall call) {
        try {
            Intent i = new Intent(getContext(), AdhkarSetService.class);
            i.setAction(AdhkarSetService.A_STOP);
            getContext().startService(i);
        } catch (Exception e) { /* ignore */ }
        call.resolve();
    }

    @PluginMethod
    public void setStatus(PluginCall call) {
        JSObject r = new JSObject();
        r.put("playing", AdhkarSetService.playing());
        r.put("pos", AdhkarSetService.position());
        r.put("set", AdhkarSetService.set());
        call.resolve(r);
    }

    /** مقطع من السيرفر (أذكار مش متحطوطة جوه التطبيق): بينزّل مرة ويتحفظ، وبيتشغّل في الخدمة. */
    @PluginMethod
    public void playRemote(PluginCall call) {
        String url = call.getString("url", "");
        String cache = call.getString("cache", "");
        String title = call.getString("title", "");
        if (url == null || !url.startsWith("https://")) { call.reject("bad url"); return; }
        boolean ok = startService(new Intent(getContext(), AdhkarSetService.class)
            .putExtra("url", url)
            .putExtra("cache", cache == null ? "" : cache)
            .putExtra("title", title == null ? "" : title));
        JSObject r = new JSObject();
        r.put("started", ok);
        call.resolve(r);
    }

    @PluginMethod
    public void stop(PluginCall call) { stopNow(); call.resolve(); }

    private void stopNow() {
        boolean was = mp != null || !q.isEmpty() || speaking || AdhkarSetService.playing();
        speaking = false;
        try { if (tts != null) tts.stop(); } catch (Exception e) { /* ignore */ }
        release();
        q.clear();
        qi = 0;
        try {
            getContext().startService(new Intent(getContext(), AdhkarSetService.class).setAction(AdhkarSetService.A_STOP));
        } catch (Exception e) { /* ignore */ }
        if (was && live != null) live.notifyListeners("ended", new JSObject());
    }

    /** الخدمة بتنادي دي لما الصوت يخلص أو يتوقف، عشان الأيقونة ترجع في الويب. */
    static void notifyEnded() {
        if (live != null) {
            try { live.notifyListeners("ended", new JSObject()); } catch (Throwable t) { /* ignore */ }
        }
    }

}
