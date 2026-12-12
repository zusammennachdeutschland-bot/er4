package dev.emadrashad.er4;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.BitmapFactory;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.widget.RemoteViews;

import androidx.core.app.NotificationCompat;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * إشعار ثابت للصلاة: الصلاة الجاية ووقتها والعدّاد، وسطر ذكر بيتبدل.
 * المواقيت بتتحسب في الجهاز نفسه (PrayerTimes) فبتفضل صح كل يوم من غير ما التطبيق يتفتح.
 */
public class PrayerOngoing extends Service {
    static final String CH = "prayer_ongoing_v2";
    static final String CH_OLD = "prayer_ongoing";
    static final int NID = 880601;
    static final String PREFS = "er4_prayer_ongoing";
    static final String ACT_KEEP = "dev.emadrashad.er4.PRAYER_KEEP";

    private boolean fg = false;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            try { refresh(); } catch (Exception e) { /* ignore */ }
            h.postDelayed(this, 60000);
        }
    };

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        ensureChannel(this);
        if (intent != null && ACT_KEEP.equals(intent.getAction())) {
            // حد شال الإشعار بالسحب: بنرجّعه على طول.
            SharedPreferences p = getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            if (!p.getBoolean("on", false)) return START_NOT_STICKY;
        }
        goForeground();
        h.removeCallbacks(tick);
        h.postDelayed(tick, 60000);
        return START_STICKY;
    }

    /** الإشعار لازم يطلع من startForeground عشان النظام يثبّته؛ لو فشل بنحاول تاني بأشكال مختلفة. */
    private void goForeground() {
        Notification n = build(this);
        if (Build.VERSION.SDK_INT >= 34) {
            try { startForeground(NID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE); fg = true; return; } catch (Exception e) { /* جرّب اللي بعده */ }
        }
        if (Build.VERSION.SDK_INT >= 29) {
            try { startForeground(NID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MANIFEST); fg = true; return; } catch (Exception e) { /* جرّب اللي بعده */ }
        }
        try { startForeground(NID, n); fg = true; } catch (Exception e) { fg = false; }
    }

    /** تحديث الإشعار: بنعيد الـstartForeground نفسه عشان يفضل مربوط بالخدمة ومش قابل للسحب. */
    private void refresh() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (!fg) { goForeground(); return; }
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(NID, build(this), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            else if (Build.VERSION.SDK_INT >= 29) startForeground(NID, build(this), ServiceInfo.FOREGROUND_SERVICE_TYPE_MANIFEST);
            else startForeground(NID, build(this));
        } catch (Exception e) {
            if (nm != null) { try { nm.notify(NID, build(this)); } catch (Exception e2) { /* ignore */ } }
        }
    }

    @Override public void onDestroy() {
        h.removeCallbacks(tick);
        SharedPreferences p = getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (p.getBoolean("on", false)) {
            try { startForegroundService(new Intent(this, PrayerOngoing.class)); } catch (Exception e) { /* ignore */ }
        }
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent i) { return null; }

    /** يشغّل الخدمة أو يقفلها. المواقيت بقت بتتحسب في الجهاز، فالقيم اللي بتيجي من التطبيق مش مستخدمة. */
    static void apply(Context c, boolean on, long fajr, long dhuhr, long asr, long maghrib, long isha) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        p.edit().putBoolean("on", on).apply();
        Intent svc = new Intent(c, PrayerOngoing.class);
        if (!on) { c.stopService(svc); return; }
        try {
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(svc); else c.startService(svc);
        } catch (Exception e) { /* ignore */ }
    }

    /** بعد قفل الجهاز: لو كان شغال بنشغّله تاني. */
    static void restore(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (!p.getBoolean("on", false)) return;
        apply(c, true, 0, 0, 0, 0, 0);
    }

    static void ensureChannel(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        // القناة القديمة كانت أهمية منخفضة (بتتحسب Muted)؛ أندرويد مش بيسمح بتغيير أهمية قناة موجودة، فبنعمل واحدة جديدة.
        try { if (nm.getNotificationChannel(CH_OLD) != null) nm.deleteNotificationChannel(CH_OLD); } catch (Exception e) { /* ignore */ }
        if (nm.getNotificationChannel(CH) != null) return;
        NotificationChannel ch = new NotificationChannel(CH, "الصلاة القادمة", NotificationManager.IMPORTANCE_DEFAULT);
        ch.setSound(null, null);
        ch.enableVibration(false);
        ch.setShowBadge(false);
        nm.createNotificationChannel(ch);
    }

    /** وقت الصلاة بشكل 5:08 ص / 6:41 م. */
    static String clock12(long ms) {
        SimpleDateFormat f = new SimpleDateFormat("h:mm", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("Africa/Cairo"));
        java.util.Calendar cal = java.util.Calendar.getInstance(TimeZone.getTimeZone("Africa/Cairo"));
        cal.setTimeInMillis(ms);
        int hr = cal.get(java.util.Calendar.HOUR_OF_DAY);
        return f.format(new Date(ms)) + " " + (hr < 12 ? "ص" : "م");
    }

    /** سطر الذكر: بيتبدل بين الاستغفار والصلاة على النبي كل دقيقتين. */
    static String dhikr(long now) {
        return ((now / 120000L) % 2 == 0) ? "استغفر الله" : "الصلاة على النبي \uFDFA";
    }

    /** «بعد 8 س 50 د» للنص المختصر. */
    static String countdown(long ms) {
        long mins = Math.max(0, ms / 60000);
        return mins >= 60 ? ("بعد " + (mins / 60) + " س " + (mins % 60) + " د") : ("بعد " + mins + " د");
    }

    static Notification build(Context c) {
        long now = System.currentTimeMillis();
        long[] nx = PrayerTimes.next(now);
        String pname = PrayerTimes.NAMES[(int) nx[0]];
        long when = nx[1];
        String ptime = clock12(when);

        Intent open = new Intent(c, MainActivity.class).setAction(Intent.ACTION_VIEW)
            .putExtra("er4_route", "ibada").putExtra("er4_sec", "pray");
        int pf = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent tap = PendingIntent.getActivity(c, 880602, open, pf);
        Intent keep = new Intent(c, PrayerOngoing.class).setAction(ACT_KEEP);
        PendingIntent onDelete = PendingIntent.getService(c, 880603, keep, pf);

        RemoteViews card = new RemoteViews(c.getPackageName(), R.layout.notif_prayer);
        card.setTextViewText(R.id.notif_pname, pname);
        card.setTextViewText(R.id.notif_ptime, ptime);
        try {
            card.setChronometer(R.id.notif_chrono, SystemClock.elapsedRealtime() + (when - now), "بعد %s", true);
            card.setChronometerCountDown(R.id.notif_chrono, true);
        } catch (Throwable t) { /* ignore */ }
        card.setOnClickPendingIntent(R.id.notif_pname, tap);

        int icon = c.getResources().getIdentifier("ic_stat_notify", "drawable", c.getPackageName());
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH)
            .setSmallIcon(icon != 0 ? icon : android.R.drawable.ic_dialog_info)
            .setContentTitle(pname + " " + ptime)
            .setContentText(countdown(when - now))
            .setCustomContentView(card)
            .setCustomBigContentView(card)
            .setStyle(new NotificationCompat.DecoratedCustomViewStyle())
            .setContentIntent(tap)
            .setDeleteIntent(onDelete)
            .setOngoing(true)
            .setAutoCancel(false)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }
}
