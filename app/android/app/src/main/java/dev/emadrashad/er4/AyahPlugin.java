package dev.emadrashad.er4;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** آية على شاشة القفل: تشغيل/إيقاف/حالة. الآيات نفسها في assets/ayat.txt. */
@CapacitorPlugin(name = "Ayah")
public class AyahPlugin extends Plugin {
    @PluginMethod
    public void start(PluginCall call) {
        Context c = getContext();
        c.getSharedPreferences(AyahService.PREFS, Context.MODE_PRIVATE).edit().putBoolean("on", true).apply();
        try { ContextCompat.startForegroundService(c, new Intent(c, AyahService.class)); } catch (Exception e) { call.reject("start failed"); return; }
        status(call);
    }

    /** كل قد إيه تظهر الآية: بيحفظ الدقايق ويظبط مؤقت الخدمة اللي شغالة حالاً. */
    @PluginMethod
    public void setInterval(PluginCall call) {
        Integer min = call.getInt("minutes");
        int m = min == null ? 10 : min;
        if (m < 0) m = 0; // 0 = مفيش مؤقت لوحده، الإيقاع الموحّد هو اللي بيظهر الآية
        getContext().getSharedPreferences(AyahService.PREFS, Context.MODE_PRIVATE).edit().putInt("autoMin", m).apply();
        AyahService.applyInterval();
        JSObject o = new JSObject();
        o.put("minutes", m);
        call.resolve(o);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Context c = getContext();
        c.getSharedPreferences(AyahService.PREFS, Context.MODE_PRIVATE).edit().putBoolean("on", false).apply();
        try { c.stopService(new Intent(c, AyahService.class)); } catch (Exception e) { /* ignore */ }
        status(call);
    }

    @PluginMethod
    public void status(PluginCall call) {
        SharedPreferences p = getContext().getSharedPreferences(AyahService.PREFS, Context.MODE_PRIVATE);
        JSObject o = new JSObject();
        o.put("on", p.getBoolean("on", false) && p.getBoolean("running", false));
        o.put("index", p.getInt("i", 0));
        o.put("khatmas", p.getInt("khatmas", 0));
        // تقدّم القراءة: آيات النهاردة والإجمالي، وصفحات خلصت من الكارت النهاردة.
        String today = AyahService.cairoDay();
        o.put("read", p.getInt("readN", 0));
        o.put("readDay", today.equals(p.getString("readDayKey", "")) ? p.getInt("readDayN", 0) : 0);
        o.put("pages", p.getInt("pagesN", 0));
        com.getcapacitor.JSArray done = new com.getcapacitor.JSArray();
        for (String x : p.getStringSet("doneat", new java.util.HashSet<String>())) {
            int bar = x.indexOf('|');
            if (bar <= 0) continue;
            if (!today.equals(x.substring(bar + 1))) continue;
            try { done.put(Integer.parseInt(x.substring(0, bar))); } catch (Exception e) { /* skip */ }
        }
        o.put("doneToday", done);
        call.resolve(o);
    }

    /** قسم القرآن علّم صفحة «خلصت»: آياتها تتسجل في عدّاد القراءة مرة واحدة. */
    @PluginMethod
    public void pageDone(PluginCall call) {
        Integer pg = call.getInt("page");
        if (pg == null) { call.reject("no page"); return; }
        AyahService.recordPage(getContext(), pg);
        call.resolve();
    }

    /** ختمة جديدة من قسم القرآن: عدّ الصفحات يبدأ من أول وجديد. */
    /** «ابدأ من آية»: الترتيب بيكمّل من الآية المختارة، من غير ما أي عدّاد يتغيّر. */
    @PluginMethod
    public void seek(PluginCall call) {
        Integer s = call.getInt("surah");
        Integer a = call.getInt("ayah");
        if (s == null || a == null) { call.reject("no surah/ayah"); return; }
        Context c = getContext();
        if (!AyahService.seekAyah(c, s, a)) { call.reject("not found"); return; }
        boolean on = c.getSharedPreferences(AyahService.PREFS, Context.MODE_PRIVATE).getBoolean("on", false);
        if (on) {
            try { ContextCompat.startForegroundService(c, new Intent(c, AyahService.class)); } catch (Exception e) { /* ignore */ }
        }
        call.resolve();
    }

    /** تصفير عدّاد الآيات بس (النهاردة والكل). */
    @PluginMethod
    public void resetCounter(PluginCall call) {
        AyahService.resetAyahCounter(getContext());
        status(call);
    }

    @PluginMethod
    public void khatma(PluginCall call) {
        AyahService.resetCycle(getContext());
        call.resolve();
    }

    @PluginMethod
    public void overlay(PluginCall call) {
        boolean granted;
        try { granted = Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(getContext()); } catch (Exception e) { granted = false; }
        JSObject o = new JSObject();
        o.put("granted", granted);
        call.resolve(o);
    }

    @PluginMethod
    public void openOverlaySettings(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, android.net.Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Exception e) { call.reject("no overlay settings"); }
    }

    @PluginMethod
    public void battery(PluginCall call) {
        boolean ignoring;
        try {
            android.os.PowerManager pm = (android.os.PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
            ignoring = Build.VERSION.SDK_INT < 23 || pm == null || pm.isIgnoringBatteryOptimizations(getContext().getPackageName());
        } catch (Exception e) { ignoring = true; }
        JSObject o = new JSObject();
        o.put("ignoring", ignoring);
        call.resolve(o);
    }

    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, android.net.Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Exception e) { call.reject("no battery settings"); }
    }
}
