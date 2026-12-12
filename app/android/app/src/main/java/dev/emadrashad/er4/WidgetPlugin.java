package dev.emadrashad.er4;

import android.content.Context;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** التطبيق بيكتب لقطة (صلاة + حصص + اللي باقي) والودجت بيقراها. */
@CapacitorPlugin(name = "Er4Widget")
public class WidgetPlugin extends Plugin {
    @PluginMethod
    public void save(PluginCall call) {
        String json = call.getString("json");
        if (json == null || json.length() > 200000) { call.reject("bad"); return; }
        getContext().getSharedPreferences(Er4WidgetBase.PREFS, Context.MODE_PRIVATE).edit().putString("snap", json).apply();
        Er4WidgetBase.updateAll(getContext());
        call.resolve();
    }
}
