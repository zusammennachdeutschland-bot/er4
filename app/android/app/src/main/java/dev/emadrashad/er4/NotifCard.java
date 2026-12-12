package dev.emadrashad.er4;

import android.content.Context;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * كارت الإشعار: نفس الـ XML اللي بيتعرض في الإشعار، أبيض بحواف كبيرة وإطار كحلي.
 * النص غامق دايمًا عشان يبان على الكارت الأبيض في الوضع العادي والليلي.
 */
public final class NotifCard {
    static RemoteViews build(Context c, String title, String text, long when) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.notif_card);
        fill(v, c, title, text, when);
        return v;
    }

    static RemoteViews big(Context c, String title, String text, long when) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.notif_card_big);
        fill(v, c, title, text, when);
        return v;
    }

    private static void fill(RemoteViews v, Context c, String title, String text, long when) {
        v.setTextViewText(R.id.notif_title, title == null ? "" : title);
        v.setTextViewText(R.id.notif_text, text == null ? "" : text);
        int icon = c.getResources().getIdentifier("ic_stat_notify", "drawable", c.getPackageName());
        if (icon != 0) {
            v.setImageViewResource(R.id.notif_icon, icon);
            try { v.setInt(R.id.notif_icon, "setColorFilter", 0xFFFFFFFF); } catch (Exception e) { /* ignore */ }
        }
        if (when > 0) {
            try {
                String t = new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date(when));
                v.setTextViewText(R.id.notif_time, t);
            } catch (Exception e) { /* ignore */ }
        } else {
            v.setViewVisibility(R.id.notif_time, android.view.View.GONE);
        }
    }
}
