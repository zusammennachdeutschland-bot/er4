package dev.emadrashad.er4;

import android.content.Context;
import android.content.SharedPreferences;

import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * كارت أذكار الصباح/المساء العايم: الويب بيبعت نصوص الأذكار ومواعيد الفجر والعصر،
 * والكارت بيتفتح لوحده في الميعاد وبيفضل لحد ما عماد يدوس عليه.
 */
@CapacitorPlugin(name = "Adhkar")
public class AdhkarPlugin extends Plugin {
    private static String pendingSet = null;
    private static int pendingAt = 0;

    static void setPending(String set, int at) {
        pendingSet = set;
        pendingAt = at;
    }

    /** حالة الإذن: الشاشة العائمة والإشعارات والمنبه الدقيق، عشان التطبيق يقول له ناقص إيه. */
    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        boolean overlay = true;
        if (Build.VERSION.SDK_INT >= 23) overlay = android.provider.Settings.canDrawOverlays(getContext());
        boolean notif = true;
        if (Build.VERSION.SDK_INT >= 33) notif = getContext().checkSelfPermission("android.permission.POST_NOTIFICATIONS") == android.content.pm.PackageManager.PERMISSION_GRANTED;
        boolean exact = true;
        if (Build.VERSION.SDK_INT >= 31) { android.app.AlarmManager am = (android.app.AlarmManager) getContext().getSystemService(android.content.Context.ALARM_SERVICE); exact = am != null && am.canScheduleExactAlarms(); }
        r.put("overlay", overlay);
        r.put("notif", notif);
        r.put("exact", exact);
        call.resolve(r);
    }

    /** زرار التجربة: بيطلع الشريط فوراً، وبيرجع لو الإذن ناقص بدل ما يفشل في صمت. */
    @PluginMethod
    public void test(PluginCall call) {
        boolean overlay = Build.VERSION.SDK_INT < 23 || android.provider.Settings.canDrawOverlays(getContext());
        JSObject r = new JSObject();
        r.put("overlay", overlay);
        if (!overlay) { r.put("shown", false); call.resolve(r); return; }
        try { AdhkarOverlay.show(getContext(), "m", 0); r.put("shown", true); } catch (Exception e) { r.put("shown", false); }
        call.resolve(r);
    }

    @PluginMethod
    public void setData(PluginCall call) {
        String m = call.getString("m", "");
        String e = call.getString("e", "");
        SharedPreferences p = getContext().getSharedPreferences(AdhkarOverlay.PREFS, Context.MODE_PRIVATE);
        p.edit().putString("adh_m", m == null ? "" : m).putString("adh_e", e == null ? "" : e).apply();
        call.resolve();
    }

    @PluginMethod
    public void schedule(PluginCall call) {
        Boolean on = call.getBoolean("on", Boolean.FALSE);
        Long fajr = call.getLong("fajr");
        Long asr = call.getLong("asr");
        AdhkarAlarm.schedule(getContext(), on != null && on, fajr == null ? 0 : fajr, asr == null ? 0 : asr);
        call.resolve();
    }

    /** معاينة من الإعدادات: نفس الكارت اللي بيطلع في الميعاد. */
    @PluginMethod
    public void voice(PluginCall call) {
        com.getcapacitor.JSObject r = new com.getcapacitor.JSObject();
        r.put("name", AdhkarOverlay.voiceInfo());
        call.resolve(r);
    }

    @PluginMethod
    public void show(PluginCall call) {
        String which = call.getString("which", "m");
        Integer at = call.getInt("at", 0);
        AdhkarOverlay.show(getContext(), which == null ? "m" : which, at == null ? 0 : at);
        call.resolve();
    }

    @PluginMethod
    public void hide(PluginCall call) {
        AdhkarOverlay.remove();
        call.resolve();
    }

    /** لو الكارت فتح التطبيق: الويب بياخد الذكر اللي كان ظاهر عشان يفتح الشاشة عليه. */
    @PluginMethod
    public void pendingOpen(PluginCall call) {
        JSObject r = new JSObject();
        r.put("set", pendingSet == null ? "" : pendingSet);
        r.put("at", pendingAt);
        pendingSet = null;
        pendingAt = 0;
        call.resolve(r);
    }
}
