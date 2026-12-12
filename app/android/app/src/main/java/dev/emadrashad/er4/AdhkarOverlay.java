package dev.emadrashad.er4;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.Locale;

/**
 * كارت أذكار الصباح/المساء العايم: بيتقفلش لوحده خالص، بيلف على الأذكار لوحده،
 * وأول لفة بس هي اللي بصوت. أي دوسة على الكارت بتفتح شاشة الأذكار على الذكر اللي ظاهر.
 */
public final class AdhkarOverlay {
    static final String PREFS = "er4_adh_overlay";
    static final int PAUSE_AFTER_CLIP_MS = 2000;   // بعد ما التسجيل يخلص
    static final int SILENT_ITEM_MS = 8000;        // ذكر مالوش تسجيل: وقت قراية

    private static final Handler ui = new Handler(Looper.getMainLooper());
    private static View card;
    private static MediaPlayer mp;
    private static TextToSpeech tts;
    private static boolean arabicVoiceOk = false;
    private static boolean ttsReady;
    private static Runnable ttsEnd;
    private static boolean voicedPass = true;
    private static boolean paused = false;   // الصوت شغال: الكارت بيثبت على الذكر اللي بيتقرا
    private static int bottomPx = 0;         // آخر كارت أذكار ظاهر: كارت الدعاء بينزل تحته
    private static int idx = 0;
    private static String set = "m";
    private static String[] texts = new String[0];
    private static int[] reps = new int[0];
    private static String[] clips = new String[0];
    private static int[] left = new int[0];
    private static TextView posView, txtView, cntView;
    private static ImageView playView;
    private static Context appCtx;

    private AdhkarOverlay() {}

    static boolean canShow(Context c) {
        if (Build.VERSION.SDK_INT < 23) return true;
        try { return Settings.canDrawOverlays(c); } catch (Exception e) { return false; }
    }

    /** الذكر الحالي: بيتقري من الستوريج اللي الويب بيكتبه (adh_m / adh_e). */
    static void load(Context c, String which) {
        set = "e".equals(which) ? "e" : "m";
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String raw = p.getString("e".equals(set) ? "adh_e" : "adh_m", "");
        if (raw == null || raw.length() == 0) { texts = new String[0]; return; }
        String[] items = raw.split("\u0001");
        texts = new String[items.length];
        reps = new int[items.length];
        clips = new String[items.length];
        left = new int[items.length];
        for (int i = 0; i < items.length; i++) {
            String[] f = items[i].split("\u0002", -1);
            texts[i] = f.length > 0 ? f[0] : "";
            try { reps[i] = f.length > 1 ? Integer.parseInt(f[1]) : 1; } catch (Exception e) { reps[i] = 1; }
            if (reps[i] < 1) reps[i] = 1;
            clips[i] = f.length > 2 ? f[2] : "";
            left[i] = reps[i];
        }
    }

    static void show(final Context c, final String which, final int startIndex) {
        load(c, which);
        if (texts.length == 0) return;
        idx = Math.max(0, Math.min(startIndex, texts.length - 1));
        voicedPass = true;
        appCtx = c.getApplicationContext();
        if (!canShow(c)) { AdhkarAlarm.notifyFallback(c, which); return; }
        ui.post(new Runnable() { @Override public void run() { try { build(c); start(); } catch (Exception e) { /* ignore */ } } });
    }

    private static void build(Context c) {
        remove();
        final WindowManager wm = (WindowManager) c.getSystemService(Context.WINDOW_SERVICE);
        if (wm == null) return;
        final float d = c.getResources().getDisplayMetrics().density;

        // شريط صغير فوق على اليمين، زي شريط التنبيه: نص قصير + عدّاد + تشغيل + قفل.
        LinearLayout box = new LinearLayout(c);
        box.setOrientation(LinearLayout.HORIZONTAL);
        box.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        box.setGravity(Gravity.CENTER_VERTICAL);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0xFFFFFFFF);
        bg.setCornerRadius(24 * d);
        bg.setStroke(Math.max(2, (int) (1.6 * d)), 0xFF0F243A);
        box.setBackground(bg);
        box.setPadding((int) (12 * d), (int) (7 * d), (int) (10 * d), (int) (7 * d));
        box.setElevation(10 * d);

        TextView close = new TextView(c);
        close.setText("\u2715");
        close.setTextColor(0xFF45607A);
        close.setTextSize(14);
        close.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams xlp = new LinearLayout.LayoutParams((int) (30 * d), (int) (30 * d));
        close.setLayoutParams(xlp);

        txtView = new TextView(c);
        txtView.setTextColor(0xFF14283C);
        txtView.setTextSize(15);
        // الذكر كله ظاهر: بيلتف على كذا سطر والشريط بيطول على قد النص، من غير قطع ولا نقط.
        txtView.setSingleLine(false);
        txtView.setEllipsize(null);
        txtView.setGravity(Gravity.CENTER);
        txtView.setTextSize(14.5f);
        txtView.setLineSpacing(0, 1.18f);
        int sw = c.getResources().getDisplayMetrics().widthPixels;
        txtView.setMaxWidth(Math.max((int) (120 * d), (int) (sw * 0.66f) - (int) (100 * d)));
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        tlp.setMargins((int) (6 * d), 0, (int) (6 * d), 0);
        txtView.setLayoutParams(tlp);

        cntView = new TextView(c);
        cntView.setTextSize(13);
        cntView.setTextColor(0xFF46300A);
        cntView.setGravity(Gravity.CENTER);
        GradientDrawable solid = new GradientDrawable();
        solid.setShape(GradientDrawable.OVAL);
        solid.setColor(0xFFF4C97A);
        cntView.setBackground(solid);
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams((int) (30 * d), (int) (30 * d));
        clp.setMargins((int) (4 * d), 0, (int) (4 * d), 0);
        cntView.setLayoutParams(clp);

        playView = new ImageView(c);
        playView.setImageResource(R.drawable.ic_chip_play);
        playView.setColorFilter(0xFF0F243A);
        playView.setScaleType(ImageView.ScaleType.FIT_CENTER);
        playView.setContentDescription("اسمع الذكر");
        playView.setPadding((int) (8 * d), (int) (4 * d), (int) (8 * d), (int) (4 * d));
        GradientDrawable ring = new GradientDrawable();
        ring.setColor(0xFFEFF4F9);
        ring.setCornerRadius(14 * d);
        playView.setBackground(ring);
        LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams((int) (36 * d), (int) (30 * d));
        playView.setLayoutParams(plp);

        posView = new TextView(c); // مش بنعرضه في الشريط، بس render بيكتب فيه

        box.addView(close);
        box.addView(txtView);
        box.addView(cntView);
        box.addView(playView);

        int type = Build.VERSION.SDK_INT >= 26
            ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            : WindowManager.LayoutParams.TYPE_PHONE;
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
            PixelFormat.TRANSLUCENT);
        int sbH = 0;
        try {
            int id = c.getResources().getIdentifier("status_bar_height", "dimen", "android");
            if (id > 0) sbH = c.getResources().getDimensionPixelSize(id);
        } catch (Exception e) { /* ignore */ }
        lp.gravity = Gravity.TOP | Gravity.END;
        lp.x = (int) (10 * d);
        lp.y = sbH + (int) (8 * d);

        box.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { openScreen(); }
        });
        close.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { stopAudio(); remove(); }
        });
        cntView.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { tapCount(); }
        });
        playView.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { manualPlay(); }
        });

        box.setAlpha(0f);
        box.setTranslationX(-60 * d);
        wm.addView(box, lp);
        card = box;
        final int baseY = lp.y;
        box.post(new Runnable() { @Override public void run() { if (card == box) bottomPx = baseY + box.getHeight(); } });
        box.animate().alpha(1f).translationX(0f).setDuration(200).start();
        // الشريط بيقفل لوحده بعد ١٢ ثانية لو محدش لمسه (وبيفضل لو الصوت شغال).
        ui.postDelayed(new Runnable() { @Override public void run() { if (!playingNow()) remove(); } }, 12000);
    }

    /** مكان آخر كارت أذكار ظاهر تحت الشاشة (0 لو مفيش كارت). */
    static int bottomPx() { return card == null ? 0 : bottomPx; }

    private static void render() {
        if (txtView == null) return;
        posView.setText(ar(idx + 1) + " / " + ar(texts.length));
        txtView.setText(texts[idx]);
        cntView.setText(left[idx] > 0 ? ar(left[idx]) : "\u2713");
        playView.setImageResource(R.drawable.ic_chip_play);
        playView.setContentDescription("اسمع الذكر");
    }

    private static void start() {
        // مفيش صوت لوحده: الشريط بيظهر ساكت وبيتنقّل بين الأذكار من غير ما يقرا حاجة.
        // الصوت بيبدأ بس لما إيماد يدوس على زرار التشغيل (manualPlay).
        voicedPass = false;
        render();
        ui.postDelayed(advance, 300);
    }

    private static final Runnable advance = new Runnable() {
        @Override public void run() {
            if (card == null) return;
            if (paused) return; // الذكر اللي بيتقرا بيفضل ظاهر لحد ما التسجيل يخلص
            boolean hasClip = false; // الصوت مقفول في التنقّل التلقائي: بس بزرار التشغيل
            if (voicedPass && hasClip) {
                if (playClip(clips[idx], new Runnable() {
                    @Override public void run() { ui.postDelayed(next, PAUSE_AFTER_CLIP_MS); }
                })) return;
            }
            if (voicedPass) {
                String t = texts.length > idx ? texts[idx] : "";
                if (t != null && t.trim().length() > 0 && speakRetry(t, 0)) return;
            }
            ui.postDelayed(next, SILENT_ITEM_MS);
        }
    };

    private static final Runnable next = new Runnable() {
        @Override public void run() {
            if (card == null) return;
            if (paused) return;
            idx++;
            if (idx >= texts.length) { idx = 0; voicedPass = false; }
            render();
            ui.postDelayed(advance, 300);
        }
    };

    /** زرار التشغيل: بيقرا اللي على الشاشة مرة واحدة، ولو إحنا في لفة ساكتة بيفضل ساكت بعدها. */
    private static final Runnable backToPlay = new Runnable() {
        @Override public void run() {
            if (playView != null) {
                playView.setImageResource(R.drawable.ic_chip_play);
                playView.setContentDescription("اسمع الذكر");
            }
            resume();
        }
    };

    /** التسجيل خلص أو اتوقف: نرجّع اللف على الأذكار من جديد. */
    private static void resume() {
        if (!paused) return;
        paused = false;
        if (card == null) return;
        ui.removeCallbacks(advance); ui.removeCallbacks(next);
        ui.postDelayed(advance, PAUSE_AFTER_CLIP_MS);
    }

    /** بنثبّت الكارت على الذكر اللي بيتقرا طول ما الصوت شغال. */
    private static void hold() {
        paused = true;
        ui.removeCallbacks(advance); ui.removeCallbacks(next);
    }

    /** زرار التشغيل: تسجيل لو موجود، وإلا صوت جوجل اللي في الموبايل بيقرا نص الذكر. */
    private static void manualPlay() {
        if (card == null) return;
        if (isSpeaking()) { stopAudio(); backToPlay.run(); return; }
        String clip = clips.length > idx ? clips[idx] : "";
        String text = texts.length > idx ? texts[idx] : "";
        hold();
        playView.setImageResource(R.drawable.ic_chip_stop);
        playView.setContentDescription("وقف الذكر");
        if (clip != null && clip.length() > 0 && playClip(clip, backToPlay)) return;
        if (!speakRetry(text, 0)) backToPlay.run();
    }

    private static boolean isSpeaking() {
        try { if (mp != null && mp.isPlaying()) return true; } catch (Exception e) { /* ignore */ }
        try { return tts != null && ttsReady && tts.isSpeaking(); } catch (Exception e) { return false; }
    }

    /** صوت عربي صريح على المحرك — نفس المسار اللي بيستخدمه كارت الأذكار وزرار التجربة. */
    private static boolean applyArabicVoice() {
        return ArVoice.pin(tts);
    }

    /** وصف الصوت الحالي، للعرض تحت زرار التجربة. */
    static String voiceInfo() {
        return ArVoice.describe(tts);
    }

    private static void initTts() {
        if (tts != null) return;
        try {
            tts = new TextToSpeech(appCtx, new TextToSpeech.OnInitListener() {
                @Override public void onInit(int status) {
                    if (status != TextToSpeech.SUCCESS || tts == null) return;
                    try {
                        arabicVoiceOk = applyArabicVoice();
                        tts.setSpeechRate(0.88f);
                    } catch (Exception e) { arabicVoiceOk = false; }
                    ttsReady = true;
                }
            });
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { }
                @Override public void onDone(String id) { fireTtsEnd(); }
                @Override public void onError(String id) { fireTtsEnd(); }
            });
        } catch (Exception e) { tts = null; }
    }

    private static long noArabicToastAt = 0L;

    /** لو الموبايل مفيهوش صوت عربي: نقول له مرة كل شوية بدل ما الزرار يبان مكسور أو يقرا بصوت غلط. */
    private static void toastNoArabic() {
        long now = System.currentTimeMillis();
        if (now - noArabicToastAt < 30000L) return;
        noArabicToastAt = now;
        ui.post(new Runnable() {
            @Override public void run() {
                try { android.widget.Toast.makeText(appCtx, "مفيش صوت عربي على الموبايل", android.widget.Toast.LENGTH_SHORT).show(); } catch (Exception e) { /* ignore */ }
            }
        });
    }

    private static void fireTtsEnd() {
        final Runnable r = ttsEnd;
        ttsEnd = null;
        if (r != null) ui.post(r);
    }

    /** بيستنى تهيئة صوت جوجل لو لسه بيجهز، وبيرجع false لو مش متاح. */
    private static boolean speakRetry(final String text, final int tries) {
        if (card == null || text == null || text.trim().length() == 0) return false;
        initTts();
        if (tts != null && ttsReady) {
            // المحرك بيرجّع صوته الافتراضي بعد التهيئة أو بعد تغيير الإعدادات، فبنعيد التثبيت كل مرة.
            arabicVoiceOk = applyArabicVoice();
            if (!arabicVoiceOk) { toastNoArabic(); return false; }
            try {
                ttsEnd = backToPlay;
                String id = "adh" + System.currentTimeMillis();
                int ok = tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id);
                if (ok == TextToSpeech.SUCCESS) return true;
            } catch (Exception e) { /* ignore */ }
            ttsEnd = null;
            return false;
        }
        if (tries < 10) {
            ui.postDelayed(new Runnable() {
                @Override public void run() { speakRetry(text, tries + 1); }
            }, 250);
        }
        return true;
    }

    private static boolean playingNow() {
        try { return mp != null && mp.isPlaying(); } catch (Exception e) { return false; }
    }

    private static void tapCount() {
        if (card == null) return;
        if (left[idx] > 0) left[idx]--;
        cntView.setText(left[idx] > 0 ? ar(left[idx]) : "\u2713");
    }

    private static boolean playClip(String name, final Runnable onEnd) {
        try {
            stopAudio();
            int res = appCtx.getResources().getIdentifier(name, "raw", appCtx.getPackageName());
            if (res == 0) return false;
            mp = MediaPlayer.create(appCtx, res);
            if (mp == null) return false;
            if (Build.VERSION.SDK_INT >= 21) {
                mp.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build());
            }
            mp.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
                @Override public void onCompletion(MediaPlayer m) { stopAudio(); if (card != null && onEnd != null) onEnd.run(); }
            });
            mp.start();
            return true;
        } catch (Exception e) { stopAudio(); return false; }
    }

    static void stopAudio() {
        try { if (mp != null) { mp.stop(); mp.release(); } } catch (Exception e) { /* ignore */ }
        mp = null;
        try { if (tts != null) tts.stop(); } catch (Exception e) { /* ignore */ }
        ttsEnd = null;
    }

    private static void openScreen() {
        try {
            Intent i = new Intent(appCtx, MainActivity.class);
            i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            i.putExtra("adh_set", set);
            i.putExtra("adh_at", idx);
            appCtx.startActivity(i);
        } catch (Exception e) { /* ignore */ }
        AdhkarAlarm.markDismissed(appCtx, set);
        remove();
    }

    static void remove() {
        ui.removeCallbacks(advance);
        ui.removeCallbacks(next);
        stopAudio();
        final View v = card;
        card = null;
        txtView = null; posView = null; cntView = null; playView = null;
        if (v == null) return;
        try {
            WindowManager wm = (WindowManager) v.getContext().getSystemService(Context.WINDOW_SERVICE);
            if (wm != null) wm.removeViewImmediate(v);
        } catch (Exception e) { /* ignore */ }
    }

    static boolean showing() { return card != null; }

    private static String ar(int n) {
        String s = String.valueOf(n);
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            b.append(ch >= '0' && ch <= '9' ? (char) ('\u0660' + (ch - '0')) : ch);
        }
        return b.toString();
    }
}
