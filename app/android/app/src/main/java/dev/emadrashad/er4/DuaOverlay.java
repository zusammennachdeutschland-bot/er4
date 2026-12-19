package dev.emadrashad.er4;

import android.content.Context;
import android.content.Intent;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * كارت الدعاء العايم: نفس شكل كارت الآية، وبيقعد شوية ويختفي لوحده.
 * نص بس، مافيش صوت ولا زرار تشغيل: الدعاء يتقرا بالعين.
 */
public final class DuaOverlay {
    static final long SHOW_MS = 20 * 1000L;

    private static final Handler ui = new Handler(Looper.getMainLooper());
    private static View card;
    private static MediaPlayer mp;
    private static ImageView playView;
    private static Runnable hide;
    private static Context appCtx;

    private DuaOverlay() {}

    static boolean canShow(Context c) {
        if (Build.VERSION.SDK_INT < 23) return true;
        try { return Settings.canDrawOverlays(c); } catch (Exception e) { return false; }
    }

    static void show(final Context c, final String text, final String src) { show(c, text, src, ""); }

    /** يظهر كارت الدعاء فوق أي تطبيق، وبيستبدل أي كارت دعاء قبله. التسجيل بيتشغّل بلمسة على زراره بس. */
    static void show(final Context c, final String text, final String src, final String clip) {
        showCard(c, src != null && src.length() > 0 ? "\uFD3F دعاء \u00B7 " + src + " \uFD3E" : "\uFD3F دعاء \uFD3E", text, true, clip);
    }

    /** كارت بعنوان محدّد. mark=false يعني الدوسة عليه مابتعلمش إن الذكر ده اتقفل النهاردة (الصلاة على النبي). */
    static void showCard(final Context c, final String title, final String text, final boolean mark) { showCard(c, title, text, mark, ""); }

    /** نفس الكارت ومعاه زرار تشغيل للتسجيل (كارت الذكر بيعود بصوته). */
    static void showCard(final Context c, final String title, final String text, final boolean mark, final String clip) {
        if (text == null || text.length() == 0) return;
        if (!canShow(c)) return;
        ui.post(new Runnable() {
            @Override public void run() {
                try {
                    remove();
                    final WindowManager wm = (WindowManager) c.getSystemService(Context.WINDOW_SERVICE);
                    if (wm == null) return;
                    appCtx = c.getApplicationContext();
                    float d = c.getResources().getDisplayMetrics().density;
                    int screenW = c.getResources().getDisplayMetrics().widthPixels;

                    LinearLayout box = new LinearLayout(c);
                    box.setOrientation(LinearLayout.VERTICAL);
                    box.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
                    GradientDrawable bg = new GradientDrawable();
                    bg.setColor(0xFFFFFFFF);
                    bg.setCornerRadius(24 * d);
                    bg.setStroke(Math.max(2, (int) (1.5 * d)), 0xFF1B2A5B);
                    box.setBackground(bg);
                    box.setPadding((int) (18 * d), (int) (14 * d), (int) (18 * d), (int) (16 * d));
                    box.setElevation(14 * d);

                    TextView head = new TextView(c);
                    head.setText(title);
                    head.setTextColor(0xFF1B2A5B);
                    head.setTextSize(14);
                    head.setGravity(Gravity.END);

                    TextView body = new TextView(c);
                    body.setText(text);
                    body.setTextColor(0xFF1A2438);
                    body.setTextSize(16);
                    body.setLineSpacing(5 * d, 1f);
                    body.setGravity(Gravity.END);
                    body.setMaxWidth(Math.max((int) (180 * d), (int) (screenW * 0.78f) - (int) (36 * d)));

                    LinearLayout row = new LinearLayout(c);
                    row.setOrientation(LinearLayout.HORIZONTAL);
                    row.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
                    row.setGravity(Gravity.CENTER_VERTICAL);
                    final int clipRes = clip == null || clip.length() == 0 ? 0 : c.getResources().getIdentifier(clip, "raw", c.getPackageName());
                    if (clipRes != 0) {
                        playView = new ImageView(c);
                        playView.setImageResource(R.drawable.ic_chip_play);
                        playView.setColorFilter(0xFF0F243A);
                        playView.setScaleType(ImageView.ScaleType.FIT_CENTER);
                        playView.setContentDescription("اسمع الذكر");
                        playView.setPadding((int) (8 * d), (int) (4 * d), (int) (8 * d), (int) (4 * d));
                        GradientDrawable ring = new GradientDrawable();
                        ring.setColor(0xFFEFF4F9);
                        ring.setCornerRadius(14 * d);
                        playView.setBackground(ring);
                        LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams((int) (40 * d), (int) (34 * d));
                        plp.setMargins(0, 0, 0, (int) (10 * d));
                        playView.setLayoutParams(plp);
                        playView.setOnClickListener(new View.OnClickListener() {
                            @Override public void onClick(View v) { toggleClip(c, clipRes); }
                        });
                        row.addView(playView);
                    }
                    row.addView(body);
                    box.addView(head);
                    box.addView(row);

                    int type = Build.VERSION.SDK_INT >= 26
                        ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                        : WindowManager.LayoutParams.TYPE_PHONE;
                    WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                        WindowManager.LayoutParams.WRAP_CONTENT,
                        WindowManager.LayoutParams.WRAP_CONTENT,
                        type,
                        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                            | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
                        PixelFormat.TRANSLUCENT);
                    // الكارت في الركن العلوي زي شريط الأذكار اللي اتفقنا عليه، مش في نص الشاشة.
                    int sbH = 0;
                    try {
                        int sid = c.getResources().getIdentifier("status_bar_height", "dimen", "android");
                        if (sid > 0) sbH = c.getResources().getDimensionPixelSize(sid);
                    } catch (Exception e) { /* ignore */ }
                    lp.gravity = Gravity.TOP | Gravity.END;
                    int top = Math.max(sbH + (int) (8 * d), AyahService.cardBottomPx > 0 ? AyahService.cardBottomPx + (int) (8 * d) : 0);
                    // كارت الأذكار العايم لو ظاهر: كارت الدعاء ينزل تحته، مايركبش عليه.
                    int adhBottom = AdhkarOverlay.bottomPx();
                    if (adhBottom > 0) top = Math.max(top, adhBottom + (int) (10 * d));
                    lp.x = (int) (10 * d);
                    lp.y = top;

                    // الدوسة على الكارت نفسه: يختفي فورًا والدعاء ده مابيرجعش تاني النهاردة.
                    box.setClickable(true);
                    box.setOnClickListener(new View.OnClickListener() {
                        @Override public void onClick(View v) {
                            if (hide != null) { ui.removeCallbacks(hide); hide = null; }
                            if (mark) DuaAlarm.markDismissed(c, text);
                            remove();
                        }
                    });

                    box.setMinimumWidth((int) (220 * d));
                    box.setAlpha(0f);
                    box.setTranslationX(-60 * d);
                    wm.addView(box, lp);
                    card = box;
                    box.animate().alpha(1f).translationX(0f).setDuration(260).start();

                    // يقرأ الدعاء لوحده أول ما الكارت يظهر، إلا لو وضع الهدوء شغال.
                    if (clipRes != 0 && !Quiet.isOn(c)) {
                        toggleClip(c, clipRes);
                        if (playView != null) {
                            playView.setImageResource(R.drawable.ic_chip_stop);
                            playView.setContentDescription("وقّف الذكر");
                        }
                    } else {
                        armHide();
                    }
                } catch (Exception e) { /* مش مسموح أو حصل خطأ: الإشعار لوحده كفاية */ }
            }
        });
    }

    /** يرجّع مؤقت الإخفاء التلقائي (بيتوقف طول ما الصوت شغال). */
    private static void armHide() {
        if (hide != null) ui.removeCallbacks(hide);
        hide = new Runnable() { @Override public void run() { hide = null; remove(); } };
        ui.postDelayed(hide, SHOW_MS);
    }

    /** تشغيل/إيقاف تسجيل الذكر من على الكارت نفسه (نفس قناة المنبه، زي الأذان). */
    private static void toggleClip(Context c, int res) {
        if (mp != null) {
            stopClip();
            if (playView != null) {
                playView.setImageResource(R.drawable.ic_chip_play);
                playView.setContentDescription("اسمع الذكر");
            }
            return;
        }
        try {
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build();
            mp = MediaPlayer.create(c, res, attrs, 0);
            if (mp == null) return;
            mp.setOnCompletionListener(m -> stopClip());
            mp.setOnErrorListener((m, w, x) -> { stopClip(); return true; });
            mp.start();
            if (hide != null) ui.removeCallbacks(hide);
        } catch (Exception e) { stopClip(); }
    }

    private static void stopClip() {
        if (mp != null) { try { mp.stop(); } catch (Exception e) { } mp.release(); mp = null; }
        armHide();
    }

    private static void remove() {
        if (mp != null) { try { mp.stop(); } catch (Exception e) { } mp.release(); mp = null; }
        final View v = card;
        card = null;
        if (v == null) return;
        try {
            WindowManager wm = (WindowManager) v.getContext().getSystemService(Context.WINDOW_SERVICE);
            if (wm != null) wm.removeViewImmediate(v);
        } catch (Exception e) { /* ignore */ }
    }
}
