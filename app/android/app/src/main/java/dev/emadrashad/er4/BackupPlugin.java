package dev.emadrashad.er4;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;

import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.OutputStream;

/** Backup into a folder the user picks once (works with a Drive folder through the system picker) + sharing a file out of the app. */
@CapacitorPlugin(name = "Backup")
public class BackupPlugin extends Plugin {
    static final String PREFS = "er4_backup";

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private Uri tree() {
        String s = prefs().getString("tree", "");
        return s.isEmpty() ? null : Uri.parse(s);
    }

    @PluginMethod
    public void pickFolder(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, i, "folderPicked");
    }

    @ActivityCallback
    private void folderPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null || data.getData() == null) {
            call.reject("cancelled");
            return;
        }
        Uri uri = data.getData();
        try {
            getContext().getContentResolver().takePersistableUriPermission(uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        } catch (Exception ignored) { /* some providers grant only this session */ }
        prefs().edit().putString("tree", uri.toString()).putString("label", label(uri)).apply();
        JSObject o = new JSObject();
        o.put("ok", true);
        o.put("name", label(uri));
        call.resolve(o);
    }

    private String label(Uri uri) {
        try {
            String id = DocumentsContract.getTreeDocumentId(uri);
            int i = id.lastIndexOf(':');
            String tail = i >= 0 ? id.substring(i + 1) : id;
            if (tail == null || tail.isEmpty()) return "Drive";
            return tail.substring(tail.lastIndexOf('/') + 1);
        } catch (Exception e) {
            return "Folder";
        }
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject o = new JSObject();
        Uri t = tree();
        o.put("ok", t != null);
        o.put("name", prefs().getString("label", ""));
        o.put("last", prefs().getLong("last", 0));
        call.resolve(o);
    }

    /** إصدار الـAPK المثبت على الموبايل — بيتعرض في الإعدادات تحت سطر النسخة. */
    @PluginMethod
    public void apkVersion(PluginCall call) {
        JSObject o = new JSObject();
        try {
            android.content.pm.PackageInfo pi = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            o.put("name", pi.versionName == null ? "" : pi.versionName);
            o.put("code", android.os.Build.VERSION.SDK_INT >= 28 ? (int) pi.getLongVersionCode() : pi.versionCode);
        } catch (Exception e) {
            // غير معروف — الواجهة بتخفي السطر
        }
        call.resolve(o);
    }

    @PluginMethod
    public void forget(PluginCall call) {
        prefs().edit().remove("tree").remove("label").apply();
        JSObject o = new JSObject();
        o.put("ok", false);
        call.resolve(o);
    }

    /** Writes (or overwrites) one file inside the picked folder. */
    @PluginMethod
    public void save(PluginCall call) {
        Uri tree = tree();
        String name = call.getString("name", "er4-backup.json");
        String content = call.getString("content", "");
        if (tree == null) { call.reject("no-folder"); return; }
        try {
            ContentResolver cr = getContext().getContentResolver();
            String treeId = DocumentsContract.getTreeDocumentId(tree);
            Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, treeId);
            Cursor c = cr.query(children, new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME}, null, null, null);
            String oldId = null;
            if (c != null) {
                while (c.moveToNext()) {
                    if (name.equals(c.getString(1))) { oldId = c.getString(0); break; }
                }
                c.close();
            }
            if (oldId != null) {
                try { DocumentsContract.deleteDocument(cr, DocumentsContract.buildDocumentUriUsingTree(tree, oldId)); } catch (Exception ignored) { }
            }
            Uri parent = DocumentsContract.buildDocumentUriUsingTree(tree, treeId);
            Uri doc = DocumentsContract.createDocument(cr, parent, "application/json", name);
            if (doc == null) { call.reject("create-failed"); return; }
            OutputStream os = cr.openOutputStream(doc, "wt");
            if (os == null) { call.reject("open-failed"); return; }
            os.write(content.getBytes("UTF-8"));
            os.flush();
            os.close();
            prefs().edit().putLong("last", System.currentTimeMillis()).apply();
            JSObject o = new JSObject();
            o.put("ok", true);
            o.put("name", name);
            call.resolve(o);
        } catch (Exception e) {
            call.reject("save-failed: " + e.getMessage());
        }
    }

    /** Hands a generated file (base64) to the Android share sheet: WhatsApp, Drive, anything. */
    @PluginMethod
    public void share(PluginCall call) {
        String name = call.getString("name", "file");
        String mime = call.getString("mime", "application/octet-stream");
        String b64 = call.getString("base64", "");
        String text = call.getString("text", null);
        try {
            File dir = new File(getContext().getCacheDir(), "share");
            if (!dir.exists()) dir.mkdirs();
            File out = new File(dir, name);
            if (b64 != null && !b64.isEmpty()) {
                byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
                java.io.FileOutputStream fos = new java.io.FileOutputStream(out);
                fos.write(bytes);
                fos.close();
            }
            Intent send = new Intent(Intent.ACTION_SEND);
            if (out.exists()) {
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", out);
                send.setType(mime);
                send.putExtra(Intent.EXTRA_STREAM, uri);
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } else {
                send.setType("text/plain");
            }
            if (text != null) send.putExtra(Intent.EXTRA_TEXT, text);
            Intent chooser = Intent.createChooser(send, name);
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(chooser);
            JSObject o = new JSObject();
            o.put("ok", true);
            call.resolve(o);
        } catch (Exception e) {
            call.reject("share-failed: " + e.getMessage());
        }
    }
}
