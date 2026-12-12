package dev.emadrashad.er4;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.content.ContextCompat;
import org.json.JSONArray;
import org.json.JSONObject;

/** Prayer-time alarms as setAlarmClock alarms. Each fire starts AdhanService (alarm-stream playback + full-screen card), then arms the next one. */
public class AdhanAlarm extends BroadcastReceiver {
    static final String PREFS = "er4_adhan";
    static final String FIRE = "dev.emadrashad.er4.ADHAN_FIRE";

    static PendingIntent fire(Context c) {
        Intent i = new Intent(c, AdhanAlarm.class).setAction(FIRE);
        int f = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(c, 880011, i, f);
    }

    /** items: JSON array of {at, key, voice}. Picks the first one still ahead and arms it. */
    static void scheduleNext(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        am.cancel(fire(c));
        if (!p.getBoolean("on", false)) return;
        long now = System.currentTimeMillis();
        try {
            JSONArray a = new JSONArray(p.getString("items", "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                long at = o.getLong("at");
                if (at > now + 1000) {
                    PendingIntent show = PendingIntent.getActivity(c, 880012, new Intent(c, MainActivity.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                    am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, show), fire(c));
                    p.edit().putLong("next", at).putString("nextKey", o.optString("key", "asr")).putString("nextVoice", o.optString("voice", "v1")).apply();
                    return;
                }
            }
        } catch (Exception e) { /* bad data: nothing armed */ }
        p.edit().putLong("next", 0).apply();
    }

    static void armTest(Context c, long at, String key, String voice) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        Intent i = new Intent(c, AdhanAlarm.class).setAction(FIRE).putExtra("test", true).putExtra("key", key).putExtra("voice", voice);
        PendingIntent pi = PendingIntent.getBroadcast(c, 880013, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent show = PendingIntent.getActivity(c, 880012, new Intent(c, MainActivity.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, show), pi);
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String act = intent == null ? null : intent.getAction();
        boolean boot = act != null && (act.equals(Intent.ACTION_BOOT_COMPLETED) || act.equals(Intent.ACTION_MY_PACKAGE_REPLACED) || act.equals("android.intent.action.LOCKED_BOOT_COMPLETED"));
        if (boot) { scheduleNext(c); return; }
        boolean test = intent.getBooleanExtra("test", false);
        if (!test && !p.getBoolean("on", false)) return;
        String key = test ? intent.getStringExtra("key") : p.getString("nextKey", "asr");
        String voice = test ? intent.getStringExtra("voice") : p.getString("nextVoice", "v1");
        Intent s = new Intent(c, AdhanService.class).putExtra("key", key).putExtra("voice", voice);
        try { ContextCompat.startForegroundService(c, s); } catch (Exception e) { /* background start blocked */ }
        if (!test) scheduleNext(c);
    }
}
