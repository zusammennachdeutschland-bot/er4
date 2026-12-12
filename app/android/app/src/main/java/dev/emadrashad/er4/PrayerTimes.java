package dev.emadrashad.er4;

import java.util.Calendar;
import java.util.TimeZone;

/**
 * مواقيت الصلاة للقاهرة (الهيئة المصرية العامة للمساحة: فجر 19.5، عشاء 17.5).
 * نفس حساب التطبيق بالحرف (src/ibada.tsx) عشان الإشعار والويدج يفضلوا صح من غير ما التطبيق يتفتح.
 */
public final class PrayerTimes {
    static final double LAT = 30.0444, LNG = 31.2357, FAJR_ANGLE = 19.5, ISHA_ANGLE = 17.5;
    static final TimeZone TZ = TimeZone.getTimeZone("Africa/Cairo");
    public static final String[] KEYS = { "fajr", "dhuhr", "asr", "maghrib", "isha" };
    public static final String[] NAMES = { "الفجر", "الظهر", "العصر", "المغرب", "العشاء" };

    private static double rad(double d) { return d * Math.PI / 180; }
    private static double deg(double r) { return r * 180 / Math.PI; }
    private static double fixA(double a) { a %= 360; return a < 0 ? a + 360 : a; }
    private static double fixH(double h) { h %= 24; return h < 0 ? h + 24 : h; }

    private static double julian(int y, int m, int d) {
        if (m <= 2) { y -= 1; m += 12; }
        double A = Math.floor(y / 100.0), B = 2 - A + Math.floor(A / 4);
        return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
    }

    /** decl (ميل الشمس) و eqt (معادلة الزمن بالساعات). */
    private static double[] sunPos(double jd) {
        double D = jd - 2451545.0;
        double g = fixA(357.529 + 0.98560028 * D);
        double q = fixA(280.459 + 0.98564736 * D);
        double Lm = fixA(q + 1.915 * Math.sin(rad(g)) + 0.02 * Math.sin(rad(2 * g)));
        double e = 23.439 - 0.00000036 * D;
        double RA = fixH(deg(Math.atan2(Math.cos(rad(e)) * Math.sin(rad(Lm)), Math.cos(rad(Lm)))) / 15);
        double decl = deg(Math.asin(Math.sin(rad(e)) * Math.sin(rad(Lm))));
        return new double[] { decl, q / 15 - RA };
    }

    private static double utcMillis(int y, int m, int d) {
        Calendar c = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
        c.clear();
        c.set(y, m - 1, d, 0, 0, 0);
        return c.getTimeInMillis();
    }

    private static double offsetHours(int y, int m, int d) {
        Calendar c = Calendar.getInstance(TZ);
        c.clear();
        c.set(y, m - 1, d, 12, 0, 0);
        return TZ.getOffset(c.getTimeInMillis()) / 3600000.0;
    }

    private static long wall(double h, int y, int m, int d, double adj, double off) {
        double base = utcMillis(y, m, d) - off * 3600000.0;
        return Math.round((base + (h + adj) * 3600000.0) / 60000.0) * 60000L;
    }

    /** فجر، ظهر، عصر، مغرب، عشاء لليوم الميلادي في القاهرة. */
    public static long[] times(int y, int m, int d) {
        final double jd0 = julian(y, m, d) - LNG / 360.0;
        double off = offsetHours(y, m, d), adj = off - LNG / 15.0;
        double[] out = new double[5];
        out[0] = angleTime(FAJR_ANGLE, 5.0 / 24, true, jd0);
        out[1] = midTime(12.0 / 24, jd0);
        out[2] = asrTime(13.0 / 24, jd0);
        out[3] = angleTime(0.833, 18.0 / 24, false, jd0);
        out[4] = angleTime(ISHA_ANGLE, 18.0 / 24, false, jd0);
        long[] res = new long[5];
        for (int i = 0; i < 5; i++) res[i] = wall(out[i], y, m, d, adj, off);
        return res;
    }

    private static double midTime(double t, double jd0) {
        return fixH(12 - sunPos(jd0 + t)[1]);
    }

    private static double angleTime(double angle, double t, boolean ccw, double jd0) {
        double decl = sunPos(jd0 + t)[0];
        double v = (-Math.sin(rad(angle)) - Math.sin(rad(decl)) * Math.sin(rad(LAT))) / (Math.cos(rad(decl)) * Math.cos(rad(LAT)));
        v = Math.max(-1, Math.min(1, v));
        double h = deg(Math.acos(v)) / 15;
        return midTime(t, jd0) + (ccw ? -h : h);
    }

    private static double asrTime(double t, double jd0) {
        double decl = sunPos(jd0 + t)[0];
        double ang = -deg(Math.atan(1 / (1 + Math.tan(rad(Math.abs(LAT - decl))))));
        return angleTime(ang, t, false, jd0);
    }

    /** تاريخ القاهرة لوقت معين. */
    public static int[] ymd(long ms) {
        Calendar c = Calendar.getInstance(TZ);
        c.setTimeInMillis(ms);
        return new int[] { c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH) };
    }

    /** الصلاة الجاية: {الفهرس في KEYS، الوقت}. لو اليوم كله عدّى بيرجّع فجر بكرة. */
    public static long[] next(long now) {
        int[] y0 = ymd(now);
        long[] today = times(y0[0], y0[1], y0[2]);
        for (int i = 0; i < 5; i++) if (today[i] > now) return new long[] { i, today[i] };
        Calendar c = Calendar.getInstance(TZ);
        c.setTimeInMillis(now);
        c.add(Calendar.DAY_OF_MONTH, 1);
        int[] y1 = { c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH) };
        long[] tmr = times(y1[0], y1[1], y1[2]);
        return new long[] { 0, tmr[0] };
    }
}
