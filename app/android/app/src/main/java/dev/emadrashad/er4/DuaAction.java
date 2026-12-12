package dev.emadrashad.er4;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

/** أزرار إشعار الدعاء: «صح» يقفل الإشعار، و«بعد ١٠ دقايق» يعيده بعد ١٠ دقايق. بيشتغل والتطبيق مقفول. */
public class DuaAction extends BroadcastReceiver {
    static final String DONE = "dev.emadrashad.er4.DUA_DONE";
    static final String SNOOZE = "dev.emadrashad.er4.DUA_SNOOZE";
    static final String RESNOOZE = "dev.emadrashad.er4.DUA_RESNOOZE";
    static final long SNOOZE_MS = 10 * 60 * 1000L;

    @Override
    public void onReceive(Context c, Intent in) {
        String act = in == null ? null : in.getAction();
        if (act == null) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        int id = in.getIntExtra("id", 0);
        SharedPreferences p = c.getSharedPreferences(DuaAlarm.PREFS, Context.MODE_PRIVATE);

        if (DONE.equals(act)) {
            if (id != 0 && nm != null) nm.cancel(id);
            p.edit().putInt("read", p.getInt("read", 0) + 1).apply();
            return;
        }

        if (SNOOZE.equals(act)) {
            if (id != 0 && nm != null) nm.cancel(id);
            String text = in.getStringExtra("text");
            if (text == null) return;
            Intent fire = new Intent(c, DuaAction.class).setAction(RESNOOZE).putExtra("text", text).putExtra("src", in.getStringExtra("src"));
            int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
            PendingIntent pi = PendingIntent.getBroadcast(c, 883000 + id, fire, f);
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            long at = System.currentTimeMillis() + SNOOZE_MS;
            try {
                if (Build.VERSION.SDK_INT >= 23) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
                else am.setExact(AlarmManager.RTC_WAKEUP, at, pi);
            } catch (SecurityException e) { am.set(AlarmManager.RTC_WAKEUP, at, pi); }
            p.edit().putInt("snoozed", p.getInt("snoozed", 0) + 1).apply();
            return;
        }

        if (RESNOOZE.equals(act)) {
            String text = in.getStringExtra("text");
            String src = in.getStringExtra("src");
            if (text != null) {
                // نفس القاعدة: الكارت بس، والإشعار بس لو الكارت مستحيل.
                if (DuaOverlay.canShow(c)) {
                    boolean awake = true;
                    try {
                        android.os.PowerManager pm = (android.os.PowerManager) c.getSystemService(Context.POWER_SERVICE);
                        awake = pm == null || pm.isInteractive();
                    } catch (Exception e) { /* ignore */ }
                    if (awake) DuaOverlay.show(c, text, src == null ? "" : src, "");
                } else {
                    DuaAlarm.post(c, text, System.currentTimeMillis(), src == null ? "" : src);
                }
            }
        }
    }
}
