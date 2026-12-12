package dev.emadrashad.er4;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.DisplayMetrics;
import android.util.TypedValue;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

/** ويدجت الشاشة الرئيسية: الصلاة الجاية + اللي باقي في متابعتي + حصة النهارده. البيانات بيكتبها التطبيق نفسه. */
public abstract class Er4WidgetBase extends AppWidgetProvider {
    static final String PREFS = "er4_widget";
    static final String ACTION_TICK = "dev.emadrashad.er4.WIDGET_TICK";

    abstract int layoutId();
    abstract boolean wide();

    /** التطبيق بينده الدالة دي لما بيانات الودجت تتغيّر. */
    static void updateAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (Class<?> k : new Class<?>[]{Er4WidgetCompact.class, Er4WidgetWide.class}) {
            ComponentName cn = new ComponentName(c, k);
            int[] ids = m.getAppWidgetIds(cn);
            if (ids.length == 0) continue;
            Intent i = new Intent(c, k);
            i.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
            i.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
            c.sendBroadcast(i);
        }
    }

    @Override
    public void onReceive(Context c, Intent i) {
        if (ACTION_TICK.equals(i.getAction())) {
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            onUpdate(c, m, m.getAppWidgetIds(new ComponentName(c, getClass())));
            return;
        }
        super.onReceive(c, i);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        long next = 0;
        for (int id : ids) {
            int wdp = wide() ? 320 : 150;
            try {
                Bundle o = m.getAppWidgetOptions(id);
                int mw = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 0);
                int mnw = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
                if (mw > 0) wdp = mw; else if (mnw > 0) wdp = mnw;
            } catch (Throwable ignored) { }
            RemoteViews v = new RemoteViews(c.getPackageName(), layoutId());
            long n = 0;
            try {
                n = render(c, v, wdp);
            } catch (Throwable t) {
                v = new RemoteViews(c.getPackageName(), R.layout.widget_compact);
                try { n = new Er4WidgetCompact().render(c, v, 150); } catch (Throwable t2) { v.setTextViewText(R.id.w_pname, "افتح البرنامج"); }
            }
            if (n > 0 && (next == 0 || n < next)) next = n;
            Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
            if (open != null) {
                PendingIntent pi = PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
                v.setOnClickPendingIntent(R.id.w_root, pi);
            }
            m.updateAppWidget(id, v);
        }
        schedule(c, next);
    }

    private void schedule(Context c, long nextEvent) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            Intent t = new Intent(c, getClass());
            t.setAction(ACTION_TICK);
            PendingIntent pi = PendingIntent.getBroadcast(c, wide() ? 2 : 1, t, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            long now = System.currentTimeMillis();
            long at = nextEvent > now ? nextEvent + 3000 : now + 30 * 60000L;
            if (at - now > 120000L) at = now + 120000L;
            am.set(AlarmManager.RTC, at, pi);
        } catch (Throwable ignored) {
        }
    }

    static String clock(long ms) {
        SimpleDateFormat f = new SimpleDateFormat("HH:mm", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("Africa/Cairo"));
        return f.format(new Date(ms));
    }

    /** وقت الصلاة بشكل 5:08 ص / 6:41 م. */
    /** سطر الذكر: بيتبدل بين الاستغفار والصلاة على النبي كل دقيقتين. */
    static String dhikr(long now) {
        return ((now / 120000L) % 2 == 0) ? "استغفر الله" : "الصلاة على النبي \uFDFA";
    }

    static String clock12(long ms) {
        SimpleDateFormat f = new SimpleDateFormat("h:mm", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("Africa/Cairo"));
        java.util.Calendar cal = java.util.Calendar.getInstance(TimeZone.getTimeZone("Africa/Cairo"));
        cal.setTimeInMillis(ms);
        int hr = cal.get(java.util.Calendar.HOUR_OF_DAY);
        return f.format(new Date(ms)) + " " + (hr < 12 ? "ص" : "م");
    }

    static String dayKey(long ms) {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("Africa/Cairo"));
        return f.format(new Date(ms));
    }

    /** بيرسم الودجت ويرجّع وقت أقرب حدث جاي عشان نحدّث عنده. */
    long render(Context c, RemoteViews v, int widthDp) {
        SharedPreferences sp = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String raw = sp.getString("snap", null);
        long now = System.currentTimeMillis();
        long next = 0;
        JSONObject o = null;
        try { if (raw != null) o = new JSONObject(raw); } catch (Throwable ignored) { }
        if (o == null) {
            // مفيش بيانات من التطبيق: الصلاة والذكر لسه بيتعرضوا لأن المواقيت بتتحسب في الجهاز.
            long[] nx0 = PrayerTimes.next(now);
            v.setTextViewText(R.id.w_pname, PrayerTimes.NAMES[(int) nx0[0]]);
            v.setTextViewText(R.id.w_ptime, clock12(nx0[1]));
            v.setTextViewText(R.id.w_dhikr, dhikr(now));
            v.setChronometer(R.id.w_chrono, SystemClock.elapsedRealtime() + (nx0[1] - now), null, true);
            v.setChronometerCountDown(R.id.w_chrono, true);
            if (wide()) { v.setTextViewText(R.id.w_lhead, "حصص النهارده"); v.setTextViewText(R.id.w_lnext, "افتح البرنامج"); v.setTextViewText(R.id.w_llist, ""); }
            return nx0[1];
        }
        try {
            // المواقيت بتتحسب في الجهاز (نفس حساب التطبيق) فبتفضل صح كل يوم من غير ما التطبيق يتفتح.
            long[] nx = PrayerTimes.next(now);
            long t = nx[1];
            v.setTextViewText(R.id.w_dhikr, dhikr(now));
            v.setTextViewText(R.id.w_pname, PrayerTimes.NAMES[(int) nx[0]]);
            v.setTextViewText(R.id.w_ptime, clock12(t));
            v.setChronometer(R.id.w_chrono, SystemClock.elapsedRealtime() + (t - now), null, true);
            v.setChronometerCountDown(R.id.w_chrono, true);
            next = t;
            String today = dayKey(now);
            if (wide()) {
                JSONArray ls = o.optJSONArray("lessons");
                String line = null;
                String head = "حصص النهارده";
                if (ls != null) {
                    for (int i = 0; i < ls.length(); i++) {
                        JSONObject l = ls.getJSONObject(i);
                        if (l.getLong("e") <= now) continue;
                        String d = dayKey(l.getLong("s"));
                        boolean isToday = d.equals(today);
                        if (!isToday) head = "أقرب حصة";
                        String s = clock(l.getLong("s")) + "  " + l.getString("n");
                        if (!isToday) s = l.optString("w", "") + " " + s;
                        line = s;
                        long st = l.getLong("s");
                        long ev = st > now ? st : l.getLong("e");
                        if (next == 0 || ev < next) next = ev;
                        break;
                    }
                }
                v.setTextViewText(R.id.w_lhead, line == null ? "حصص النهارده" : head);
                v.setTextViewText(R.id.w_lnext, line == null ? "مفيش حصص" : line);
                v.setTextViewText(R.id.w_llist, "");
            }
        } catch (Throwable t) {
            v.setTextViewText(R.id.w_pname, "افتح البرنامج");
        }
        return next;
    }
}
