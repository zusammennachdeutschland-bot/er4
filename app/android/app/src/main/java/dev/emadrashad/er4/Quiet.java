package dev.emadrashad.er4;

import android.content.Context;
import android.content.SharedPreferences;

/**
 * وضع الهدوء: بيوقف كروت الأذكار وكارت الدعاء والصلاة على النبي وصوتهم لحد وقت معيّن،
 * وبيرجع لوحده بعد ٣٠ دقيقة لو اتنسي شغال.
 */
public final class Quiet {
    static final String PREFS = "er4_quiet";
    static final long DEFAULT_MIN = 30;

    private Quiet() {}

    static long until(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong("until", 0); }

    static boolean isOn(Context c) { return until(c) > System.currentTimeMillis(); }

    static int minutesLeft(Context c) {
        long d = until(c) - System.currentTimeMillis();
        return d <= 0 ? 0 : (int) Math.ceil(d / 60000.0);
    }

    static void set(Context c, long minutes) {
        long u = minutes <= 0 ? 0 : System.currentTimeMillis() + minutes * 60000L;
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putLong("until", u).apply();
        try { Er4WidgetQuiet.refresh(c); } catch (Exception e) { /* ignore */ }
    }

    static void toggle(Context c) { set(c, isOn(c) ? 0 : DEFAULT_MIN); }
}
