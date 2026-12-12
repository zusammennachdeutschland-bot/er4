package dev.emadrashad.er4;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** أزرار إشعار الآية: «تم القراءة» تقدّم الترتيب واحدة، و«تأجيل» ترجّع نفس الآية بعد شوية، و«وقف» تقفل الخدمة. */
public class AyahAction extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent in) {
        if (in == null || in.getAction() == null) return;
        if (AyahService.ACT_STOP.equals(in.getAction())) {
            c.stopService(new Intent(c, AyahService.class));
            c.getSharedPreferences(AyahService.PREFS, Context.MODE_PRIVATE).edit().putBoolean("on", false).apply();
            return;
        }
        // «تم القراءة» / «تأجيل»: الخدمة شغالة أصلاً، فبنبعتلها الأمر من غير ما نبدأ حاجة جديدة.
        String act = AyahService.ACT_SNOOZE.equals(in.getAction()) ? AyahService.ACT_SNOOZE : AyahService.ACT_READ;
        try { c.startService(new Intent(c, AyahService.class).setAction(act)); } catch (Exception e) { /* ignore */ }
    }
}
