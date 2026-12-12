package dev.emadrashad.er4;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Dua reminders as real alarm-clock alarms (setAlarmClock chain), so Honor/Huawei/Doze do not batch or delay them. Works offline. */
@CapacitorPlugin(name = "Dua")
public class DuaPlugin extends Plugin {
    @PluginMethod
    public void start(PluginCall call) {
        JSArray arr = call.getArray("duas");
        if (arr == null || arr.length() == 0) { call.reject("no duas"); return; }
        StringBuilder sb = new StringBuilder();
        try {
            for (int i = 0; i < arr.length(); i++) { if (i > 0) sb.append('\u0001'); sb.append(arr.getString(i)); }
        } catch (Exception e) { call.reject("bad duas"); return; }
        JSArray srcArr = call.getArray("srcs");
        StringBuilder sbSrc = new StringBuilder();
        if (srcArr != null) {
            try {
                for (int i = 0; i < srcArr.length(); i++) { if (i > 0) sbSrc.append('\u0001'); sbSrc.append(srcArr.getString(i)); }
            } catch (Exception e) { sbSrc.setLength(0); }
        }
        JSArray vArr = call.getArray("voices");
        StringBuilder sbV = new StringBuilder();
        if (vArr != null) {
            try {
                for (int i = 0; i < vArr.length(); i++) { if (i > 0) sbV.append('\u0001'); sbV.append(vArr.getString(i)); }
            } catch (Exception e) { sbV.setLength(0); }
        }
        JSArray mArr = call.getArray("m");
        StringBuilder sbM = new StringBuilder();
        if (mArr != null) {
            try { for (int i = 0; i < mArr.length(); i++) { if (i > 0) sbM.append('\u0001'); sbM.append(mArr.getString(i)); } } catch (Exception e) { sbM.setLength(0); }
        }
        JSArray eArr = call.getArray("e");
        StringBuilder sbE = new StringBuilder();
        if (eArr != null) {
            try { for (int i = 0; i < eArr.length(); i++) { if (i > 0) sbE.append('\u0001'); sbE.append(eArr.getString(i)); } } catch (Exception e) { sbE.setLength(0); }
        }
        JSArray mvArr = call.getArray("madhv");
        StringBuilder sbMV = new StringBuilder();
        if (mvArr != null) {
            try { for (int i = 0; i < mvArr.length(); i++) { if (i > 0) sbMV.append('\u0001'); sbMV.append(mvArr.getString(i)); } } catch (Exception e) { sbMV.setLength(0); }
        }
        JSArray evArr = call.getArray("eadhv");
        StringBuilder sbEV = new StringBuilder();
        if (evArr != null) {
            try { for (int i = 0; i < evArr.length(); i++) { if (i > 0) sbEV.append('\u0001'); sbEV.append(evArr.getString(i)); } } catch (Exception e) { sbEV.setLength(0); }
        }
        Integer fajrI = call.getInt("fajr"), asrI = call.getInt("asr");
        Context c = getContext();
        c.getSharedPreferences(DuaAlarm.PREFS, Context.MODE_PRIVATE).edit().putBoolean("on", true).putString("duas", sb.toString()).putString("srcs", sbSrc.toString()).putString("voices", sbV.toString()).putString("madh", sbM.toString()).putString("eadh", sbE.toString()).putString("madhv", sbMV.toString()).putString("eadhv", sbEV.toString()).putInt("fajr", fajrI == null ? -1 : fajrI).putInt("asr", asrI == null ? -1 : asrI).apply();
        DuaAlarm.scheduleNext(c);
        status(call);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Context c = getContext();
        c.getSharedPreferences(DuaAlarm.PREFS, Context.MODE_PRIVATE).edit().putBoolean("on", false).apply();
        DuaAlarm.cancel(c);
        status(call);
    }

    /** الإشعار الثابت للصلاة: الصلاة الجاية ووقتها والوقت الباقي. */
    @PluginMethod
    public void prayerOngoing(PluginCall call) {
        Boolean on = call.getBoolean("on", Boolean.FALSE);
        Long fajr = call.getLong("fajr"), dhuhr = call.getLong("dhuhr"), asr = call.getLong("asr"),
             maghrib = call.getLong("maghrib"), isha = call.getLong("isha");
        PrayerOngoing.apply(getContext(), on != null && on,
            fajr == null ? 0 : fajr, dhuhr == null ? 0 : dhuhr, asr == null ? 0 : asr,
            maghrib == null ? 0 : maghrib, isha == null ? 0 : isha);
        JSObject o = new JSObject();
        o.put("on", on != null && on);
        call.resolve(o);
    }

    /** منبه السحور: قبل الفجر بالمدة اللي اختارها، وميعاد الفجر جاي من التطبيق. */
    @PluginMethod
    public void suhoor(PluginCall call) {
        Boolean on = call.getBoolean("on", Boolean.FALSE);
        Integer mins = call.getInt("minutes");
        Integer fajr = call.getInt("fajr");
        SuhoorAlarm.schedule(getContext(), on != null && on, mins == null ? 90 : mins, fajr == null ? -1 : fajr);
        JSObject o = new JSObject();
        o.put("on", on != null && on);
        o.put("minutes", mins == null ? 90 : mins);
        call.resolve(o);
    }

    /** كل قد إيه يظهر الدعاء: ٥ أو ١٠ أو ١٥ دقيقة، وبيبدأ فورًا من غير ما يحتاج إعادة تشغيل. */
    /** نافذة الظهور: من ساعة لساعة (دقايق من نص الليل)، وبتعدّي نص الليل لو «من» بعد «لـ». */
    @PluginMethod
    public void window(PluginCall call) {
        Integer f = call.getInt("from"), t = call.getInt("to");
        int from = f == null ? 420 : Math.max(0, Math.min(1439, f));
        int to = t == null ? 1380 : Math.max(0, Math.min(1439, t));
        getContext().getSharedPreferences(DuaAlarm.PREFS, Context.MODE_PRIVATE).edit().putInt("winFrom", from).putInt("winTo", to).apply();
        DuaAlarm.cancel(getContext());
        DuaAlarm.scheduleNext(getContext());
        JSObject o = new JSObject();
        o.put("from", from);
        o.put("to", to);
        call.resolve(o);
    }

    @PluginMethod
    public void slot(PluginCall call) {
        Integer mins = call.getInt("minutes");
        if (mins == null || (mins != 5 && mins != 10 && mins != 15 && mins != 30)) { call.reject("bad minutes"); return; }
        getContext().getSharedPreferences(DuaAlarm.PREFS, Context.MODE_PRIVATE).edit().putInt("min", mins).apply();
        DuaAlarm.cancel(getContext());
        DuaAlarm.scheduleNext(getContext());
        JSObject o = new JSObject();
        o.put("minutes", mins);
        call.resolve(o);
    }

    /** الصلاة على النبي كل ١٠ دقايق بصوت: منبه لوحده، مستقل عن كارت الأدعية. */
    @PluginMethod
    public void salawat(PluginCall call) {
        Boolean on = call.getBoolean("on", Boolean.FALSE);
        Integer mins = call.getInt("minutes");
        if (mins != null && (mins == 5 || mins == 10 || mins == 15)) {
            getContext().getSharedPreferences(SalawatAlarm.PREFS, Context.MODE_PRIVATE).edit().putInt("min", mins).apply();
        }
        SalawatAlarm.schedule(getContext(), on != null && on);
        JSObject o = new JSObject();
        o.put("on", on != null && on);
        call.resolve(o);
    }

    /** زرار التجربة: نفس التسجيل ونفس قناة الصوت اللي بيطلع في الميعاد، عشان يعرف الصوت شغال ولا لأ. */
    @PluginMethod
    public void salawatTest(PluginCall call) {
        JSObject o = new JSObject();
        try {
            Intent svc = new Intent(getContext(), DhikrVoiceService.class).putExtra("clip", "dv_sal1");
            if (android.os.Build.VERSION.SDK_INT >= 26) getContext().startForegroundService(svc); else getContext().startService(svc);
            o.put("ok", true);
        } catch (Exception e) {
            DhikrVoiceService.fallbackNotify(getContext(), "dv_sal1");
            o.put("ok", false);
        }
        call.resolve(o);
    }

    /** وضع الهدوء: بيوقف كل الكروت وصوتها، وبيرجع لوحده بعد المدة. */
    @PluginMethod
    public void quiet(PluginCall call) {
        Boolean on = call.getBoolean("on", Boolean.FALSE);
        Integer mins = call.getInt("minutes");
        long m = mins == null || mins <= 0 ? Quiet.DEFAULT_MIN : mins;
        Quiet.set(getContext(), on != null && on ? m : 0);
        call.resolve(quietState());
    }

    @PluginMethod
    public void quietStatus(PluginCall call) { call.resolve(quietState()); }

    private JSObject quietState() {
        JSObject o = new JSObject();
        o.put("on", Quiet.isOn(getContext()));
        o.put("left", Quiet.minutesLeft(getContext()));
        return o;
    }

    @PluginMethod
    public void status(PluginCall call) {
        SharedPreferences p = getContext().getSharedPreferences(DuaAlarm.PREFS, Context.MODE_PRIVATE);
        JSObject o = new JSObject();
        o.put("on", p.getBoolean("on", false));
        o.put("next", p.getLong("next", 0));
        o.put("fired", p.getInt("fired", 0));
        call.resolve(o);
    }
}
