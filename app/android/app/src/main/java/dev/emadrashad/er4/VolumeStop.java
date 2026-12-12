package dev.emadrashad.er4;

import android.content.Context;
import android.database.ContentObserver;
import android.media.AudioManager;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;

/** بيبلّغ أول ما زرار الصوت في الموبايل يتلمس (قناة المنبه أو الميديا) عشان الصوت يقف. */
final class VolumeStop {
    private final Context ctx;
    private final ContentObserver obs;
    private int last;
    private boolean fired;

    VolumeStop(Context c, Runnable onVolume) {
        ctx = c.getApplicationContext();
        last = level();
        obs = new ContentObserver(new Handler(Looper.getMainLooper())) {
            @Override public void onChange(boolean self) { check(onVolume); }
        };
        try { ctx.getContentResolver().registerContentObserver(Settings.System.CONTENT_URI, true, obs); } catch (Exception e) { }
    }

    private int level() {
        try {
            AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            return am.getStreamVolume(AudioManager.STREAM_ALARM) * 100 + am.getStreamVolume(AudioManager.STREAM_MUSIC);
        } catch (Exception e) { return 0; }
    }

    private void check(Runnable onVolume) {
        int v = level();
        if (v != last && !fired) { fired = true; try { onVolume.run(); } catch (Exception e) { } }
        last = v;
    }

    void close() { fired = true; try { ctx.getContentResolver().unregisterContentObserver(obs); } catch (Exception e) { } }
}
