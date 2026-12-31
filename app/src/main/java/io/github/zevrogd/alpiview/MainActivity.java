package io.github.zevrogd.alpiview;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.*;
import java.io.File;
import java.nio.file.Files;

public class MainActivity extends Activity {
    private ValueCallback<Uri[]> picker;
    private WebView page;
    private final Updater updater = new Updater(this);

    private PermissionRequest camera;

    @Override public void onRequestPermissionsResult(int req, String[] names, int[] results) {
        if (req != 3 || camera == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
            camera.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        } else {
            camera.deny();
        }
        camera = null;
    }

    @Override protected void onStart() {
        super.onStart();
        updater.check();
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        updater.result(intent);
    }

    @Override public void onBackPressed() {
        page.evaluateJavascript("back()", handled -> { if (!"true".equals(handled)) finish(); });
    }

    @JavascriptInterface public boolean dark() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    @JavascriptInterface public void bars(String color, boolean light) {
        runOnUiThread(() -> {
            int c = Color.parseColor(color);
            getWindow().setStatusBarColor(c);
            getWindow().setNavigationBarColor(c);
            getWindow().getDecorView().setBackgroundColor(c);
            getWindow().getDecorView().setSystemUiVisibility(light
                    ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0);
        });
    }

    private File data(String name) {
        return new File(getFilesDir(), "s-" + name.replaceAll("[^a-z0-9]", "") + ".json");
    }

    @JavascriptInterface public String read(String name) {
        try { return new String(Files.readAllBytes(data(name).toPath()), "UTF-8"); }
        catch (Exception e) { return ""; }
    }

    @JavascriptInterface public boolean write(String name, String body) {
        try {
            File tmp = new File(getFilesDir(), "tmp");
            Files.write(tmp.toPath(), body.getBytes("UTF-8"));
            return tmp.renameTo(data(name));
        } catch (Exception e) { return false; }
    }

    @JavascriptInterface public void delete(String name) { data(name).delete(); }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        WebView web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        page = web;
        web.setFitsSystemWindows(true);
        web.addJavascriptInterface(this, "App");
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest r) {
                // the only page is our own, and the camera is all it may ask for (QR scanner)
                if (!java.util.Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) {
                    r.deny();
                } else if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                } else {
                    camera = r;
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, 3);
                }
            }

            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (picker != null) picker.onReceiveValue(null);
                picker = cb;
                // GPX and TCX have no reliable MIME type, so allow any file
                startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).setType("*/*"), 1);
                return true;
            }
        });
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        if (req != 1 || picker == null) return;
        picker.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
        picker = null;
    }

    @JavascriptInterface public void start() {
        runOnUiThread(() -> {
            if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION, "android.permission.POST_NOTIFICATIONS"}, 2);
                return; // tap Record again after allowing
            }
            startForegroundService(new Intent(this, RecordService.class).putExtra("new", true));
        });
    }

    @JavascriptInterface public void stop() { stopService(new Intent(this, RecordService.class)); }

    @JavascriptInterface public boolean recording() { return RecordService.running; }

    @JavascriptInterface public String track() {
        try {
            String body = new String(Files.readAllBytes(RecordService.file(this).toPath()), "UTF-8");
            return "<gpx><trk><trkseg>" + body + "</trkseg></trk></gpx>";
        } catch (Exception e) {
            return "";
        }
    }
}
