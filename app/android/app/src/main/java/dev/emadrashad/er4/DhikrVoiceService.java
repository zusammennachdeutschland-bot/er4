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

/** Plays one short dhikr voice clip on the ALARM stream (rings like an alarm, ignores notification mute), then stops itself. */
public class DhikrVoiceService extends Service {
    static final String CH = "dhikr_voice";
    static final int NID = 8800950;
    MediaPlayer mp;
    AudioManager am;
    int oldVol = -1;
    VolumeStop vs;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String clip = intent != null ? intent.getStringExtra("clip") : null;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CH) == null) {
            NotificationChannel ch = new NotificationChannel(CH, "صوت الذكر", NotificationManager.IMPORTANCE_LOW);
            ch.setSound(null, null);
            ch.enableVibration(false);
            nm.createNotificationChannel(ch);
        }
        int pf = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent tap = PendingIntent.getActivity(this, 880031, new Intent(this, MainActivity.class), pf);
        int icon = getResources().getIdentifier("ic_stat_notify", "drawable", getPackageName());
        Notification n = new NotificationCompat.Builder(this, CH)
            .setSmallIcon(icon != 0 ? icon : android.R.drawable.ic_dialog_info)
            .setContentTitle("🤍")
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setContentIntent(tap)
            .build();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NID, n);
        } catch (Exception e) { fallbackNotify(this, clip); stopSelf(); return START_NOT_STICKY; }
        play(clip);
        return START_NOT_STICKY;
    }

    void play(String clip) {
        if (vs != null) { vs.close(); vs = null; }
        release();
        int res = clip == null ? 0 : getResources().getIdentifier(clip, "raw", getPackageName());
        if (res == 0) { fallbackNotify(this, clip); finish(); return; }
        am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        try {
            int max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM);
            oldVol = am.getStreamVolume(AudioManager.STREAM_ALARM);
            int floor = Math.max(1, Math.round(max * 0.4f));
            if (oldVol < floor) am.setStreamVolume(AudioManager.STREAM_ALARM, floor, 0); else oldVol = -1;
        } catch (Exception e) { oldVol = -1; }
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build();
        mp = MediaPlayer.create(this, res, attrs, 0);
        if (mp == null) { finish(); return; }
        mp.setOnCompletionListener(m -> finish());
        mp.setOnErrorListener((m, w, x) -> { finish(); return true; });
        mp.start();
        // زرار الصوت بيوقف صوت الذكر.
        vs = new VolumeStop(this, this::finish);
    }

    void release() { if (mp != null) { try { mp.stop(); } catch (Exception e) { } mp.release(); mp = null; } }

    void finish() {
        if (vs != null) { vs.close(); vs = null; }
        release();
        if (oldVol >= 0 && am != null) { try { am.setStreamVolume(AudioManager.STREAM_ALARM, oldVol, 0); } catch (Exception e) { } oldVol = -1; }
        stopForeground(true);
        stopSelf();
    }

    /**
     * لو الخدمة نفسها ماقدرتش تشتغل (أندرويد رافض تشغيل خدمة من الخلفية مثلًا):
     * إشعار بنفس التسجيل، عشان الصوت يوصل بأي طريقة.
     */
    static void fallbackNotify(Context c, String clip) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            int res = clip == null ? 0 : c.getResources().getIdentifier(clip, "raw", c.getPackageName());
            String ch = "salawat_voice";
            if (Build.VERSION.SDK_INT >= 26) {
                if (nm.getNotificationChannel(ch) == null) {
                    NotificationChannel nch = new NotificationChannel(ch, "صوت الصلاة على النبي", NotificationManager.IMPORTANCE_HIGH);
                    if (res != 0) {
                        android.net.Uri u = android.net.Uri.parse("android.resource://" + c.getPackageName() + "/" + res);
                        AudioAttributes aa = new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ALARM)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                            .build();
                        nch.setSound(u, aa);
                    }
                    nch.enableVibration(false);
                    nm.createNotificationChannel(nch);
                }
            }
            int pf = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
            PendingIntent tap = PendingIntent.getActivity(c, 880033, new Intent(c, MainActivity.class), pf);
            int icon = c.getResources().getIdentifier("ic_stat_notify", "drawable", c.getPackageName());
            NotificationCompat.Builder b = new NotificationCompat.Builder(c, ch)
                .setSmallIcon(icon != 0 ? icon : android.R.drawable.ic_dialog_info)
                .setContentTitle("الصلاة على النبي")
                .setStyle(new NotificationCompat.BigTextStyle().bigText("اللَّهُمَّ صَلِّ وَسَلِّمْ وَبَارِكْ عَلَى سَيِّدِنَا مُحَمَّدٍ"))
                .setContentIntent(tap)
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setOnlyAlertOnce(false);
            try {
                long now = System.currentTimeMillis();
                String title = "الصلاة على النبي";
                String body = "اللَّهُمَّ صَلِّ وَسَلِّمْ وَبَارِكْ عَلَى سَيِّدِنَا مُحَمَّدٍ";
                b.setCustomContentView(NotifCard.build(c, title, body, now));
                b.setCustomBigContentView(NotifCard.big(c, title, body, now));
            } catch (Exception e) { /* ignore */ }
            Notification n = b.build();
            nm.notify(880133, n);
        } catch (Exception e) { /* ignore */ }
    }

    @Override public void onDestroy() { release(); super.onDestroy(); }
}
