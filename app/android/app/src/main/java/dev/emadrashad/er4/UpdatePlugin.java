package dev.emadrashad.er4;

import android.app.DownloadManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.IntentFilter;
import android.content.pm.PackageInstaller;
import android.os.Handler;
import android.os.Looper;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;

/**
 * تحديث التطبيق نفسه من جوه التطبيق: بينزّل الـAPK بنفسه (DownloadManager) وبعدين بيفتح شاشة
 * تثبيت أندرويد. مفيش لينكات بتتفتح في المتصفح، ومفيش تنزيل يدوي.
 */
@CapacitorPlugin(name = "Er4Update")
public class UpdatePlugin extends Plugin {

    // نسخة واحدة عشان الريسيفر يوصّل نتيجة التثبيت للويب.
    private static UpdatePlugin instance;
    private static final String INSTALL_ACTION = "dev.emadrashad.er4.INSTALL_RESULT";
    private final BroadcastReceiver installRx = new BroadcastReceiver() {
        @Override public void onReceive(Context c, android.content.Intent i) {
            if (instance == null) return;
            int status = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            String msg = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
            // أندرويد مابيعرضش شاشة التثبيت لوحده: بيبعت Intent لازم التطبيق يفتحه. قبل كده كنا بنعدّي
            // الحالة دي كأنها رفض، فالشاشة ما كانتش بتظهر والتطبيق كان بيقول «الموبايل رفض التثبيت».
            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                android.content.Intent confirm = null;
                try {
                    if (Build.VERSION.SDK_INT >= 33) confirm = i.getParcelableExtra(android.content.Intent.EXTRA_INTENT, android.content.Intent.class);
                    else confirm = (android.content.Intent) i.getParcelableExtra(android.content.Intent.EXTRA_INTENT);
                } catch (Throwable t) { confirm = null; }
                if (confirm != null) {
                    confirm.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK | android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    try {
                        if (getActivity() != null) getActivity().startActivity(confirm); else getContext().startActivity(confirm);
                        return; // الشاشة فتحت، والنتيجة الحقيقية هتيجي في برودكاست تاني
                    } catch (Throwable t) { /* تحت */ }
                }
                com.getcapacitor.JSObject bad = new com.getcapacitor.JSObject();
                bad.put("status", status);
                bad.put("ok", false);
                bad.put("reason", "noinstaller");
                bad.put("message", msg == null ? "" : msg);
                instance.notifyListeners("install", bad);
                return;
            }
            com.getcapacitor.JSObject o = new com.getcapacitor.JSObject();
            o.put("status", status);
            o.put("message", msg == null ? "" : msg);
            o.put("ok", status == PackageInstaller.STATUS_SUCCESS);
            o.put("reason", reasonFor(status));
            instance.notifyListeners("install", o);
        }
    };

    // سبب واضح للويب عشان يقول للمستخدم يعمل إيه بدل «التثبيت مكملش».
    private static String reasonFor(int status) {
        if (status == PackageInstaller.STATUS_SUCCESS) return "ok";
        if (status == PackageInstaller.STATUS_FAILURE_ABORTED) return "aborted";
        if (status == PackageInstaller.STATUS_FAILURE_BLOCKED) return "blocked";
        if (status == PackageInstaller.STATUS_FAILURE_INVALID) return "invalid";
        if (status == PackageInstaller.STATUS_FAILURE_CONFLICT) return "conflict";
        if (status == PackageInstaller.STATUS_FAILURE_STORAGE) return "storage";
        if (status == PackageInstaller.STATUS_FAILURE_INCOMPATIBLE) return "incompatible";
        if (status == PackageInstaller.STATUS_FAILURE_TIMEOUT) return "timeout";
        return "failed";
    }

    @Override public void load() {
        instance = this;
        try {
            IntentFilter f = new IntentFilter(INSTALL_ACTION);
            if (Build.VERSION.SDK_INT >= 33) getContext().registerReceiver(installRx, f, Context.RECEIVER_NOT_EXPORTED);
            else getContext().registerReceiver(installRx, f);
        } catch (Throwable t) { /* ignore */ }
    }

    @Override protected void handleOnDestroy() {
        try { getContext().unregisterReceiver(installRx); } catch (Throwable t) { /* ignore */ }
        if (instance == this) instance = null;
        super.handleOnDestroy();
    }

    private void notifyPct(int pct) {
        com.getcapacitor.JSObject o = new com.getcapacitor.JSObject();
        o.put("pct", pct);
        notifyListeners("progress", o);
    }


    private File apkFile(String name) {
        File dir = getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (dir == null) dir = new File(getContext().getFilesDir(), "updates");
        if (!dir.exists()) dir.mkdirs();
        return new File(dir, name);
    }

    // النسخة المتثبتة فعلاً على الموبايل (مش نسخة الويب اللي شغالة).
    @PluginMethod
    public void installed(PluginCall call) {
        JSObject o = new JSObject();
        o.put("version", "");
        o.put("code", 0);
        try {
            android.content.pm.PackageInfo me = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            o.put("version", me.versionName == null ? "" : me.versionName);
            o.put("code", Build.VERSION.SDK_INT >= 28 ? (int) me.getLongVersionCode() : me.versionCode);
        } catch (Throwable t) { /* ignore */ }
        call.resolve(o);
    }

    // هل أندرويد سامح للبرنامج إنه يفتح شاشة التثبيت؟
    @PluginMethod
    public void canInstall(PluginCall call) {
        boolean ok = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                ok = getContext().getPackageManager().canRequestPackageInstalls();
            } catch (Throwable t) {
                ok = true;
            }
        }
        JSObject o = new JSObject();
        o.put("ok", ok);
        call.resolve(o);
    }

    // شاشة «تثبيت تطبيقات مجهولة المصدر» بتاعة البرنامج نفسه.
    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        openUnknownSources();
        call.resolve();
    }

    /** بيفتح شاشة الإذن بتاعة البرنامج، ولو مش موجودة بيوقع على صفحة التطبيق. */
    private void openUnknownSources() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(i);
                return;
            }
        } catch (Throwable t) { /* بنكمل على صفحة التطبيق */ }
        try {
            Intent j = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
            j.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(j);
        } catch (Throwable ignored) { }
    }

    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url");
        String name = call.getString("name", "er4-update.apk");
        if (url == null || !url.startsWith("https://")) {
            call.reject("bad url");
            return;
        }
        try {
            File f = apkFile(name);
            DownloadManager dm = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
            long old = call.getData().optLong("old", -1L);
            if (old >= 0) { try { dm.remove(old); } catch (Throwable ignored) { } }
            if (f.exists()) f.delete();
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
            r.setTitle(name);
            r.setMimeType("application/vnd.android.package-archive");
            r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE);
            r.addRequestHeader("User-Agent", "ER4-Updater");
            r.setDestinationInExternalFilesDir(getContext(), Environment.DIRECTORY_DOWNLOADS, name);
            long id = dm.enqueue(r);
            JSObject o = new JSObject();
            o.put("id", id);
            call.resolve(o);
        } catch (Throwable t) {
            call.reject("download failed: " + t.getMessage());
        }
    }

    @PluginMethod
    public void status(PluginCall call) {
        long idv = call.getData().optLong("id", -1L);
        Long id = idv < 0 ? null : Long.valueOf(idv);
        JSObject o = new JSObject();
        o.put("state", "failed");
        o.put("pct", 0);
        o.put("reason", "noid");
        if (id == null) {
            call.resolve(o);
            return;
        }
        Cursor c = null;
        try {
            DownloadManager dm = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
            c = dm.query(new DownloadManager.Query().setFilterById(id));
            if (c == null || !c.moveToFirst()) o.put("reason", "gone");
            if (c != null && c.moveToFirst()) {
                int st = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                long done = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                long total = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                String s = "running";
                int why = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                if (st == DownloadManager.STATUS_SUCCESSFUL) s = "done";
                else if (st == DownloadManager.STATUS_FAILED) s = "failed";
                else if (st == DownloadManager.STATUS_PAUSED) s = "paused";
                o.put("state", s);
                o.put("reason", String.valueOf(why));
                o.put("pct", total > 0 ? (int) (done * 100 / total) : 0);
            }
        } catch (Throwable t) {
            // بيفضل failed
        } finally {
            if (c != null) c.close();
        }
        call.resolve(o);
    }

    // فحص الملف اللي نزّلناه قبل شاشة التثبيت: موجود؟ حجمه معقول؟ نسخة أحدث من المتثبتة؟
    @PluginMethod
    public void verify(PluginCall call) {
        String name = call.getString("name", "er4-update.apk");
        JSObject o = new JSObject();
        o.put("ok", false);
        File f = apkFile(name);
        if (!f.exists()) { o.put("msg", "الملف مش موجود، التنزيل مكملش."); call.resolve(o); return; }
        long len = f.length();
        o.put("length", len);
        if (len < 1000000L) { o.put("msg", "الملف ناقص (" + len + " بايت)."); call.resolve(o); return; }
        try {
            android.content.pm.PackageManager pm = getContext().getPackageManager();
            android.content.pm.PackageInfo pi = pm.getPackageArchiveInfo(f.getAbsolutePath(), 0);
            if (pi == null) { o.put("msg", "الملف مش نسخة تثبيت سليمة."); call.resolve(o); return; }
            int code = Build.VERSION.SDK_INT >= 28 ? (int) pi.getLongVersionCode() : pi.versionCode;
            o.put("code", code);
            o.put("version", pi.versionName == null ? "" : pi.versionName);
            o.put("pkg", pi.packageName);
            if (!getContext().getPackageName().equals(pi.packageName)) { o.put("msg", "الملف ده مش بتاع التطبيق."); call.resolve(o); return; }
            android.content.pm.PackageInfo me = pm.getPackageInfo(getContext().getPackageName(), 0);
            int mine = Build.VERSION.SDK_INT >= 28 ? (int) me.getLongVersionCode() : me.versionCode;
            o.put("installed", mine);
            if (code <= mine) { o.put("msg", "الملف مش أحدث من النسخة المتثبتة."); call.resolve(o); return; }
            o.put("ok", true);
        } catch (Throwable t) {
            o.put("msg", "مش عارف أقرا الملف: " + t.getMessage());
        }
        call.resolve(o);
    }

    // فتح شاشة تثبيت أندرويد على الملف اللي نزّلناه.
    @PluginMethod
    public void install(PluginCall call) {
        String name = call.getString("name", "er4-update.apk");
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                boolean ok = true;
                try { ok = getContext().getPackageManager().canRequestPackageInstalls(); } catch (Throwable ignored) { }
                if (!ok) { call.reject("noinstall"); return; }
            }
            File f = apkFile(name);
            if (!f.exists() || f.length() < 1000000L) { call.reject("missing"); return; }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            // لازم نقدر نقرا الملف من الـFileProvider، وإلا شاشة التثبيت بتقفل في صمت.
            java.io.InputStream in = null;
            try {
                in = getContext().getContentResolver().openInputStream(uri);
                if (in == null) { call.reject("unreadable"); return; }
                in.read();
            } finally {
                try { if (in != null) in.close(); } catch (Throwable ignored) { }
            }
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, "application/vnd.android.package-archive");
            i.setClipData(android.content.ClipData.newRawUri("", uri));
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            if (getActivity() != null) getActivity().startActivity(i); else getContext().startActivity(i);
            JSObject o = new JSObject();
            o.put("ok", true);
            o.put("length", f.length());
            call.resolve(o);
        } catch (android.content.ActivityNotFoundException e) {
            call.reject("noinstaller");
        } catch (SecurityException e) {
            call.reject("denied");
        } catch (Throwable t) {
            call.reject("ex: " + t.getMessage());
        }
    }

    // الملف اللي نزّلناه قبل كده (لو التنزيل خلص والتطبيق اتقفل) — عشان الزرار يكمّل من غير تنزيل تاني.
    @PluginMethod
    public void hasApk(PluginCall call) {
        String name = call.getString("name", "er4-update.apk");
        File f = apkFile(name);
        JSObject o = new JSObject();
        o.put("ok", f.exists() && f.length() > 1000000L);
        call.resolve(o);
    }

    /** تنزيل وتثبيت التحديث جوه التطبيق نفسه: تنزيل على التخزين الداخلي، فحص الملف، وبعدين شاشة تثبيت أندرويد الرسمية. */
    @PluginMethod
    public void install2(PluginCall call) {
        final String url = call.getString("url");
        final String version = call.getString("version", "");
        final String sha = call.getString("sha256", "");
        if (url == null || !url.startsWith("https://")) { call.reject("badurl"); return; }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            boolean allowed = true;
            try { allowed = getContext().getPackageManager().canRequestPackageInstalls(); } catch (Throwable t) { allowed = true; }
            if (!allowed) {
                openUnknownSources();
                call.reject("noinstall");
                return;
            }
        }
        final PluginCall c = call;
        new Thread(new Runnable() { @Override public void run() {
            java.io.File f = null;
            try {
                File dir = new File(getContext().getFilesDir(), "updates");
                if (!dir.exists()) dir.mkdirs();
                String safe = (version == null || version.isEmpty()) ? "update" : version.replaceAll("[^0-9A-Za-z._-]", "_");
                f = new File(dir, "er4-" + safe + ".apk");
                if (f.exists() && !f.delete()) { /* ignore */ }
                java.net.HttpURLConnection conn = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
                conn.setConnectTimeout(20000);
                conn.setReadTimeout(40000);
                conn.setInstanceFollowRedirects(true);
                conn.setRequestProperty("User-Agent", "ER4-Updater");
                conn.connect();
                int code = conn.getResponseCode();
                if (code != 200) { c.reject("http:" + code); return; }
                long total = conn.getContentLengthLong();
                java.io.InputStream in = conn.getInputStream();
                java.io.FileOutputStream out = new java.io.FileOutputStream(f);
                byte[] buf = new byte[65536];
                long done = 0; int n; int last = -1;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    done += n;
                    if (total > 0) { int pct = (int) (done * 100 / total); if (pct != last) { last = pct; notifyPct(pct); } }
                }
                out.flush(); out.close(); in.close();
                conn.disconnect();

                // بصمة الملف لازم تطابق اللي في version.json قبل أي تثبيت.
                if (sha != null && sha.length() == 64) {
                    String got = sha256(f);
                    if (!got.equalsIgnoreCase(sha)) { c.reject("badsum"); return; }
                }
                android.content.pm.PackageManager pm = getContext().getPackageManager();
                android.content.pm.PackageInfo pi = pm.getPackageArchiveInfo(f.getAbsolutePath(), 0);
                if (pi == null) { c.reject("badapk"); return; }
                if (!getContext().getPackageName().equals(pi.packageName)) { c.reject("wrongapp"); return; }
                int newCode = Build.VERSION.SDK_INT >= 28 ? (int) pi.getLongVersionCode() : pi.versionCode;
                android.content.pm.PackageInfo me = pm.getPackageInfo(getContext().getPackageName(), 0);
                int mine = Build.VERSION.SDK_INT >= 28 ? (int) me.getLongVersionCode() : me.versionCode;
                if (newCode <= mine) { c.reject("older"); return; }
                notifyPct(100);

                // شاشة تثبيت أندرويد الرسمية على الملف اللي اتفحص. مسار PackageInstaller القديم كان بيبعت
                // PENDING_USER_ACTION ومحدش بيفتح الـIntent، فالشاشة ما كانتش بتظهر خالص.
                final java.io.File apk = f;
                final int code2 = newCode;
                new Handler(Looper.getMainLooper()).post(new Runnable() { @Override public void run() {
                    try {
                        installFile(apk);
                        com.getcapacitor.JSObject o2 = new com.getcapacitor.JSObject();
                        o2.put("ok", true);
                        o2.put("started", true);
                        o2.put("length", apk.length());
                        o2.put("code", code2);
                        c.resolve(o2);
                    } catch (android.content.ActivityNotFoundException anf) {
                        c.reject("noinstaller");
                    } catch (SecurityException se) {
                        c.reject("denied");
                    } catch (Throwable t) {
                        c.reject("ex: " + t.getMessage());
                    }
                } });
                return;
            } catch (SecurityException se) {
                // لو النظام رفض الـPackageInstaller: نرجّع لشاشة التثبيت العادية على نفس الملف.
                try { installFile(f); com.getcapacitor.JSObject o3 = new com.getcapacitor.JSObject(); o3.put("ok", true); o3.put("started", true); o3.put("fallback", true); c.resolve(o3); }
                catch (Throwable t) { c.reject("denied: " + se.getMessage()); }
            } catch (Throwable t) {
                c.reject("ex: " + t.getMessage());
            }
        } }).start();
    }

    /** بصمة sha256 للملف اللي نزّل. */
    private static String sha256(File f) throws Exception {
        java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
        java.io.FileInputStream in = new java.io.FileInputStream(f);
        try {
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
        } finally { try { in.close(); } catch (Throwable t) { /* ignore */ } }
        StringBuilder sb = new StringBuilder();
        for (byte b : md.digest()) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    private void installFile(File f) throws Exception {
        if (f == null || !f.exists() || f.length() < 1000000L) throw new Exception("missing");
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, "application/vnd.android.package-archive");
        i.setClipData(android.content.ClipData.newRawUri("", uri));
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        if (getActivity() != null) getActivity().startActivity(i); else getContext().startActivity(i);
    }

}
