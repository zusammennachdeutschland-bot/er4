package dev.emadrashad.er4;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.core.app.NotificationCompat;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * آية قرآن على شاشة القفل بالترتيب (زي برنامج «نختم»): إشعار ثابت بيفضل موجود،
 * وكل مرة الشاشة تولّع بيطلع كارت عايم بالآية الحالية فوق أي تطبيق، ومابيتغيّرش لآية
 * تانية غير لما يدوس «تم القراءة» — فالترتيب مابيقفزش. الآيات في assets/ayat.txt فبيشتغل من غير نت.
 * الخدمة دي هي اللي بتسمع «الشاشة ولّعت» والتطبيق مقفول.
 */
public class AyahService extends Service {
    // قناة الإشعار الثابت: عادية وساكتة (مش بوب أب) عشان البوب أب بقى هو الطبقة العايمة.
    // قناة الإشعار الثابت: ساكتة تمامًا ومش بتظهر في شريط الإشعارات خالص (أهمية NONE).
    // الكارت العايم هو التوصيل الوحيد؛ الإشعار موجود بس لأن أندرويد بيطلب إشعار للخدمة اللي بتفضل شغالة.
    static final String CH = "ayah5";
    // قناة احتياطية عالية بتعمل بوب أب من فوق، بتستخدم بس لو إذن «الظهور فوق التطبيقات» مش متفعّل.
    static final String CH_POP = "ayah4p";
    static final int NID = 8900000;
    static final String PREFS = "er4_ayah";
    static final String ACT_READ = "dev.emadrashad.er4.AYAH_READ";
    static final String ACT_SNOOZE = "dev.emadrashad.er4.AYAH_SNOOZE";
    // «تأجيل» (زرار الساعة): الكارت بيختفي ويرجع تاني بنفس الآية بعد ساعة (الآية بتفضل مكانها في الترتيب).
    static final long SNOOZE_MS = 60 * 60 * 1000L;
    static final String ACT_STOP = "dev.emadrashad.er4.AYAH_STOP";
    // كارت الآية يطلع كل ١٠ دقايق كمان، غير أول ما الشاشة تولّع أو تتفتح.
    static final long AUTO_MS = 10 * 60 * 1000L;
    // الفاصل اللي المستخدم بيختاره من التطبيق (دقايق). ١٠ زي الأول لو مفيش اختيار.
    static volatile AyahService live;

    private List<String[]> ayat = new ArrayList<>();
    // التلاوة: مشغل واحد بس، وأيقونة التشغيل اللي في الكارت الحالي عشان تتغيّر لـ«إيقاف».
    private MediaPlayer mp;
    private ImageView playBtn;
    // رقم صفحة المصحف لكل آية (من assets/ayahpage.txt)، وآيات كل صفحة، وعدد آياتها.
    private static final java.util.Map<String, Integer> pageOf = new java.util.HashMap<>();
    private static final java.util.Map<Integer, java.util.List<String>> pageAyahs = new java.util.HashMap<>();
    private static final int[] pageCount = new int[605];
    private static boolean pagesLoaded = false;
    private BroadcastReceiver screenRx;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private View overlay;
    // الكارت الظاهر دلوقتي (أو في طريقه للظهور). طالما ظاهر مفيش آية تانية بتطلع مكانه.
    private boolean showing = false;
    // حماية من الدوسة المكررة على «تم القراءة» (تعدّي أكتر من آية بضغطة).
    private long lastReadAt = 0;
    // آخر ارتفاع وصله كارت الآية (بالبكسل) — كارت الدعاء بينزل تحته بدل ما يركب عليه.
    static volatile int cardBottomPx = 0;
    // تنقّل يدوي: الكارت يتحدّث مكانه من غير ما يتحرك من بره الشاشة تاني.
    private boolean skipAnim = false;
    // مؤقت كارت الآية كل ١٠ دقايق.
    private Runnable autoShow;
    // مؤقت رجوع الآية المؤجلة.
    private long snoozeUntil = 0;
    private Runnable reShow;

    static String arNum(String s) {
        char[] d = s.toCharArray();
        for (int i = 0; i < d.length; i++) if (d[i] >= '0' && d[i] <= '9') d[i] = (char) ('\u0660' + (d[i] - '0'));
        return new String(d);
    }

    @Override
    public void onCreate() {
        super.onCreate();
        live = this;
        load();
        screenRx = new BroadcastReceiver() {
            @Override
            public void onReceive(Context c, Intent i) {
                String a = i == null ? null : i.getAction();
                if (Intent.ACTION_SCREEN_ON.equals(a)) showCurrent();
                else if (Intent.ACTION_USER_PRESENT.equals(a)) showCurrent(); // فتح القفل
                else if (ACT_READ.equals(a)) markRead();
                else if (ACT_SNOOZE.equals(a)) snooze();
                else if (ACT_STOP.equals(a)) stopSelf();
            }
        };
        IntentFilter f = new IntentFilter();
        f.addAction(Intent.ACTION_SCREEN_ON);
        f.addAction(Intent.ACTION_USER_PRESENT);
        f.addAction(ACT_READ);
        f.addAction(ACT_SNOOZE);
        f.addAction(ACT_STOP);
        try {
            if (Build.VERSION.SDK_INT >= 33) registerReceiver(screenRx, f, Context.RECEIVER_NOT_EXPORTED);
            else registerReceiver(screenRx, f);
        } catch (Exception e) { /* ignore */ }
        scheduleWatchdog();
        scheduleAuto();
    }

    /** الفاصل بالمللي ثانية: من إعداد «كل قد إيه» في التطبيق، والافتراضي ١٠ دقايق. */
    long autoMs() {
        int m = getSharedPreferences(PREFS, Context.MODE_PRIVATE).getInt("autoMin", 0);
        if (m <= 0 || m > 720) return 0L; // 0 = مفيش مؤقت لوحده
        return m * 60 * 1000L;
    }

    /** المستخدم غيّر الفاصل والتطبيق شغال: نعيد جدولة المؤقت على طول. */
    static void applyInterval() {
        AyahService s = live;
        if (s == null) return;
        s.ui.post(new Runnable() {
            @Override public void run() { s.scheduleAuto(); }
        });
    }

    /** كارت الآية كل الفاصل اللي المستخدم اختاره، طول ما الخدمة شغالة، بس والشاشة مفتوحة. */
    private void scheduleAuto() {
        if (autoShow != null) ui.removeCallbacks(autoShow);
        autoShow = new Runnable() {
            @Override public void run() {
                autoShow = null;
                try {
                    android.os.PowerManager pm = (android.os.PowerManager) getSystemService(Context.POWER_SERVICE);
                    if (pm == null || pm.isInteractive()) showCurrent();
                } catch (Exception e) { /* ignore */ }
                scheduleAuto();
            }
        };
        long ms = autoMs();
        if (ms <= 0) return; // الإيقاع الموحّد في التطبيق هو اللي بيظهر الآيات
        ui.postDelayed(autoShow, ms);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String act = intent == null ? null : intent.getAction();
        if (ACT_READ.equals(act)) { markRead(); return START_STICKY; }
        if (ACT_SNOOZE.equals(act)) { snooze(); return START_STICKY; }
        String[] cur = current();
        if (!startFg(cur)) return START_NOT_STICKY;
        // إعادة تشغيل من النظام (بعد ريستارت أو تحديث) من غير ما نزعج ببوب أب.
        if (!AyahBoot.ACT_ENSURE.equals(act)) showPopup(cur);
        return START_STICKY;
    }

    /** يرفع الإشعار الثابت ويعلّم إن الخدمة شغالة. بيرجع false لو أندرويد رفض. */
    private boolean startFg(String[] cur) {
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(NID, build(cur), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            else startForeground(NID, build(cur));
            getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("running", true).apply();
            return true;
        } catch (Throwable t) { stopSelf(); return false; }
    }

    /** شبكة أمان: كل ربع ساعة بنتأكد إن الخدمة لسه شغالة (بعض الموبايلات بتقفلها). */
    private void scheduleWatchdog() {
        try {
            android.app.AlarmManager am = (android.app.AlarmManager) getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
            PendingIntent pi = PendingIntent.getBroadcast(this, 890004, new Intent(this, AyahBoot.class).setAction(AyahBoot.ACT_ENSURE), f);
            am.setInexactRepeating(android.app.AlarmManager.RTC, System.currentTimeMillis() + 15 * 60 * 1000L, 15 * 60 * 1000L, pi);
        } catch (Throwable t) { /* ignore */ }
    }

    private void cancelWatchdog() {
        try {
            android.app.AlarmManager am = (android.app.AlarmManager) getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
            PendingIntent pi = PendingIntent.getBroadcast(this, 890004, new Intent(this, AyahBoot.class).setAction(AyahBoot.ACT_ENSURE), f);
            am.cancel(pi);
        } catch (Throwable t) { /* ignore */ }
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // لو قفل التطبيق من قائمة التطبيقات: نرجّعه بعد لحظة.
        try {
            android.app.AlarmManager am = (android.app.AlarmManager) getSystemService(Context.ALARM_SERVICE);
            int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
            PendingIntent pi = PendingIntent.getBroadcast(this, 890005, new Intent(this, AyahBoot.class).setAction(AyahBoot.ACT_ENSURE), f);
            if (am != null) am.set(android.app.AlarmManager.RTC, System.currentTimeMillis() + 3000L, pi);
        } catch (Throwable t) { /* ignore */ }
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        if (live == this) live = null;
        if (autoShow != null) { ui.removeCallbacks(autoShow); autoShow = null; }
        hidePopup();
        clearSnooze();
        if (!getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("on", false)) cancelWatchdog();
        if (screenRx != null) { try { unregisterReceiver(screenRx); } catch (Exception e) { /* ignore */ } screenRx = null; }
        getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("on", false).putBoolean("running", false).apply();
        try { ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).cancel(NID); } catch (Exception e) { /* ignore */ }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }

    private void load() {
        if (!ayat.isEmpty()) return;
        try {
            BufferedReader r = new BufferedReader(new InputStreamReader(getAssets().open("ayat.txt"), "UTF-8"));
            String line;
            while ((line = r.readLine()) != null) {
                String[] p = line.split("\\|", 4);
                if (p.length == 4 && p[3].length() > 0) ayat.add(p);
            }
            r.close();
        } catch (Exception e) { /* leave empty */ }
        loadPages(AyahService.this);
    }

    private int idx() {
        SharedPreferences p = getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        int i = p.getInt("i", 0);
        return ayat.isEmpty() ? 0 : ((i % ayat.size()) + ayat.size()) % ayat.size();
    }

    /** «تم القراءة»: الكارت يختفي، والآية اللي بعدها تبقى هي الحالية. الترتيب واحد بواحد، مفيش قفز. */
    private void markRead() {
        load();
        if (ayat.isEmpty()) return;
        long now = System.currentTimeMillis();
        if (now - lastReadAt < 1200) return; // نفس الدوسة وصلت مرتين
        lastReadAt = now;
        // نسجّل الآية اللي هو قفلها كـ«مقروءة» قبل ما نقدّم الترتيب.
        recordRead(current());
        hidePopup();
        clearSnooze();
        int next = (idx() + 1) % ayat.size();
        SharedPreferences p = getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (next == 0) {
            // ختمة كاملة بكارت الآية: نبدأ العدّ من أول وجديد.
            p.edit().putInt("khatmas", p.getInt("khatmas", 0) + 1)
                .putStringSet("readkeys", new java.util.HashSet<String>())
                .putStringSet("donekeys", new java.util.HashSet<String>())
                .apply();
        }
        p.edit().putInt("i", next).apply();
        String[] a = ayat.get(next);
        try { ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).notify(NID, build(a)); } catch (Exception e) { /* ignore */ }
    }

    /** يحمّل خريطة الآية ← الصفحة مرة واحدة (من assets/ayahpage.txt). */
    static void loadPages(Context c) {
        if (pagesLoaded) return;
        pagesLoaded = true;
        try {
            BufferedReader pr = new BufferedReader(new InputStreamReader(c.getAssets().open("ayahpage.txt"), "UTF-8"));
            String line;
            while ((line = pr.readLine()) != null) {
                String[] q = line.split("\\|");
                if (q.length < 3) continue;
                try {
                    int pg = Integer.parseInt(q[2].trim());
                    if (pg < 1 || pg > 604) continue;
                    String key = q[0] + ":" + q[1];
                    pageOf.put(key, pg);
                    pageCount[pg]++;
                    java.util.List<String> list = pageAyahs.get(pg);
                    if (list == null) { list = new java.util.ArrayList<>(); pageAyahs.put(pg, list); }
                    list.add(key);
                } catch (Exception e) { /* skip */ }
            }
            pr.close();
        } catch (Exception e) { /* leave empty */ }
    }

    /** صفحة اتقريت من قسم القرآن: آياتها اللي لسه ماتسجلتش بتتسجل، من غير ما تتعد مرتين. */
    static void recordPage(Context c, int page) {
        if (page < 1 || page > 604) return;
        loadPages(c);
        java.util.List<String> keys = pageAyahs.get(page);
        if (keys == null || keys.isEmpty()) return;
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        java.util.Set<String> readKeys = new java.util.HashSet<>(p.getStringSet("readkeys", new java.util.HashSet<String>()));
        String today = cairoDay();
        int readDayN = today.equals(p.getString("readDayKey", "")) ? p.getInt("readDayN", 0) : 0;
        int add = 0;
        for (String k : keys) if (readKeys.add(k)) add++;
        SharedPreferences.Editor e = p.edit();
        e.putStringSet("readkeys", readKeys)
            .putString("readDayKey", today)
            .putInt("readDayN", readDayN + add);
        if (add > 0) e.putInt("readN", p.getInt("readN", 0) + add);
        java.util.Set<String> done = new java.util.HashSet<>(p.getStringSet("donekeys", new java.util.HashSet<String>()));
        if (done.add(String.valueOf(page))) {
            java.util.Set<String> at = new java.util.HashSet<>(p.getStringSet("doneat", new java.util.HashSet<String>()));
            at.add(page + "|" + today);
            e.putStringSet("donekeys", done).putStringSet("doneat", at).putInt("pagesN", p.getInt("pagesN", 0) + 1);
        }
        e.apply();
    }

    /** تصفير عدّاد الآيات بس: عدّاد النهاردة وعدّاد الكل. الصفحات والختمات والمتابعة مابيتلمسوش. */
    static void resetAyahCounter(Context c) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putInt("readN", 0)
            .putInt("readDayN", 0)
            .putString("readDayKey", cairoDay())
            .putStringSet("readkeys", new java.util.HashSet<String>())
            .apply();
    }

    /** يبدأ من آية معيّنة (سورة/آية): الترتيب بيكمّل منها واحدة واحدة. مابيلمسش أي عدّاد. */
    static boolean seekAyah(Context c, int surah, int ayah) {
        try {
            BufferedReader r = new BufferedReader(new InputStreamReader(c.getAssets().open("ayat.txt"), "UTF-8"));
            String line;
            int i = 0;
            boolean found = false;
            while ((line = r.readLine()) != null) {
                String[] p = line.split("\\|", 4);
                if (p.length < 4 || p[3].length() == 0) continue;
                if (!found) {
                    try {
                        if (Integer.parseInt(p[0].trim()) == surah && Integer.parseInt(p[1].trim()) == ayah) found = true;
                    } catch (Exception e) { /* ignore */ }
                }
                if (!found) i++;
            }
            r.close();
            if (!found) return false;
            c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putInt("i", i).apply();
            return true;
        } catch (Exception e) { return false; }
    }

    /** ختمة جديدة: نبدأ عدّ الصفحات من أول وجديد (العدّادات الكلية مابتتصفّرش). */
    static void resetCycle(Context c) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putStringSet("readkeys", new java.util.HashSet<String>())
            .putStringSet("donekeys", new java.util.HashSet<String>())
            .apply();
    }

    /** يوم القاهرة بصيغة 2026-12-03 — العدّ اليومي بيتصفّر معاه. */
    static String cairoDay() {
        java.util.Calendar c = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("Africa/Cairo"));
        return String.format(java.util.Locale.US, "%04d-%02d-%02d",
            c.get(java.util.Calendar.YEAR), c.get(java.util.Calendar.MONTH) + 1, c.get(java.util.Calendar.DAY_OF_MONTH));
    }

    /** يسجّل آية اتقريت من الكارت: عدّاد آيات (النهاردة والإجمالي) + تقدّم الصفحة، ولما الصفحة تخلص تتحسب. */
    private void recordRead(String[] a) {
        if (a == null || a[0] == null || a[1] == null || a[3] == null || a[3].length() == 0) return;
        String key = a[0] + ":" + a[1];
        SharedPreferences p = getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        java.util.Set<String> readKeys = new java.util.HashSet<>(p.getStringSet("readkeys", new java.util.HashSet<String>()));
        boolean fresh = readKeys.add(key);
        String today = cairoDay();
        int readDayN = today.equals(p.getString("readDayKey", "")) ? p.getInt("readDayN", 0) : 0;
        SharedPreferences.Editor e = p.edit();
        if (fresh) {
            e.putInt("readN", p.getInt("readN", 0) + 1);
            readDayN++;
        }
        e.putStringSet("readkeys", readKeys).putInt("readDayN", readDayN).putString("readDayKey", today);

        Integer pg = pageOf.get(key);
        if (pg != null && pg > 0 && pg <= 604 && pageCount[pg] > 0) {
            int onPage = 0;
            for (String k : readKeys) {
                Integer q = pageOf.get(k);
                if (q != null && q.intValue() == pg.intValue()) onPage++;
            }
            if (onPage >= pageCount[pg]) {
                java.util.Set<String> done = new java.util.HashSet<>(p.getStringSet("donekeys", new java.util.HashSet<String>()));
                if (done.add(String.valueOf(pg))) {
                    java.util.Set<String> at = new java.util.HashSet<>(p.getStringSet("doneat", new java.util.HashSet<String>()));
                    at.add(pg + "|" + today);
                    e.putStringSet("donekeys", done).putStringSet("doneat", at).putInt("pagesN", p.getInt("pagesN", 0) + 1);
                }
            }
        }
        e.apply();
    }

    /** أول ما الشاشة تولّع: كارت الآية الحالية. لو الكارت ظاهر أصلاً منلمسوش. */
    private void showCurrent() {
        showPopup(current());
    }

    private String[] current() {
        load();
        if (ayat.isEmpty()) return new String[] { "", "", "", "" };
        return ayat.get(idx());
    }

    private boolean canOverlay() {
        if (Build.VERSION.SDK_INT < 23) return true;
        try { return Settings.canDrawOverlays(this); } catch (Exception e) { return false; }
    }

    /** نافذة الظهور اللي اختارها من إعدادات العبادة (نفس نافذة كارت الذكر). */
    private boolean inWindow() {
        try {
            android.content.SharedPreferences p = getSharedPreferences(DuaAlarm.PREFS, Context.MODE_PRIVATE);
            int from = p.getInt("winFrom", 420), to = p.getInt("winTo", 1380);
            if (from == to) return true;
            java.util.Calendar c = java.util.Calendar.getInstance();
            int m = c.get(java.util.Calendar.HOUR_OF_DAY) * 60 + c.get(java.util.Calendar.MINUTE);
            return DuaAlarm.insideWindow(m, from, to);
        } catch (Exception e) { return true; }
    }

    /** الكارت العايم: بيطلع فوق أي تطبيق أول ما الشاشة تولّع، وبيقعد لحد ما يدوس «تم القراءة». */
    private void showPopup(final String[] a) {
        if (a == null || a[3] == null || a[3].length() == 0) return;
        if (!inWindow()) return; // بره نافذة الظهور: مفيش كارت آية
        if (!canOverlay()) return;
        if (System.currentTimeMillis() < snoozeUntil) return;
        if (showing) return;
        showing = true;
        ui.post(new Runnable() {
            @Override
            public void run() {
                try {
                    removeOverlay();
                    final WindowManager wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
                    if (wm == null) { showing = false; return; }
                    float d = getResources().getDisplayMetrics().density;
                    int screenW = getResources().getDisplayMetrics().widthPixels;

                    LinearLayout card = new LinearLayout(AyahService.this);
                    card.setOrientation(LinearLayout.VERTICAL);
                    card.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
                    GradientDrawable bg = new GradientDrawable();
                    bg.setColor(0xF210243A);
                    bg.setCornerRadius(20 * d);
                    bg.setStroke(Math.max(1, (int) (1 * d)), 0x33FFFFFF);
                    card.setBackground(bg);
                    card.setPadding((int) (18 * d), (int) (14 * d), (int) (18 * d), (int) (16 * d));
                    card.setElevation(14 * d);

                    TextView head = new TextView(AyahService.this);
                    head.setText("\uFD3F " + a[2] + " \u00B7 " + arNum(a[1]) + " \uFD3E");
                    head.setTextColor(0xFF9FC3E8);
                    head.setTextSize(14); // نفس حجم هيدر كارت الدعاء (الصفر العربي نقطة صغيرة)
                    head.setGravity(Gravity.END);

                    // الآية اللي قبلها واللي بعدها كسياق، أصغر وأبها من الآية الحالية. مفيش أي زرار عليهم ومابيغيّروش الترتيب.
                    int curIdx = idx();
                    TextView prevTv = sideAyah(curIdx - 1, d, screenW, -1);
                    TextView nextTv = sideAyah(curIdx + 1, d, screenW, +1);

                    TextView body = new TextView(AyahService.this);
                    body.setText(a[3]);
                    body.setTextColor(0xFFFFFFFF);
                    body.setTextSize(16);
                    body.setLineSpacing(5 * d, 1f);
                    body.setGravity(Gravity.END);
                    body.setMaxWidth(Math.max((int) (180 * d), screenW - (int) (56 * d)));

                    // «تم القراءة» (علامة صح) تقدّم للآية اللي بعدها، و«تأجيل» (ساعة) ترجّع نفس الآية بعد ساعة.
                    LinearLayout row = new LinearLayout(AyahService.this);
                    row.setOrientation(LinearLayout.HORIZONTAL);
                    row.setGravity(Gravity.END);
                    row.setPadding(0, (int) (12 * d), 0, 0);

                    final ImageView play = iconChip(R.drawable.ic_chip_play, "اسمع الآية", d, 0xFFF4C97A);
                    GradientDrawable pbg = new GradientDrawable();
                    pbg.setColor(0x33F4C97A);
                    pbg.setCornerRadius(14 * d);
                    play.setBackground(pbg);
                    playBtn = play;
                    play.setOnClickListener(new View.OnClickListener() {
                        @Override public void onClick(View v) { toggleAudio(a, play); }
                    });
                    View done = iconChip(R.drawable.ic_chip_check, "تم القراءة", d, 0xFFFFFFFF);
                    View later = iconChip(R.drawable.ic_chip_clock, "تأجيل", d, 0xFF9FC3E8);
                    // سهمين صغيرين للتنقّل اليدوي: ▲ للآية اللي فوق، ▼ للآية اللي تحت. مابيسجّلوش قراءة.
                    TextView up = chip("\u25B2", d, 0xFF9FC3E8);
                    TextView down = chip("\u25BC", d, 0xFF9FC3E8);
                    up.setOnClickListener(new View.OnClickListener() {
                        @Override public void onClick(View v) { step(-1); }
                    });
                    down.setOnClickListener(new View.OnClickListener() {
                        @Override public void onClick(View v) { step(+1); }
                    });
                    done.setOnClickListener(new View.OnClickListener() {
                        @Override public void onClick(View v) { markRead(); }
                    });
                    later.setOnClickListener(new View.OnClickListener() {
                        @Override public void onClick(View v) { snooze(); }
                    });
                    row.addView(play);
                    row.addView(done);
                    row.addView(later);
                    row.addView(up);
                    row.addView(down);

                    card.addView(head);
                    if (prevTv != null) card.addView(prevTv);
                    card.addView(body);
                    if (nextTv != null) card.addView(nextTv);
                    card.addView(row);

                    int type = Build.VERSION.SDK_INT >= 26
                        ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                        : WindowManager.LayoutParams.TYPE_PHONE;
                    WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                        WindowManager.LayoutParams.WRAP_CONTENT,
                        WindowManager.LayoutParams.WRAP_CONTENT,
                        type,
                        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                            | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
                        PixelFormat.TRANSLUCENT);
                    lp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
                    lp.y = (int) (72 * d);

                    card.setMinimumWidth((int) (220 * d));
                    card.setAlpha(skipAnim ? 1f : 0f);
                    card.setTranslationX(skipAnim ? 0f : screenW * 0.45f);
                    wm.addView(card, lp);
                    overlay = card;
                    card.post(new Runnable() {
                        @Override public void run() {
                            try { cardBottomPx = lp.y + card.getHeight(); } catch (Exception e) { cardBottomPx = 0; }
                        }
                    });
                    if (!skipAnim) card.animate().alpha(1f).translationX(0f).setDuration(260).start();
                    skipAnim = false;
                } catch (Exception e) {
                    showing = false; // مش مسموح أو حصل خطأ: الإشعار الاحتياطي هو اللي بيظهر
                }
            }
        });
    }

    /** آية السياق (اللي قبل أو اللي بعد): نص أصغر وباهت، سطرين بالكتير، والدوسة عليها تنقل الكارت عليها. */
    private TextView sideAyah(int i, float d, int screenW, final int delta) {
        int n = ayat.size();
        if (n == 0) return null;
        String[] a = ayat.get(((i % n) + n) % n);
        if (a == null || a[3] == null || a[3].length() == 0) return null;
        TextView t = new TextView(this);
        t.setText(a[3]);
        t.setTextColor(0x73BFD3E8);
        t.setTextSize(12.5f);
        t.setMaxLines(2);
        t.setEllipsize(TextUtils.TruncateAt.END);
        t.setGravity(Gravity.END);
        t.setLineSpacing(3 * d, 1f);
        t.setPadding(0, (int) (9 * d), 0, (int) (9 * d));
        t.setMaxWidth(Math.max((int) (180 * d), screenW - (int) (56 * d)));
        // الدوسة على سطر السياق تنقل الكارت على الآية دي (من غير ما تتسجّل قراءة).
        t.setClickable(true);
        t.setFocusable(true);
        t.setBackground(new android.graphics.drawable.RippleDrawable(
            android.content.res.ColorStateList.valueOf(0x33BFD3E8), null, null));
        t.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { step(delta); }
        });
        return t;
    }

    /**
     * تنقّل يدوي بين الآيات: الكارت يمشي على اللي قبلها أو اللي بعدها ويفضل يمشي من هناك.
     * مابيسجّلش أي قراءة ومابيزوّدش أي عدّاد — العدّاد بيمشي بس بـ«تم القراءة».
     */
    private void step(int delta) {
        load();
        if (ayat.isEmpty()) return;
        int n = ayat.size();
        int next = ((idx() + delta) % n + n) % n;
        getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putInt("i", next).apply();
        hidePopup();
        clearSnooze();
        skipAnim = true;
        String[] a = ayat.get(next);
        try { ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).notify(NID, build(a)); } catch (Exception e) { /* ignore */ }
        showPopup(a);
    }

    /** زر في الكارت: نص بس، خلفية خفيفة، وحواف مدورة. */
    private TextView chip(String label, float d, int color) {
        TextView t = new TextView(this);
        t.setText(label);
        t.setTextColor(color);
        t.setTextSize(13);
        t.setTypeface(null, android.graphics.Typeface.BOLD);
        t.setGravity(Gravity.CENTER);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0x1FFFFFFF);
        bg.setCornerRadius(14 * d);
        t.setBackground(bg);
        t.setPadding((int) (14 * d), (int) (7 * d), (int) (14 * d), (int) (7 * d));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.setMarginStart((int) (8 * d));
        t.setLayoutParams(lp);
        t.setClickable(true);
        return t;
    }

    /** زرار أيقونة في الكارت (صح / ساعة): نفس شكل ومساحة الزرار النصي، بس أيقونة بدل الكلام. */
    private ImageView iconChip(int resId, String label, float d, int color) {
        ImageView t = new ImageView(this);
        t.setContentDescription(label);
        t.setImageResource(resId);
        t.setColorFilter(color);
        t.setScaleType(ImageView.ScaleType.FIT_CENTER);
        t.setPadding((int) (11 * d), (int) (7 * d), (int) (11 * d), (int) (7 * d));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0x1FFFFFFF);
        bg.setCornerRadius(14 * d);
        t.setBackground(bg);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            (int) (44 * d), (int) (36 * d));
        lp.setMarginStart((int) (8 * d));
        t.setLayoutParams(lp);
        t.setClickable(true);
        return t;
    }

    /** يوقف التلاوة ويرجّع أيقونة التشغيل لشكلها. */
    private void stopAudio() {
        try {
            if (mp != null) { if (mp.isPlaying()) mp.stop(); mp.release(); }
        } catch (Exception e) { /* ignore */ }
        mp = null;
        if (playBtn != null) {
            playBtn.setImageResource(R.drawable.ic_chip_play);
            playBtn.setContentDescription("اسمع الآية");
        }
    }

    private static String pad3(int v) { return String.format(Locale.US, "%03d", v); }

    /** تشغيل/إيقاف تلاوة الآية الحالية. الصوت بيتجاب آية بآية من verses.quran.com (مشاري العفاسي)، فكل آية ليها ملفها. */
    private void toggleAudio(final String[] a, final ImageView btn) {
        if (mp != null) { stopAudio(); return; }
        int sura, aya;
        try { sura = Integer.parseInt(a[0].trim()); aya = Integer.parseInt(a[1].trim()); } catch (Exception e) { return; }
        String url = "https://verses.quran.com/Alafasy/mp3/" + pad3(sura) + pad3(aya) + ".mp3";
        try {
            MediaPlayer p = new MediaPlayer();
            p.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build());
            p.setDataSource(url);
            p.setOnPreparedListener(new MediaPlayer.OnPreparedListener() {
                @Override public void onPrepared(MediaPlayer m) { try { m.start(); } catch (Exception e) { stopAudio(); } }
            });
            p.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
                @Override public void onCompletion(MediaPlayer m) { stopAudio(); }
            });
            p.setOnErrorListener(new MediaPlayer.OnErrorListener() {
                @Override public boolean onError(MediaPlayer m, int what, int extra) { stopAudio(); return true; }
            });
            p.prepareAsync();
            mp = p;
            playBtn = btn;
            btn.setImageResource(R.drawable.ic_chip_stop);
            btn.setContentDescription("وقف التلاوة");
        } catch (Exception e) { stopAudio(); }
    }

    /** «تأجيل»: الكارت يختفي ويرجع بنفس الآية بعد SNOOZE_MS (ساعة). مفيش آية تانية تظهر في الوقت ده. */
    private void snooze() {
        hidePopup();
        snoozeUntil = System.currentTimeMillis() + SNOOZE_MS;
        if (reShow != null) ui.removeCallbacks(reShow);
        reShow = new Runnable() {
            @Override public void run() {
                reShow = null;
                snoozeUntil = 0;
                // لو الشاشة مقفولة: منعرضهاش، وأول ما تولّع الآية تطلع عادي.
                try {
                    android.os.PowerManager pm = (android.os.PowerManager) getSystemService(Context.POWER_SERVICE);
                    if (pm != null && !pm.isInteractive()) return;
                } catch (Exception e) { /* ignore */ }
                showPopup(current());
            }
        };
        ui.postDelayed(reShow, SNOOZE_MS);
    }

    /** يلغي أي تأجيل شغال (لما الآية تتقرا). */
    private void clearSnooze() {
        snoozeUntil = 0;
        if (reShow != null) { ui.removeCallbacks(reShow); reShow = null; }
    }

    /** يشيل الكارت من الشاشة (من غير ما يغيّر الآية الحالية). */
    private void removeOverlay() {
        cardBottomPx = 0;
        stopAudio();
        final View v = overlay;
        overlay = null;
        if (v == null) return;
        try {
            WindowManager wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
            if (wm != null) wm.removeViewImmediate(v);
        } catch (Exception e) { /* ignore */ }
    }

    private void hidePopup() {
        showing = false;
        removeOverlay();
    }

    private Notification build(String[] a) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        String chId = canOverlay() ? CH : CH_POP;
        if (Build.VERSION.SDK_INT >= 26) {
            // القنوات القديمة بتتشال: أندرويد مش بيسمح بتغيير أهمية قناة موجودة.
            for (String old : new String[] { "ayah", "ayah2", "ayah3", "ayah4" }) {
                try { if (nm.getNotificationChannel(old) != null) nm.deleteNotificationChannel(old); } catch (Exception e) { /* ignore */ }
            }
            if (nm.getNotificationChannel(CH) == null) {
                // IMPORTANCE_NONE = الإشعار مابيظهرش في الشريط ولا على شاشة القفل. الكارت لوحده اللي بيظهر.
                NotificationChannel ch = new NotificationChannel(CH, "تشغيل خدمة الآية", NotificationManager.IMPORTANCE_NONE);
                ch.setShowBadge(false);
                ch.setSound(null, null);
                ch.enableVibration(false);
                ch.setLockscreenVisibility(Notification.VISIBILITY_SECRET);
                nm.createNotificationChannel(ch);
            }
            if (nm.getNotificationChannel(CH_POP) == null) {
                // احتياطي: أهمية عالية + صوت ساكت + اهتزازة ١ مللي ثانية = بوب أب من غير إزعاج.
                NotificationChannel ch = new NotificationChannel(CH_POP, "آية على شاشة القفل (بوب أب)", NotificationManager.IMPORTANCE_HIGH);
                ch.setShowBadge(false);
                try {
                    android.net.Uri snd = android.net.Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.ayah_silent);
                    ch.setSound(snd, new android.media.AudioAttributes.Builder()
                        .setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION)
                        .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build());
                } catch (Exception e) { /* ignore */ }
                ch.enableVibration(true);
                ch.setVibrationPattern(new long[] { 0, 1 });
                ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                nm.createNotificationChannel(ch);
            }
        }
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent tap = PendingIntent.getActivity(this, 890001, new Intent(this, MainActivity.class), f);
        PendingIntent read = PendingIntent.getBroadcast(this, 890002, new Intent(this, AyahAction.class).setAction(ACT_READ), f);
        PendingIntent later = PendingIntent.getBroadcast(this, 890006, new Intent(this, AyahAction.class).setAction(ACT_SNOOZE), f);
        PendingIntent stop = PendingIntent.getBroadcast(this, 890003, new Intent(this, AyahAction.class).setAction(ACT_STOP), f);
        int icon = getResources().getIdentifier("ic_stat_notify", "drawable", getPackageName());
        String title = a[2] != null && a[2].length() > 0 ? "\uFD3F" + a[2] + " \u00B7 " + arNum(a[1]) + "\uFD3E" : "\uFD3F آية \uFD3E";
        String body = a[3] == null || a[3].length() == 0 ? "استنى شوية…" : a[3];
        return new NotificationCompat.Builder(this, chId)
            .setSmallIcon(icon != 0 ? icon : android.R.drawable.ic_dialog_info)
            .setLargeIcon(android.graphics.BitmapFactory.decodeResource(getResources(), R.mipmap.ic_launcher))
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(CH_POP.equals(chId) ? NotificationCompat.PRIORITY_HIGH : NotificationCompat.PRIORITY_DEFAULT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setOnlyAlertOnce(!CH_POP.equals(chId))
            .setShowWhen(false)
            .setContentIntent(tap)
            .addAction(0, "تم القراءة", read)
            .addAction(0, "تأجيل", later)
            .addAction(0, "وقف", stop)
            .build();
    }
}
