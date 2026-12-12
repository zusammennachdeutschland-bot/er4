package dev.emadrashad.er4;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import java.util.Calendar;

/**
 * الصلاة على النبي كل ١٠ دقايق: كارت على الشاشة + التسجيل بصوت.
 * بيشتغل والتطبيق مقفول، وبيقف بالليل زي كارت الأدعية (من ١١ ل٧).
 */
public class SalawatAlarm extends BroadcastReceiver {
    static final String PREFS = "er4_salawat";
    static final long PERIOD = 10 * 60 * 1000L;   // الافتراضي؛ الإعداد بيغيّره (٥/١٠/١٥ دقيقة)
    static final int[] PERIODS = { 5, 10, 15 };

    /** الفاصل اللي اختاره من الإعدادات. */
    static long period(Context c) {
        int m = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getInt("min", 10);
        for (int v : PERIODS) if (v == m) return v * 60 * 1000L;
        return PERIOD;
    }
    static final String ACT = "dev.emadrashad.er4.SALAWAT_FIRE";
    static final String[] TEXTS = {
        "اللَّهُمَّ صَلِّ وَسَلِّمْ وَبَارِكْ عَلَى سَيِّدِنَا مُحَمَّدٍ ﷺ",
        "اللَّهُمَّ صَلِّ عَلَى سَيِّدِنَا مُحَمَّدٍ وَعَلَى آلِ سَيِّدِنَا مُحَمَّدٍ",
        "اللَّهُمَّ صَلِّ وَسَلِّمْ وَبَارِكْ عَلَى سَيِّدِنَا مُحَمَّدٍ وَعَلَى آلِهِ وَصَحْبِهِ أَجْمَعِينَ"
    };
    static final String[] CLIPS = { "dv_sal1", "dv_sal2", "dv_sal3" };

    static PendingIntent fire(Context c) {
        Intent i = new Intent(c, SalawatAlarm.class).setAction(ACT);
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getBroadcast(c, 880401, i, f);
    }

    /** كل ١٠ دقايق، ومفيش تنبيه بين ١١ بالليل و٧ الصبح. */
    static long nextFire(Context c, long now) {
        long t = now + period(c);
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(t);
        int h = cal.get(Calendar.HOUR_OF_DAY);
        if (h >= 23 || h < 7) {
            if (h >= 23) cal.add(Calendar.DAY_OF_MONTH, 1);
            cal.set(Calendar.HOUR_OF_DAY, 7); cal.set(Calendar.MINUTE, 0); cal.set(Calendar.SECOND, 0); cal.set(Calendar.MILLISECOND, 0);
            t = cal.getTimeInMillis();
        }
        return t;
    }

    static void schedule(Context c, boolean on) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        p.edit().putBoolean("on", on).apply();
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        am.cancel(fire(c));
        if (!on) return;
        long t = nextFire(c, System.currentTimeMillis());
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent show = PendingIntent.getActivity(c, 880402, new Intent(c, MainActivity.class), f);
        set(am, t, fire(c), show);
        p.edit().putLong("next", t).apply();
    }

    /** setAlarmClock بيحتاج إذن المنبهات الدقيقة؛ لو مش متاح بنكمل بـ setExactAndAllowWhileIdle عشان مايقفش ساكت. */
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
        if (boot) { if (p.getBoolean("on", false)) schedule(c, true); return; }
        if (!p.getBoolean("on", false)) return;
        if (Quiet.isOn(c)) { schedule(c, true); return; }   // وضع الهدوء: بينط في الميعاد من غير كارت ولا صوت
        int i = Math.abs(p.getInt("i", 0)) % TEXTS.length;
        p.edit().putInt("i", i + 1).putInt("fired", p.getInt("fired", 0) + 1).apply();
        boolean cardOk = DuaOverlay.canShow(c);
        try { DuaOverlay.showCard(c, "\uFD3F الصلاة على النبي \uFD3E", TEXTS[i], false); } catch (Exception e) { /* ignore */ }
        if (!cardOk) DuaAlarm.post(c, TEXTS[i], System.currentTimeMillis(), "");
        try {
            Intent svc = new Intent(c, DhikrVoiceService.class).putExtra("clip", CLIPS[i]);
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(svc); else c.startService(svc);
        } catch (Exception e) { DhikrVoiceService.fallbackNotify(c, CLIPS[i]); }
        schedule(c, true);
    }
}
