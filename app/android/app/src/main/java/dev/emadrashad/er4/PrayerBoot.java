package dev.emadrashad.er4;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** بعد قفل الجهاز: إشعار الصلاة الثابت بيرجع زي ما كان. */
public class PrayerBoot extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent intent) {
        try { PrayerOngoing.restore(c); } catch (Exception e) { /* ignore */ }
    }
}
