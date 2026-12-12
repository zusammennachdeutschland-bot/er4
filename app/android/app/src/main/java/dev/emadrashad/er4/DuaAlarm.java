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
import java.util.Calendar;

public class DuaAlarm extends BroadcastReceiver {
    static final String PREFS = "er4_dua";
    static final long SLOT = 5 * 60 * 1000L;   // الافتراضي؛ الإعداد بيغيّره (٥/١٠/١٥ دقيقة)
    static final int[] SLOTS = { 5, 10, 15, 30 };

    /** الفاصل اللي اختاره من الإعدادات، ولو مش واحد من التلاتة بنرجع للافتراضي. */
    static long slot(SharedPreferences p) {
        int m = p.getInt("min", 10);
        for (int v : SLOTS) if (v == m) return v * 60 * 1000L;
        return SLOT;
    }
    static final String CH = "dua_alarm";

    static PendingIntent fire(Context c) {
        Intent i = new Intent(c, DuaAlarm.class).setAction("dev.emadrashad.er4.DUA_FIRE");
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getBroadcast(c, 880001, i, f);
    }

    /** دقايق اليوم لوقت معيّن. */
    static int minuteOf(long ms) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(ms);
        return c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE);
    }

    /** جوه النافذة اللي اختارها؟ (from == to معناها طول اليوم، ولو from بعد to النافذة بتعدّي نص الليل). */
    static boolean insideWindow(int mins, int from, int to) {
        if (from == to) return true;
        return from < to ? (mins >= from && mins < to) : (mins >= from || mins < to);
    }

    /** أول بداية نافذة بعد الوقت ده (النهاردة لو لسه جاية، وإلا بكرة). */
    static long windowStart(long ms, int from) {
        Calendar s = Calendar.getInstance();
        s.setTimeInMillis(ms);
        s.set(Calendar.HOUR_OF_DAY, from / 60);
        s.set(Calendar.MINUTE, from % 60);
        s.set(Calendar.SECOND, 0);
        s.set(Calendar.MILLISECOND, 0);
        if (s.getTimeInMillis() <= ms) s.add(Calendar.DAY_OF_MONTH, 1);
        return s.getTimeInMillis();
    }

    /** أقرب سلوت جوه نافذة المستخدم. بره النافذة بنقفّل على أول سلوت جواها بدل ما نطنّش. */
    static long nextSlot(Context c, long now, long slot) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        int from = p.getInt("winFrom", 420), to = p.getInt("winTo", 1380); // ٠٧:٠٠ - ٢٣:٠٠ زي الأول
        long t = ((now + 20000) / slot + 1) * slot;
        for (int i = 0; i < 4; i++) {
            if (insideWindow(minuteOf(t), from, to)) return t;
            long st = windowStart(t, from);
            t = ((st + 20000) / slot + 1) * slot;
        }
        return t;
    }

    static void scheduleNext(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (!p.getBoolean("on", false)) return;
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        long t = nextSlot(c, System.currentTimeMillis(), slot(p));
        Intent open = new Intent(c, MainActivity.class);
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent show = PendingIntent.getActivity(c, 880002, open, f);
        // setAlarmClock بيحتاج إذن المنبهات الدقيقة؛ لو مش متاح بنكمل بمنبه عادي بدل ما الكارت يقف ساكت.
        try { am.setAlarmClock(new AlarmManager.AlarmClockInfo(t, show), fire(c)); } catch (Exception e) {
            try {
                if (Build.VERSION.SDK_INT >= 23) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, fire(c));
                else am.setExact(AlarmManager.RTC_WAKEUP, t, fire(c));
            } catch (Exception e2) { am.set(AlarmManager.RTC_WAKEUP, t, fire(c)); }
        }
        p.edit().putLong("next", t).apply();
    }

    static void cancel(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        am.cancel(fire(c));
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (!p.getBoolean("on", false)) return;
        String act = intent == null ? null : intent.getAction();
        boolean boot = act != null && (act.equals(Intent.ACTION_BOOT_COMPLETED) || act.equals(Intent.ACTION_MY_PACKAGE_REPLACED) || act.equals("android.intent.action.LOCKED_BOOT_COMPLETED"));
        if (!boot) {
            if (Quiet.isOn(c)) { scheduleNext(c); return; }   // وضع الهدوء: مفيش كارت دعاء
            int wf = p.getInt("winFrom", 420), wt = p.getInt("winTo", 1380);
            if (!insideWindow(minuteOf(System.currentTimeMillis()), wf, wt)) { scheduleNext(c); return; } // بره النافذة: مفيش حاجة على الشاشة
            long now = System.currentTimeMillis();
            String[] duas = p.getString("duas", "").split("\u0001");
            String[] srcs = p.getString("srcs", "").split("\u0001");
            // كروت الذكر بتتبدل بذكر الصباح أو المساء حسب النافذة (الصباح من الفجر للعصر، والمساء من العصر للفجر).
            String[] show = duas;
            long slotMs = slot(p);
            int slot = (int) Math.round(now / (double) slotMs);
            int fajr = p.getInt("fajr", -1), asr = p.getInt("asr", -1);
            if (fajr >= 0 && asr >= 0 && p.getString("duas", "").indexOf('\u0002') >= 0) {
                java.util.Calendar cal = java.util.Calendar.getInstance();
                int mins = cal.get(java.util.Calendar.HOUR_OF_DAY) * 60 + cal.get(java.util.Calendar.MINUTE);
                String[] adh = p.getString(mins >= fajr && mins < asr ? "madh" : "eadh", "").split("\u0001");
                boolean have = adh.length > 0 && adh[0].length() > 0;
                show = duas.clone();
                for (int k = 0; k < show.length; k++) {
                    if (show[k].indexOf('\u0002') < 0) continue;
                    show[k] = have ? adh[((slot + k) / 2) % adh.length] : show[k].substring(1);
                }
            }
            if (duas.length > 0 && duas[0].length() > 0) {
                int idx = (int) (Math.round(now / (double) slotMs) % show.length);
                // الدعاء اللي اتقفل بالدوسة على الكارت مابيرجعش تاني النهاردة؛ بندور على أول واحد لسه مفتوح.
                java.util.Set<String> doneToday = doneToday(p);
                for (int k = 0; k < show.length; k++) {
                    int cand = (idx + k) % duas.length;
                    if (!doneToday.contains(show[cand])) { idx = cand; break; }
                }
                if (doneToday.contains(show[idx])) { scheduleNext(c); return; } // كل أدعية النهاردة اتقفلت: مفيش كارت ومفيش إشعار
                String src = srcs.length > idx ? srcs[idx] : "";
                // الكارت العايم هو التوصيل الوحيد للدعاء: مفيش إشعار معاه.
                // الإشعار بيفضل بس لو إذن الظهور فوق التطبيقات مقفول (ساعتها الكارت مستحيل، فمتبقاش دعوة ضايعة في صمت).
                // والشاشة مقفولة: مفيش كارت ومفيش إشعار — الدعاء بيدور بالوقت، فمش بيتفوّت ترتيب.
                boolean cardOk = DuaOverlay.canShow(c);
                boolean awake = true;
                try {
                    android.os.PowerManager pm = (android.os.PowerManager) c.getSystemService(Context.POWER_SERVICE);
                    awake = pm == null || pm.isInteractive();
                } catch (Exception e) { /* ignore */ }
                // التسجيل بيتحط على الكارت نفسه، ومابيتشغّلش غير لما يدوس زرار التشغيل — مفيش صوت بيطلع لوحده.
                String[] voices = p.getString("voices", "").split("\u0001");
                String clip = voices.length > idx ? voices[idx] : "";
                // كارت الذكر بياخد صوت الذكر اللي ظاهر عليه (نفس تبديل النص بالوقت)، ولو مفيش تسجيل ليه بيسكت.
                String[] cards = p.getString("duas", "").split("\u0001");
                if (fajr >= 0 && asr >= 0 && cards.length > idx && cards[idx].indexOf('\u0002') >= 0) {
                    java.util.Calendar cal2 = java.util.Calendar.getInstance();
                    int mins2 = cal2.get(java.util.Calendar.HOUR_OF_DAY) * 60 + cal2.get(java.util.Calendar.MINUTE);
                    String[] adhv = p.getString(mins2 >= fajr && mins2 < asr ? "madhv" : "eadhv", "").split("\u0001");
                    clip = (adhv.length > 0 && adhv[0].length() > 0) ? adhv[((slot + idx) / 2) % adhv.length] : "";
                }
                if (cardOk) {
                    if (awake) DuaOverlay.show(c, show[idx], src, clip);
                } else {
                    post(c, show[idx], now, src);
                }
                p.edit().putInt("fired", p.getInt("fired", 0) + 1).apply();
            }
        }
        scheduleNext(c);
    }

    /** أدعية اتقفلت بالدوسة على الكارت النهاردة (بترجع تاني بكرة). */
    static java.util.Set<String> doneToday(SharedPreferences p) {
        String today = AyahService.cairoDay();
        if (!today.equals(p.getString("doneday", ""))) return new java.util.HashSet<>();
        return new java.util.HashSet<>(p.getStringSet("donetoday", new java.util.HashSet<String>()));
    }

    /** الدوسة على كارت الدعاء: يتقفل خلاص وميرجعش تاني النهاردة. */
    static void markDismissed(Context c, String text) {
        if (text == null || text.length() == 0) return;
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String today = AyahService.cairoDay();
        java.util.Set<String> done = doneToday(p);
        done.add(text);
        p.edit().putString("doneday", today).putStringSet("donetoday", done)
            .putInt("read", p.getInt("read", 0) + 1).apply();
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(8800000);
        } catch (Exception e) { /* ignore */ }
    }

    static void post(Context c, String text, long now) { post(c, text, now, ""); }

    static void post(Context c, String text, long now, String src) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotifChannels.ensure(c);
        String chId = NotifChannels.isVoiceClip(src) ? NotifChannels.VOICE : NotifChannels.DUA;
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent tap = PendingIntent.getActivity(c, 880003, new Intent(c, MainActivity.class), f);
        int icon = c.getResources().getIdentifier("ic_stat_notify", "drawable", c.getPackageName());
        int id = 8800000; // إشعار واحد ثابت: كل دعا جديد بيستبدل اللي قبله، ومش بيتشال غير لما يدوس «صح».
        // زرارين على الإشعار نفسه: «صح» يقفله، و«بعد ١٠ دقايق» يأجّله.
        PendingIntent done = PendingIntent.getBroadcast(c, 881000 + id,
            new Intent(c, DuaAction.class).setAction(DuaAction.DONE).putExtra("id", id), f);
        PendingIntent later = PendingIntent.getBroadcast(c, 882000 + id,
            new Intent(c, DuaAction.class).setAction(DuaAction.SNOOZE).putExtra("id", id).putExtra("text", text).putExtra("src", src), f);
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, chId)
            .setSmallIcon(icon != 0 ? icon : android.R.drawable.ic_dialog_info)
            .setContentTitle("🤍 دعاء")
            .setContentText(text)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(false)
            .setOngoing(true)
            .setContentIntent(tap)
            .setWhen(now)
            .addAction(0, "✅ صح", done)
            .addAction(0, "⏰ بعد ١٠ دقايق", later);
        try {
            String title = "دعاء";
            b.setCustomContentView(NotifCard.build(c, title, text, now));
            b.setCustomBigContentView(NotifCard.big(c, title, text, now));
        } catch (Exception e) { /* لو الـ RemoteViews فشلت، بنرجع للكارت الافتراضي */ }
        try { nm.notify(id, b.build()); } catch (SecurityException e) { /* notification permission off */ }
    }
}
