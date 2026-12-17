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
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.IBinder;
import androidx.core.app.NotificationCompat;

/** Plays the adhan on the ALARM stream (ignores notification mute) and raises the full-screen prayer card. */
public class AdhanService extends Service {
    static final String CH = "adhan_alarm";
    static final String STOP = "dev.emadrashad.er4.ADHAN_STOP";
    static final int NID = 8800900;
    MediaPlayer mp;
    AudioManager am;
    int oldVol = -1;
    VolumeStop vs;

    static String nameOf(String k) {
        switch (k) { case "fajr": return "الفجر"; case "dhuhr": return "الظهر"; case "maghrib": return "المغرب"; case "isha": return "العشاء"; default: return "العصر"; }
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && STOP.equals(intent.getAction())) { finish(); return START_NOT_STICKY; }
        String key = intent != null && intent.getStringExtra("key") != null ? intent.getStringExtra("key") : "asr";
        String voice = intent != null && intent.getStringExtra("voice") != null ? intent.getStringExtra("voice") : "v1";
        // صوت الفجر فيه «الصلاة خير من النوم» — مايتشغلش في صلاة تانية بأي حال.
        // v1 و v4 تسجيلات فجر فيها «الصلاة خير من النوم» — مايشتغلوش في صلاة تانية بأي حال.
        if (!"fajr".equals(key) && ("v1".equals(voice) || "adhan_v1".equals(voice) || "v4".equals(voice) || "adhan_v4".equals(voice))) voice = "v2";
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CH) == null) {
            NotificationChannel ch = new NotificationChannel(CH, "الأذان", NotificationManager.IMPORTANCE_HIGH);
            ch.setSound(null, null);
            ch.enableVibration(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
        int pf = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        Intent card = new Intent(this, AdhanActivity.class).putExtra("key", key).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent full = PendingIntent.getActivity(this, 880021, card, pf);
        PendingIntent stop = PendingIntent.getService(this, 880022, new Intent(this, AdhanService.class).setAction(STOP), pf);
        int icon = getResources().getIdentifier("ic_stat_notify", "drawable", getPackageName());
        Notification n = new NotificationCompat.Builder(this, CH)
            .setSmallIcon(icon != 0 ? icon : android.R.drawable.ic_dialog_info)
            .setContentTitle("🕌 " + nameOf(key))
            .setContentText("القاهرة")
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setOngoing(true)
            .setContentIntent(full)
            .setFullScreenIntent(full, true)
            .addAction(0, "إيقاف", stop)
            .build();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NID, n);
        } catch (Exception e) { stopSelf(); return START_NOT_STICKY; }
        try { startActivity(card); } catch (Exception e) { /* the full-screen intent covers the locked case */ }
        play(voice);
        return START_NOT_STICKY;
    }

    void play(String voice) {
        if (vs != null) { vs.close(); vs = null; }
        release();
        int res = getResources().getIdentifier("adhan_" + voice, "raw", getPackageName());
        if (res == 0) res = getResources().getIdentifier("adhan_v2", "raw", getPackageName());
        if (res == 0) { finish(); return; }
        am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        try {
            int max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM);
            oldVol = am.getStreamVolume(AudioManager.STREAM_ALARM);
            int floor = Math.max(1, Math.round(max * 0.6f));
            if (oldVol < floor) am.setStreamVolume(AudioManager.STREAM_ALARM, floor, 0); else oldVol = -1;
        } catch (Exception e) { oldVol = -1; /* DND policy can block volume changes */ }
        // الأتريبيوت لازم تتحط وقت الإنشاء (قبل prepare) عشان الصوت يطلع على قناة المنبه؛
        // setAudioAttributes بعد create() بتتجاهلها بعض الأجهزة فيشتغل الأذان على قناة الميديا.
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build();
        mp = MediaPlayer.create(this, res, attrs, 0);
        if (mp == null) { finish(); return; }
        mp.setOnCompletionListener(m -> finish());
        mp.setOnErrorListener((m, w, x) -> { finish(); return true; });
        mp.start();
        // زرار الصوت بيوقف الأذان.
        vs = new VolumeStop(this, this::finish);
    }

    void release() { if (mp != null) { try { mp.stop(); } catch (Exception e) { } mp.release(); mp = null; } }

    void finish() {
        if (vs != null) { vs.close(); vs = null; }
        release();
        if (oldVol >= 0 && am != null) { try { am.setStreamVolume(AudioManager.STREAM_ALARM, oldVol, 0); } catch (Exception e) { } oldVol = -1; }
        sendBroadcast(new Intent(AdhanActivity.CLOSE).setPackage(getPackageName()));
        stopForeground(true);
        stopSelf();
    }

    @Override public void onDestroy() { release(); super.onDestroy(); }
}
