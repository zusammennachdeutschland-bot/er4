package dev.emadrashad.er4;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import androidx.core.content.ContextCompat;

/** بيرجّع خدمة الآية تشتغل تاني بعد ما الموبايل يرستَرت، أو التطبيق يتحدّث، أو النظام يقفل الخدمة. */
public class AyahBoot extends BroadcastReceiver {
    static final String ACT_ENSURE = "dev.emadrashad.er4.AYAH_ENSURE";

    @Override
    public void onReceive(Context c, Intent i) {
        try {
            SharedPreferences p = c.getSharedPreferences(AyahService.PREFS, Context.MODE_PRIVATE);
            if (!p.getBoolean("on", false)) return;
            ContextCompat.startForegroundService(c, new Intent(c, AyahService.class).setAction(ACT_ENSURE));
        } catch (Throwable t) { /* ignore */ }
    }
}
