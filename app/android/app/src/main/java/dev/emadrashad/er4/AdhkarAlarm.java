package dev.emadrashad.er4;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/**
 * ميعاد أذكار الصباح (الفجر) وأذكار المساء (العصر). بيضرب مرة واحدة في كل ميعاد،
 * والكارت بيفضل على الشاشة لحد ما عماد يدوس عليه.
 */
public class AdhkarAlarm extends BroadcastReceiver {
    static final String PREFS = "er4_adh_overlay";
    static final String CH = "adhkar_alarm";
    static final int RC_M = 880101, RC_E = 880102;

    static PendingIntent fire(Context c, String which) {
        Intent i = new Intent(c, AdhkarAlarm.class).setAction("dev.emadrashad.er4.ADHKAR_FIRE");
        i.putExtra("which", which);
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getBroadcast(c, "e".equals(which) ? RC_E : RC_M, i, f);
    }

    static void schedule(Context c, boolean on, long fajrMs, long asrMs) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        p.edit().putBoolean("on", on).putLong("fajr", fajrMs).putLong("asr", asrMs)
            .putInt("fm", minuteOf(fajrMs)).putInt("am", minuteOf(asrMs)).apply();
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        am.cancel(fire(c, "m"));
        am.cancel(fire(c, "e"));
        if (!on) return;
        long f = atMinute(p.getInt("fm", -1));
        long a = atMinute(p.getInt("am", -1));
        set(am, c, "m", f);
        set(am, c, "e", a);
        p.edit().putLong("next", Math.min(f, a)).apply();
    }

    /** الميعاد بالدقيقة من نص الليل، عشان نقدر نجهّزه تاني بعد قفل الجهاز من غير الويب. */
    static int minuteOf(long ms) {
        if (ms <= 0) return -1;
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(ms);
        return cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
    }

    /** أول مرة جاية للميعاد ده: النهاردة لو لسه جاي، وإلا بكرة. */
    static long atMinute(int minute) {
        if (minute < 0) return 0;
        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, minute / 60);
        cal.set(Calendar.MINUTE, minute % 60);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        if (cal.getTimeInMillis() <= System.currentTimeMillis() + 5000) cal.add(Calendar.DAY_OF_MONTH, 1);
        return cal.getTimeInMillis();
    }

    /** بكرة الصبح والعصر: بنجهّز السلسلة من غير ما نستنى الويب. */
    static void reschedule(Context c, SharedPreferences p) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        set(am, c, "m", atMinute(p.getInt("fm", -1)));
        set(am, c, "e", atMinute(p.getInt("am", -1)));
    }

    private static void set(AlarmManager am, Context c, String which, long at) {
        if (at <= 0) return;
        Intent open = new Intent(c, MainActivity.class);
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent show = PendingIntent.getActivity(c, "e".equals(which) ? RC_E + 10 : RC_M + 10, open, f);
        // المنبه الدقيق بيحتاج إذن؛ لو مش متاح بنكمل بـ setExactAndAllowWhileIdle عشان الأذكار ما تقفش ساكت.
        try { am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, show), fire(c, which)); return; } catch (Exception e) { /* الإذن ناقص */ }
        try {
            if (Build.VERSION.SDK_INT >= 23) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, fire(c, which));
            else am.setExact(AlarmManager.RTC_WAKEUP, at, fire(c, which));
        } catch (Exception e) { am.set(AlarmManager.RTC_WAKEUP, at, fire(c, which)); }
    }

    static String today() { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()); }

    static boolean isDismissed(Context c, String which) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        return today().equals(p.getString("e".equals(which) ? "done_e" : "done_m", ""));
    }

    static void markDismissed(Context c, String which) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        p.edit().putString("e".equals(which) ? "done_e" : "done_m", today()).apply();
    }

    @Override public void onReceive(Context c, Intent intent) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (!p.getBoolean("on", false)) return;
        String act = intent == null ? null : intent.getAction();
        boolean boot = act != null && (act.equals(Intent.ACTION_BOOT_COMPLETED) || act.equals(Intent.ACTION_MY_PACKAGE_REPLACED) || act.equals("android.intent.action.LOCKED_BOOT_COMPLETED"));
        // السلسلة: بنجهّز ميعاد بكرة مع كل ضربة، عشان الأذكار ماتقفش لو التطبيق مفتحش.
        reschedule(c, p);
        if (boot) return;
        if (Quiet.isOn(c)) return;   // وضع الهدوء: مفيش كارت ولا صوت لحد ما الوقت يخلص
        String which = intent != null && "e".equals(intent.getStringExtra("which")) ? "e" : "m";
        if (isDismissed(c, which)) return;
        AdhkarOverlay.show(c, which, 0);
    }

    /** لو إذن الظهور فوق التطبيقات مش متاح: إشعار عادي بدل الكارت. */
    static void notifyFallback(Context c, String which) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotifChannels.ensure(c);
            Intent open = new Intent(c, MainActivity.class);
            open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            open.putExtra("adh_set", which);
            int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
            PendingIntent pi = PendingIntent.getActivity(c, 880110, open, f);
            NotificationCompat.Builder b = new NotificationCompat.Builder(c, NotifChannels.ADHKAR)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle("e".equals(which) ? "\u0623\u0630\u0643\u0627\u0631 \u0627\u0644\u0645\u0633\u0627\u0621" : "\u0623\u0630\u0643\u0627\u0631 \u0627\u0644\u0635\u0628\u0627\u062D")
                .setContentIntent(pi)
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH);
            try {
                String title = "e".equals(which) ? "أذكار المساء" : "أذكار الصباح";
                String body = "اضغط لتفتح أذكار " + ("e".equals(which) ? "المساء" : "الصباح");
                long now = System.currentTimeMillis();
                b.setCustomContentView(NotifCard.build(c, title, body, now));
                b.setCustomBigContentView(NotifCard.big(c, title, body, now));
            } catch (Exception e) { /* ignore */ }
            nm.notify(880111, b.build());
        } catch (Exception e) { /* ignore */ }
    }
}
