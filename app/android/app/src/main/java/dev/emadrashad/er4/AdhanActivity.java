package dev.emadrashad.er4;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.FrameLayout;

/** Full-screen prayer card over the lock screen: animated sky with the prayer name, one Stop button. */
public class AdhanActivity extends Activity {
    static final String CLOSE = "dev.emadrashad.er4.ADHAN_CLOSE";
    private final BroadcastReceiver closer = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) { finish(); } };

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        String key = getIntent().getStringExtra("key");
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        WebView wv = new WebView(this);
        wv.setBackgroundColor(Color.BLACK);
        wv.getSettings().setJavaScriptEnabled(true);
        wv.loadUrl("file:///android_asset/public/adhan-card.html?k=" + (key == null ? "asr" : key));
        root.addView(wv, new FrameLayout.LayoutParams(-1, -1));
        Button stop = new Button(this);
        stop.setText("إيقاف");
        stop.setTextSize(18);
        stop.setTextColor(Color.WHITE);
        stop.setBackgroundColor(0x66000000);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        lp.bottomMargin = 120;
        root.addView(stop, lp);
        stop.setOnClickListener(v -> { startService(new Intent(this, AdhanService.class).setAction(AdhanService.STOP)); finish(); });
        setContentView(root);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        IntentFilter f = new IntentFilter(CLOSE);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(closer, f, Context.RECEIVER_NOT_EXPORTED); else registerReceiver(closer, f);
    }

    // زرار الصوت بيوقف الأذان ويقفل الكارت.
    @Override
    public boolean dispatchKeyEvent(android.view.KeyEvent e) {
        int k = e.getKeyCode();
        if ((k == android.view.KeyEvent.KEYCODE_VOLUME_UP || k == android.view.KeyEvent.KEYCODE_VOLUME_DOWN) && e.getAction() == android.view.KeyEvent.ACTION_DOWN) {
            startService(new Intent(this, AdhanService.class).setAction(AdhanService.STOP));
            finish();
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    @Override protected void onDestroy() { try { unregisterReceiver(closer); } catch (Exception e) { } super.onDestroy(); }
}
