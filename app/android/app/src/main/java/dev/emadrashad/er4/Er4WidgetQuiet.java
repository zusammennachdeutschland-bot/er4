package dev.emadrashad.er4;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

/** ويدجت وضع الهدوء: دوسة واحدة تشغّله، ودوسة تانية تقفله، والحالة باينة على الويدجت نفسه. */
public class Er4WidgetQuiet extends AppWidgetProvider {
    static final String TOGGLE = "dev.emadrashad.er4.QUIET_TOGGLE";
    static final String TICK = "dev.emadrashad.er4.QUIET_TICK";

    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, Er4WidgetQuiet.class));
        for (int id : ids) m.updateAppWidget(id, build(c));
        // العداد بينزل كل دقيقة، والويدجت بيرجع عادي لما الوقت يخلص.
        if (Quiet.isOn(c)) {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent i = new Intent(c, Er4WidgetQuiet.class).setAction(TICK);
            int f = PendingIntent.FLAG_UPDATE_CURRENT | (android.os.Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
            try { am.set(AlarmManager.RTC, System.currentTimeMillis() + 60000L, PendingIntent.getBroadcast(c, 880501, i, f)); } catch (Exception e) { /* ignore */ }
        }
    }

    private static RemoteViews build(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_quiet);
        boolean on = Quiet.isOn(c);
        int left = Quiet.minutesLeft(c);
        v.setTextViewText(R.id.quiet_label, "هدوء");
        v.setTextViewText(R.id.quiet_state, on ? (left + " د") : "مفتوح");
        v.setInt(R.id.quiet_root, "setBackgroundResource", on ? R.drawable.widget_quiet_bg_on : R.drawable.widget_quiet_bg);
        v.setTextColor(R.id.quiet_state, on ? 0xFFFFFFFF : 0xFFB9D2EA);
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (android.os.Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent pi = PendingIntent.getBroadcast(c, 880502, new Intent(c, Er4WidgetQuiet.class).setAction(TOGGLE), f);
        v.setOnClickPendingIntent(R.id.quiet_root, pi);
        return v;
    }

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, build(c));
    }

    @Override public void onReceive(Context c, Intent i) {
        String a = i == null ? null : i.getAction();
        if (TOGGLE.equals(a)) {
            Quiet.toggle(c);
            refresh(c);
            // الدوسة كمان بتفتح البرنامج، زي أي أيقونة على الشاشة.
            try {
                Intent open = new Intent(c, MainActivity.class);
                open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                c.startActivity(open);
            } catch (Exception e) { /* ignore */ }
            return;
        }
        if (TICK.equals(a)) { refresh(c); return; }
        super.onReceive(c, i);
    }
}
