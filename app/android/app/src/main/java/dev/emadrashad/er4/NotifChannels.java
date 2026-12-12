package dev.emadrashad.er4;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.os.Build;

/**
 * قنوات الإشعارات: الأذكار والأدعية ساكتة (بتظهر على الشاشة من غير صوت ولا اهتزاز)،
 * ودعاء الوالدين والصلاة على النبي ليهم قناة بصوت. وضع الهدوء بيسكت الكل زي ما هو.
 */
public final class NotifChannels {
    static final String ADHKAR = "adhkar_silent";
    static final String DUA = "dua_silent";
    static final String VOICE = "dhikr_voice_card";
    static final String OLD_ADHKAR = "adhkar_alarm";
    static final String OLD_DUA = "dua_alarm";

    static void ensure(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        silent(nm, ADHKAR, "أذكار (من غير صوت)");
        silent(nm, DUA, "أدعية (من غير صوت)");
        if (nm.getNotificationChannel(VOICE) == null) {
            NotificationChannel ch = new NotificationChannel(VOICE, "دعاء الوالدين والصلاة على النبي", NotificationManager.IMPORTANCE_HIGH);
            ch.enableVibration(false);
            nm.createNotificationChannel(ch);
        }
        // القنوات القديمة كانت بصوت؛ بنشيلها عشان الإعداد القديم ما يفضلش بيتحكم في الجديد.
        try { if (nm.getNotificationChannel(OLD_ADHKAR) != null) nm.deleteNotificationChannel(OLD_ADHKAR); } catch (Exception e) { /* ignore */ }
        try { if (nm.getNotificationChannel(OLD_DUA) != null) nm.deleteNotificationChannel(OLD_DUA); } catch (Exception e) { /* ignore */ }
    }

    private static void silent(NotificationManager nm, String id, String name) {
        if (nm.getNotificationChannel(id) != null) return;
        NotificationChannel ch = new NotificationChannel(id, name, NotificationManager.IMPORTANCE_HIGH);
        ch.setSound(null, null);
        ch.enableVibration(false);
        nm.createNotificationChannel(ch);
    }

    /** التسجيلات اللي بتفضل بصوت: دعاء الوالدين والصلاة على النبي. */
    static boolean isVoiceClip(String clip) {
        return clip != null && (clip.equals("dv_parents") || clip.startsWith("dv_sal"));
    }
}
