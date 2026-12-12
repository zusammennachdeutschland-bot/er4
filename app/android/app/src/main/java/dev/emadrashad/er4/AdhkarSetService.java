package dev.emadrashad.er4;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import java.util.ArrayList;
import java.util.List;

/**
 * مشغّل الأذكار في الخلفية: خدمة أمامية من نوع mediaPlayback، بمشغّل واحد و MediaSession وإشعار
 * فيه إيقاف/كمل، مع wake lock جزئي و Audio focus. الصوت بيفضل شغال والشاشة مقفولة أو التطبيق في
 * الخلفية، وبيقف لما المستخدم يوقفه أو لما الصوت يخلص.
 * بيشغّل تلات أنواع: طقم أذكار كامل من رابط/ملف جوه التطبيق، قايمة مقاطع من res/raw، أو نص بصوت
 * جوجل (TTS).
 */
public class AdhkarSetService extends Service {
    static final String CH = "adhkar_set";
    static final int NID = 8800960;
    static final String A_STOP = "dev.emadrashad.er4.ADHKAR_SET_STOP";
    static final String A_TOGGLE = "dev.emadrashad.er4.ADHKAR_SET_TOGGLE";

    static MediaPlayer mp;
    static String setName = "";
    static MediaSession session;
    static AdhkarSetService live;
    private static PowerManager.WakeLock wl;

    private AudioManager am;
    private AudioFocusRequest focusReq;
    private final List<String> clips = new ArrayList<>();
    private int ci = 0;
    private String mode = "url";
    private boolean paused = false;
    private boolean focusPaused = false;
    private boolean fg = false;
    private String title = "ذكر";
    private String cacheName = "";
    private TextToSpeech tts;
    private boolean ttsReady = false;

    @Override public IBinder onBind(Intent i) { return null; }
    @Override public void onCreate() { super.onCreate(); live = this; }

    static boolean playing() { try { return mp != null && mp.isPlaying(); } catch (Exception e) { return false; } }
    static int position() { try { return mp != null ? mp.getCurrentPosition() / 1000 : 0; } catch (Exception e) { return 0; } }
    static String set() { return setName; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String act = intent != null ? intent.getAction() : null;
        if (A_STOP.equals(act)) { stopAll(); return START_NOT_STICKY; }
        if (A_TOGGLE.equals(act)) { toggle(); return START_STICKY; }
        if (intent == null) { stopAll(); return START_NOT_STICKY; }

        String url = intent.getStringExtra("url");
        String name = intent.getStringExtra("set");
        String text = intent.getStringExtra("text");
        String t = intent.getStringExtra("title");
        String[] cl = intent.getStringArrayExtra("clips");
        String cache = intent.getStringExtra("cache");
        cacheName = cache != null ? cache : "";
        setName = name != null ? name : "";
        title = t != null && t.trim().length() > 0 ? t : ("أذكار الصباح".equals(setName) ? "أذكار الصباح" : "أذكار المساء".equals(setName) ? "أذكار المساء" : "ذكر");

        clips.clear();
        ci = 0;
        paused = false;
        focusPaused = false;

        if (cl != null && cl.length > 0) {
            mode = "clips";
            for (String c : cl) if (c != null && c.length() > 0) clips.add(c);
        } else if (text != null && text.trim().length() > 0) {
            mode = "tts";
        } else if (url != null && url.length() > 0) {
            mode = "url";
        } else {
            stopAll();
            return START_NOT_STICKY;
        }

        ensureSession();
        if (!requestFocus()) { /* بنكمّل برضه: بعض الأجهزة بترفض الطلب وبتشغّل عادي */ }
        startFg();
        holdWake();
        if ("clips".equals(mode)) playClip();
        else if ("tts".equals(mode)) speak(text);
        else playUrl(url);
        return START_STICKY;
    }

    // ---------- الإشعار + الخدمة الأمامية ----------
    void startFg() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CH) == null) {
            NotificationChannel ch = new NotificationChannel(CH, "تشغيل الأذكار", NotificationManager.IMPORTANCE_LOW);
            ch.setSound(null, null);
            ch.enableVibration(false);
            nm.createNotificationChannel(ch);
        }
        // مرة واحدة بس: إعادة startForeground مع كل مقطع كانت بتعمل الإشعار من الأول وبتلخبط حالة الميديا.
        if (fg) { refresh(); return; }
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NID, buildNotif(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NID, buildNotif());
            fg = true;
        } catch (Exception e) { stopSelf(); }
    }

    Notification buildNotif() {
        int pf = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent tap = PendingIntent.getActivity(this, 880032, new Intent(this, MainActivity.class), pf);
        PendingIntent toggle = PendingIntent.getService(this, 880033, new Intent(this, AdhkarSetService.class).setAction(A_TOGGLE), pf);
        PendingIntent stop = PendingIntent.getService(this, 880034, new Intent(this, AdhkarSetService.class).setAction(A_STOP), pf);
        int icon = getResources().getIdentifier("ic_stat_notify", "drawable", getPackageName());
        if (icon == 0) icon = android.R.drawable.ic_media_play;
        boolean on = playing();
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CH) : new Notification.Builder(this);
        b.setSmallIcon(icon)
            .setContentTitle(title)
            .setContentText(on ? "بيتقرا" : (paused ? "واقف" : "بيتقرا"))
            .setContentIntent(tap)
            .setOngoing(on)
            .setOnlyAlertOnce(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setShowWhen(false)
            .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_pause, on ? "إيقاف مؤقت" : "كمل", toggle).build())
            .addAction(new Notification.Action.Builder(android.R.drawable.ic_menu_close_clear_cancel, "إيقاف", stop).build());
        try {
            if (session != null) b.setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1));
        } catch (Exception e) { /* إشعار عادي */ }
        return b.build();
    }

    void refresh() {
        try { ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).notify(NID, buildNotif()); } catch (Exception e) { /* ignore */ }
        try { if (session != null) session.setPlaybackState(state()); } catch (Exception e) { /* ignore */ }
    }

    PlaybackState state() {
        int st = playing() ? PlaybackState.STATE_PLAYING : (paused ? PlaybackState.STATE_PAUSED : PlaybackState.STATE_NONE);
        return new PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_STOP | PlaybackState.ACTION_PLAY_PAUSE)
            .setState(st, position() * 1000L, 1f)
            .build();
    }

    void ensureSession() {
        if (session != null) { updateMeta(); return; }
        try {
            session = new MediaSession(this, "er4adhkar");
            session.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
            session.setCallback(new MediaSession.Callback() {
                @Override public void onPlay() { resume(); }
                @Override public void onPause() { pause(); }
                @Override public void onStop() { stopAll(); }
            });
            session.setActive(true);
            updateMeta();
            session.setPlaybackState(state());
        } catch (Exception e) { session = null; }
    }

    void updateMeta() {
        try {
            if (session == null) return;
            session.setMetadata(new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, "ER4")
                .build());
        } catch (Exception e) { /* ignore */ }
    }

    // ---------- wake lock ----------
    void holdWake() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (wl == null) {
                wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "er4:adhkar");
                wl.setReferenceCounted(false);
            }
            if (!wl.isHeld()) wl.acquire(60 * 60 * 1000L); // ساعة بحد أقصى، وبيتجدد مع كل مقطع
        } catch (Exception e) { /* ignore */ }
    }

    void dropWake() {
        try { if (wl != null && wl.isHeld()) wl.release(); } catch (Exception e) { /* ignore */ }
    }

    // ---------- Audio focus ----------
    AudioAttributes attrs() {
        return new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build();
    }

    boolean requestFocus() {
        try {
            if (am == null) am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (Build.VERSION.SDK_INT >= 26) {
                focusReq = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(attrs())
                    .setOnAudioFocusChangeListener(this::onFocus)
                    .build();
                return am.requestAudioFocus(focusReq) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
            }
            return am.requestAudioFocus(this::onFocus, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        } catch (Exception e) { return false; }
    }

    void dropFocus() {
        try {
            if (am == null) return;
            if (Build.VERSION.SDK_INT >= 26) { if (focusReq != null) am.abandonAudioFocusRequest(focusReq); }
            else am.abandonAudioFocus(this::onFocus);
            focusReq = null;
        } catch (Exception e) { /* ignore */ }
    }

    /** مكالمة: نوقف مؤقتًا ونكمّل لما الصوت يرجع. إشعار أو صوت قصير: منقفش الذكر خالص. */
    private void onFocus(int f) {
        if (f == AudioManager.AUDIOFOCUS_GAIN) {
            if (focusPaused) { focusPaused = false; resume(); }
        } else if (f == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
            focusPaused = true;
            pause();
        } else if (f == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) {
            // إشعار بيدقّ نغمة: بنكمّل قراية عادي (ده اللي كان بيوقّف الأذكار قبل كده).
        } else if (f == AudioManager.AUDIOFOCUS_LOSS) {
            // تطبيق تاني خد الصوت خالص ومش بيرجّعه: منسيبش الذكر واقف للأبد زي الأول.
            focusPaused = false;
        }
    }

    // ---------- التشغيل ----------
    void playUrl(String url) {
        release();
        final String u = url;
        if (cacheName.length() > 0) {
            java.io.File dir = new java.io.File(getFilesDir(), "adhkar");
            if (!dir.exists()) dir.mkdirs();
            final java.io.File f = new java.io.File(dir, cacheName + ".mp3");
            if (f.exists() && f.length() > 5000) { playFile(f); return; }
            // أول مرة: بننزّل المقطع على الجهاز (بيشتغل بعد كده من غير نت)، وبعدها بنشغّله.
            new Thread(new Runnable() { @Override public void run() {
                final boolean ok = download(u, f);
                new android.os.Handler(android.os.Looper.getMainLooper()).post(new Runnable() { @Override public void run() {
                    if (ok) playFile(f); else stream(u);
                } });
            } }).start();
            return;
        }
        if (u.startsWith("asset:")) {
            // الملف متحطوط جوه التطبيق: بيشتغل في لحظة ومن غير نت.
            release();
            try {
                mp = new MediaPlayer();
                mp.setAudioAttributes(attrs());
                android.content.res.AssetFileDescriptor fd = getAssets().openFd(u.substring(6));
                mp.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength());
                fd.close();
                mp.setOnPreparedListener(m -> { m.start(); paused = false; ensureSession(); refresh(); });
                mp.setOnCompletionListener(m -> stopAll());
                mp.setOnErrorListener((m, w, x) -> { stopAll(); return true; });
                mp.prepareAsync();
            } catch (Exception e) { stopAll(); }
            return;
        }
        stream(u);
    }

    /** ملف على الجهاز (المقطع اللي اتنزّل قبل كده). */
    void playFile(java.io.File f) {
        release();
        try {
            mp = new MediaPlayer();
            mp.setAudioAttributes(attrs());
            mp.setDataSource(f.getAbsolutePath());
            mp.setOnPreparedListener(m -> { m.start(); paused = false; ensureSession(); refresh(); });
            mp.setOnCompletionListener(m -> stopAll());
            mp.setOnErrorListener((m, w, x) -> { stopAll(); return true; });
            mp.prepareAsync();
        } catch (Exception e) { stopAll(); }
    }

    /** بث من النت لما التنزيل مافيش. */
    void stream(String url) {
        release();
        try {
            mp = new MediaPlayer();
            mp.setAudioAttributes(attrs());
            mp.setDataSource(url);
            mp.setOnPreparedListener(m -> { m.start(); paused = false; ensureSession(); refresh(); });
            mp.setOnCompletionListener(m -> stopAll());
            mp.setOnErrorListener((m, w, x) -> { stopAll(); return true; });
            mp.prepareAsync();
        } catch (Exception e) { stopAll(); }
    }

    /** تنزيل المقطع لملف على الجهاز. */
    private boolean download(String url, java.io.File f) {
        java.io.File tmp = new java.io.File(f.getAbsolutePath() + ".part");
        try {
            java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setInstanceFollowRedirects(true);
            c.setRequestProperty("User-Agent", "ER4-Adhkar");
            if (c.getResponseCode() != 200) return false;
            java.io.InputStream in = c.getInputStream();
            java.io.FileOutputStream out = new java.io.FileOutputStream(tmp);
            byte[] b = new byte[65536];
            int n;
            while ((n = in.read(b)) > 0) out.write(b, 0, n);
            out.flush(); out.close(); in.close(); c.disconnect();
            return tmp.renameTo(f);
        } catch (Exception e) {
            try { tmp.delete(); } catch (Exception e2) { /* ignore */ }
            return false;
        }
    }

    /** مقطع من res/raw وبعده اللي بعده، لحد ما القايمة تخلص. */
    void playClip() {
        release();
        while (ci < clips.size()) {
            String name = clips.get(ci++);
            int res = getResources().getIdentifier(name, "raw", getPackageName());
            if (res == 0) continue;
            try {
                mp = MediaPlayer.create(this, res, attrs(), 0);
            } catch (Exception e) { mp = null; }
            if (mp == null) continue;
            mp.setOnCompletionListener(m -> { release(); playClip(); });
            mp.setOnErrorListener((m, w, x) -> { release(); playClip(); return true; });
            try { mp.start(); } catch (Exception e) { release(); continue; }
            paused = false;
            holdWake();
            ensureSession();
            refresh();
            return;
        }
        stopAll();
    }

    void speak(String text) {
        release();
        try {
            tts = new TextToSpeech(this, status -> {
                if (status != TextToSpeech.SUCCESS || tts == null) { ttsReady = false; stopAll(); return; }
                if (!ArVoice.pin(tts)) { ttsReady = false; stopAll(); return; }
                ttsReady = true;
                try { tts.setSpeechRate(0.88f); } catch (Exception e) { /* ignore */ }
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String id) { refresh(); }
                    @Override public void onDone(String id) { stopAll(); }
                    @Override public void onError(String id) { stopAll(); }
                });
                try { tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "adh" + System.currentTimeMillis()); }
                catch (Exception e) { stopAll(); }
            });
        } catch (Exception e) { stopAll(); }
    }

    void pause() {
        paused = true;
        try {
            if (mp != null && mp.isPlaying()) mp.pause();
        } catch (Exception e) { /* ignore */ }
        try { if (tts != null && ttsReady) tts.stop(); } catch (Exception e) { /* ignore */ }
        dropWake();
        refresh();
    }

    void resume() {
        if (!requestFocus()) { /* ignore */ }
        if ("tts".equals(mode)) { paused = false; return; } // النص مايتكملش من نصه، بنسيبه للمستخدم يدوس تاني
        try { if (mp != null) mp.start(); } catch (Exception e) { /* ignore */ }
        paused = false;
        holdWake();
        refresh();
    }

    void toggle() {
        if (playing()) pause(); else resume();
    }

    void release() { try { if (mp != null) { mp.reset(); mp.release(); } } catch (Exception e) { /* ignore */ } mp = null; }

    void stopAll() {
        release();
        try { if (tts != null) { tts.stop(); tts.shutdown(); } } catch (Exception e) { /* ignore */ } tts = null; ttsReady = false;
        clips.clear();
        ci = 0;
        paused = false;
        dropWake();
        dropFocus();
        try { if (session != null) { session.setActive(false); session.release(); } } catch (Exception e) { /* ignore */ } session = null;
        fg = false;
        try { stopForeground(true); } catch (Exception e) { /* ignore */ }
        try { ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).cancel(NID); } catch (Exception e) { /* ignore */ }
        live = null;
        // عشان الأيقونة في التطبيق ترجع زي ما كانت.
        try { AdhkarAudioPlugin.notifyEnded(); } catch (Throwable t) { /* ignore */ }
        stopSelf();
    }

    @Override public void onDestroy() {
        release();
        try { if (tts != null) tts.shutdown(); } catch (Exception e) { /* ignore */ }
        dropWake();
        dropFocus();
        super.onDestroy();
    }
}
