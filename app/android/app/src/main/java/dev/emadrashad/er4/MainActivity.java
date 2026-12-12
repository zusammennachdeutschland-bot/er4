package dev.emadrashad.er4;

import android.content.Intent;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onPause() {
        // صوت الأذكار بقى في خدمة أمامية، فمينفعش يتقفل لما التطبيق يخرج من الشاشة أو الشاشة تقفل.
        super.onPause();
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(DuaPlugin.class);
        registerPlugin(AdhanPlugin.class);
        registerPlugin(BackupPlugin.class);
        registerPlugin(AyahPlugin.class);
        registerPlugin(EnvPlugin.class);
        registerPlugin(AdhkarAudioPlugin.class);
        registerPlugin(AdhkarPlugin.class);
        registerPlugin(UpdatePlugin.class);
        registerPlugin(WidgetPlugin.class);
        super.onCreate(savedInstanceState);
        handleAdhIntent(getIntent());
        publishShortcuts();
        handleRoute(getIntent());
        // Back steps back one screen (the web app keeps one history entry per open screen); it only leaves the app from the first screen.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                if (wv != null && wv.canGoBack()) {
                    wv.goBack();
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        });
    }

    @Override
    public void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleAdhIntent(intent);
        handleRoute(intent);
    }

    /** اختصارات الضغط الطويل على أيقونة البرنامج: هدوء، متابعتي، أذكار الصباح، أذكار المساء — أربعة وبس عشان تبان كلها. */
    private void publishShortcuts() {
        if (Build.VERSION.SDK_INT < 25) return;
        try {
            ShortcutManager sm = (ShortcutManager) getSystemService(SHORTCUT_SERVICE);
            if (sm == null) return;
            List<ShortcutInfo> list = new ArrayList<>();
            list.add(shortcut("quiet", "هدوء", "وضع الهدوء", R.drawable.sc_quiet, "quiet", null, null));
            list.add(shortcut("track", "متابعتي", "متابعتي النهاردة", R.drawable.sc_track, "ibada", "track", null));
            list.add(shortcut("am", "أذكار الصباح", "أذكار الصباح", R.drawable.sc_am, "ibada", "adhkar", "morning"));
            list.add(shortcut("pm", "أذكار المساء", "أذكار المساء", R.drawable.sc_pm, "ibada", "adhkar", "evening"));
            int max = sm.getMaxShortcutCountPerActivity();
            if (max > 0 && list.size() > max) list = list.subList(0, max);
            sm.setDynamicShortcuts(list);
        } catch (Exception e) { /* مش مهم: الأيقونة بتشتغل عادي */ }
    }

    private ShortcutInfo shortcut(String id, String shortLabel, String longLabel, int icon, String route, String sec, String chapter) {
        Intent i = new Intent(this, MainActivity.class).setAction(Intent.ACTION_VIEW).putExtra("er4_route", route);
        if (sec != null) i.putExtra("er4_sec", sec);
        if (chapter != null) i.putExtra("er4_chapter", chapter);
        return new ShortcutInfo.Builder(this, id)
            .setShortLabel(shortLabel)
            .setLongLabel(longLabel)
            .setIcon(Icon.createWithResource(this, icon))
            .setIntent(i)
            .build();
    }

    /** لينك داخلي جاي من اختصار على الأيقونة → يتفتح على الشاشة المطلوبة. */
    private void handleRoute(Intent i) {
        if (i == null) return;
        String r = i.getStringExtra("er4_route");
        if (r == null) return;
        String sec = i.getStringExtra("er4_sec");
        String ch = i.getStringExtra("er4_chapter");
        i.removeExtra("er4_route");
        i.removeExtra("er4_sec");
        i.removeExtra("er4_chapter");
        if (!"quiet".equals(r) && !"portal".equals(r) && !"ibada".equals(r)) return;
        pushRoute(r, sec, ch);
    }

    private void pushRoute(final String route, final String sec, final String chapter) {
        final WebView wv = getBridge() != null ? getBridge().getWebView() : null;
        if (wv == null) return;
        Runnable go = new Runnable() {
            @Override public void run() {
                try {
                    StringBuilder js = new StringBuilder("try{localStorage.setItem('er4.pendingRoute','").append(route).append("');");
                    if (sec != null) js.append("localStorage.setItem('er4.pendingSec','").append(sec).append("');");
                    if (chapter != null) js.append("localStorage.setItem('er4.pendingChapter','").append(chapter).append("');");
                    js.append("window.dispatchEvent(new CustomEvent('er4-open',{detail:'").append(route).append("'}));");
                    if (sec != null) js.append("window.dispatchEvent(new CustomEvent('er4-tour-sec',{detail:'").append(sec).append("'}));");
                    if (chapter != null) js.append("window.dispatchEvent(new CustomEvent('er4-hisn-open',{detail:'").append(chapter).append("'}));");
                    js.append("}catch(e){}");
                    wv.evaluateJavascript(js.toString(), null);
                } catch (Exception e) { /* ignore */ }
            }
        };
        wv.post(go);
        wv.postDelayed(go, 1600L);
    }

    private void handleAdhIntent(Intent i) {
        if (i == null) return;
        String s = i.getStringExtra("adh_set");
        if (s == null) return;
        AdhkarPlugin.setPending(s, i.getIntExtra("adh_at", 0));
        i.removeExtra("adh_set");
    }
}
