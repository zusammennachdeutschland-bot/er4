package dev.emadrashad.er4;

import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "Adhan")
public class AdhanPlugin extends Plugin {
    private MediaPlayer previewMp;
    private AudioManager previewAm;
    private int previewOldVol = -1;

    /** تجربة الصوت من جوه البرنامج: نفس قناة المنبه، من غير إشعار ولا شاشة كاملة. */
    @PluginMethod
    public void preview(PluginCall call) {
        String voice = call.getString("voice", "v1");
        stopPreview();
        Context c = getContext();
        int res = c.getResources().getIdentifier("adhan_" + voice, "raw", c.getPackageName());
        if (res == 0) res = c.getResources().getIdentifier("adhan_v1", "raw", c.getPackageName());
        if (res == 0) { call.reject("no adhan sound"); return; }
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build();
        try {
            previewAm = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
            int max = previewAm.getStreamMaxVolume(AudioManager.STREAM_ALARM);
            previewOldVol = previewAm.getStreamVolume(AudioManager.STREAM_ALARM);
            int floor = Math.max(1, Math.round(max * 0.6f));
            if (previewOldVol < floor) previewAm.setStreamVolume(AudioManager.STREAM_ALARM, floor, 0); else previewOldVol = -1;
        } catch (Exception e) { previewOldVol = -1; }
        previewMp = MediaPlayer.create(c, res, attrs, 0);
        if (previewMp == null) { stopPreview(); call.reject("no player"); return; }
        previewMp.setOnCompletionListener(m -> stopPreview());
        previewMp.setOnErrorListener((m, w, x) -> { stopPreview(); return true; });
        previewMp.start();
        call.resolve();
    }

    @PluginMethod
    public void stopPreview(PluginCall call) { stopPreview(); call.resolve(); }

    private void stopPreview() {
        if (previewMp != null) { try { previewMp.stop(); } catch (Exception e) { } previewMp.release(); previewMp = null; }
        if (previewOldVol >= 0 && previewAm != null) { try { previewAm.setStreamVolume(AudioManager.STREAM_ALARM, previewOldVol, 0); } catch (Exception e) { } }
        previewOldVol = -1;
    }

    @Override
    protected void handleOnDestroy() { stopPreview(); super.handleOnDestroy(); }

    @PluginMethod
    public void schedule(PluginCall call) {
        JSArray arr = call.getArray("items");
        Context c = getContext();
        SharedPreferences.Editor e = c.getSharedPreferences(AdhanAlarm.PREFS, Context.MODE_PRIVATE).edit();
        e.putBoolean("on", arr != null && arr.length() > 0).putString("items", arr == null ? "[]" : arr.toString()).apply();
        AdhanAlarm.scheduleNext(c);
        status(call);
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        Context c = getContext();
        c.getSharedPreferences(AdhanAlarm.PREFS, Context.MODE_PRIVATE).edit().putBoolean("on", false).apply();
        AdhanAlarm.scheduleNext(c);
        status(call);
    }

    @PluginMethod
    public void test(PluginCall call) {
        String voice = call.getString("voice", "v1");
        AdhanAlarm.armTest(getContext(), System.currentTimeMillis() + 5000, "asr", voice);
        status(call);
    }

    @PluginMethod
    public void status(PluginCall call) {
        Context c = getContext();
        SharedPreferences p = c.getSharedPreferences(AdhanAlarm.PREFS, Context.MODE_PRIVATE);
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        JSObject o = new JSObject();
        o.put("on", p.getBoolean("on", false));
        o.put("next", p.getLong("next", 0));
        o.put("notif", nm.areNotificationsEnabled());
        o.put("fullScreen", Build.VERSION.SDK_INT < 34 || nm.canUseFullScreenIntent());
        call.resolve(o);
    }
}
