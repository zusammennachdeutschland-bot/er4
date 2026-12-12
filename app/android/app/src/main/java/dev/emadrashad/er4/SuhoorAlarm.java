package dev.emadrashad.er4;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;
import java.util.Calendar;

import androidx.core.app.NotificationCompat;

/**
 * منبه السحور: منبه دقيق قبل الفجر بالمدة اللي هو مختارها (ساعة ونص افتراضيًا).
 * بيتماشى مع ميعاد الفجر بتاع اليوم، وبيتجهّز تاني لوحده بعد قفل الجهاز.
 * وضع الهدوء بيسكته زي باقي التنبيهات، عشان هو مش الأذان.
 */
public class SuhoorAlarm extends BroadcastReceiver {
    static final String PREFS = "er4_suhoor";
    static final String CH = "suhoor_alarm";
    static final String ACT = "dev.emadrashad.er4.SUHOOR_FIRE";
    static final int RC_FIRE = 880501, RC_SHOW = 880502;
    static final int[] OFFSETS = { 15, 30, 60, 90, 120 };

    static PendingIntent fire(Context c) {
        Intent i = new Intent(c, SuhoorAlarm.class).setAction(ACT);
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getBroadcast(c, RC_FIRE, i, f);
    }

    static PendingIntent show(Context c) {
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        Intent open = new Intent(c, MainActivity.class);
        return PendingIntent.getActivity(c, RC_SHOW, open, f);
    }

    static int offsetOf(SharedPreferences p) {
        int m = p.getInt("off", 90);
        for (int v : OFFSETS) if (v == m) return v;
        return 90;
    }

    static void ensureChannel(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CH) != null) return;
        NotificationChannel ch = new NotificationChannel(CH, "منبه السحور", NotificationManager.IMPORTANCE_HIGH);
        AudioAttributes aa = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM), aa);
        ch.enableVibration(true);
        nm.createNotificationChannel(ch);
    }

    /** الجدولة من ميعاد فجر اليوم (بالدقايق من نص الليل) ناقص المدة اللي اختارها. */
    static void schedule(Context c, boolean on, int offsetMin, int fajrMinute) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        SharedPreferences.Editor e = p.edit().putBoolean("on", on).putInt("off", offsetMin);
        if (fajrMinute >= 0) e.putInt("fajr", fajrMinute);
        e.apply();
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        am.cancel(fire(c));
        if (!on) return;
        int fajr = p.getInt("fajr", -1);
        if (fajr < 0) return;
        ensureChannel(c);
        int at = ((fajr - offsetOf(p)) % 1440 + 1440) % 1440;
        long t = nextAt(at);
        set(am, t, fire(c), show(c));
        p.edit().putLong("next", t).putInt("at", at).apply();
    }

    /** أول مرة جاية للميعاد ده: النهاردة لو لسه جاي، وإلا بكرة. */
    static long nextAt(int minute) {
        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, minute / 60);
        cal.set(Calendar.MINUTE, minute % 60);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        if (cal.getTimeInMillis() <= System.currentTimeMillis() + 5000) cal.add(Calendar.DAY_OF_MONTH, 1);
        return cal.getTimeInMillis();
    }

    static void set(AlarmManager am, long at, PendingIntent pi, PendingIntent show) {
        try { am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, show), pi); return; } catch (Exception e) { /* الإذن ناقص */ }
        try {
            if (Build.VERSION.SDK_INT >= 23) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            else am.setExact(AlarmManager.RTC_WAKEUP, at, pi);
        } catch (Exception e) { am.set(AlarmManager.RTC_WAKEUP, at, pi); }
    }

    @Override public void onReceive(Context c, Intent intent) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String act = intent == null ? null : intent.getAction();
        boolean boot = act != null && (act.equals(Intent.ACTION_BOOT_COMPLETED) || act.equals(Intent.ACTION_MY_PACKAGE_REPLACED) || act.equals("android.intent.action.LOCKED_BOOT_COMPLETED"));
        if (boot) {
            if (!p.getBoolean("on", false)) return;
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            int at = p.getInt("at", -1);
            if (am == null || at < 0) return;
            ensureChannel(c);
            long t = nextAt(at);
            set(am, t, fire(c), show(c));
            p.edit().putLong("next", t).apply();
            return;
        }
        if (!p.getBoolean("on", false)) return;
        if (Quiet.isOn(c)) { reschedule(c); return; }   // وضع الهدوء بيسكت المنبه زي باقي التنبيهات
        post(c);
        reschedule(c);
    }

    static void reschedule(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        int at = p.getInt("at", -1);
        if (am == null || at < 0) return;
        long t = nextAt(at);
        set(am, t, fire(c), show(c));
        p.edit().putLong("next", t).apply();
    }

    static void post(Context c) {
        try {
            ensureChannel(c);
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            int icon = c.getResources().getIdentifier("ic_stat_notify", "drawable", c.getPackageName());
            String title = "منبه السحور";
            String body = "وقت السحور";
            NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH)
                .setSmallIcon(icon != 0 ? icon : android.R.drawable.ic_dialog_info)
                .setContentTitle(title)
                .setContentText(body)
                .setContentIntent(show(c))
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_ALARM);
            try {
                long now = System.currentTimeMillis();
                b.setCustomContentView(NotifCard.build(c, title, body, now));
                b.setCustomBigContentView(NotifCard.big(c, title, body, now));
            } catch (Exception e) { /* ignore */ }
            nm.notify(880151, b.build());
        } catch (Exception e) { /* ignore */ }
    }
}
