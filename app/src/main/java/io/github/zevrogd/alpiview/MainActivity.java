package io.github.zevrogd.alpiview;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.*;
import java.nio.file.Files;

public class MainActivity extends Activity {
    private ValueCallback<Uri[]> picker;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        WebView web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.setFitsSystemWindows(true);
        web.addJavascriptInterface(this, "App");
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (picker != null) picker.onReceiveValue(null);
                picker = cb;
                // GPX and TCX have no reliable MIME type, so allow any file
                startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).setType("*/*"), 1);
                return true;
            }
        });
        setContentView(web);
        getWindow().setStatusBarColor(0xFFF3F7FA);
        getWindow().setNavigationBarColor(0xFFF3F7FA);
        getWindow().getDecorView().setBackgroundColor(0xFFF3F7FA);
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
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
