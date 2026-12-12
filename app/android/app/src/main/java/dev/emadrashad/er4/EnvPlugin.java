package dev.emadrashad.er4;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * بيقول للتطبيق إذا كان الموبايل فيه خدمات جوجل ولا لأ — عشان زرار «سجّل بجوجل»
 * يشرح السبب بدل ما يعمل حاجة من غير ما يقول.
 * بنسأل نظام أندرويد نفسه (حزمة خدمات جوجل موجودة ولا لأ) من غير أي مكتبة زيادة.
 */
@CapacitorPlugin(name = "Er4Env")
public class EnvPlugin extends Plugin {

    @PluginMethod
    public void playServices(PluginCall call) {
        boolean ok;
        try {
            getContext().getPackageManager().getPackageInfo("com.google.android.gms", 0);
            ok = true;
        } catch (Throwable t) {
            ok = false;
        }
        JSObject o = new JSObject();
        o.put("ok", ok);
        call.resolve(o);
    }

    /** نوع الاتصال الحالي: wifi أو mobile أو other أو none. التطبيق بيستخدمه عشان مينزّلش على باقة الموبايل. */
    @PluginMethod
    public void netType(PluginCall call) {
        String t = "none";
        try {
            android.net.ConnectivityManager cm = (android.net.ConnectivityManager) getContext().getSystemService(android.content.Context.CONNECTIVITY_SERVICE);
            android.net.Network n = cm == null ? null : cm.getActiveNetwork();
            android.net.NetworkCapabilities caps = n == null ? null : cm.getNetworkCapabilities(n);
            if (caps != null) {
                if (caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI)
                        || caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_ETHERNET)) t = "wifi";
                else if (caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_CELLULAR)) t = "mobile";
                else t = "other";
            }
        } catch (Throwable ignored) { }
        JSObject o = new JSObject();
        o.put("type", t);
        call.resolve(o);
    }
}
