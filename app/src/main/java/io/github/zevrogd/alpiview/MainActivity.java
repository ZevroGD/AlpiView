package io.github.zevrogd.alpiview;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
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

    /** Shows the update prompt inside the page, waiting if the page is still loading. */
    void offer(int build, String name, String notes) {
        page.evaluateJavascript("window.showUpdate ? (showUpdate(" + build + "," + org.json.JSONObject.quote(name) + "," + org.json.JSONObject.quote(notes) + "), 1) : 0", shown -> {
            if (!"1".equals(shown) && !isDestroyed()) page.postDelayed(() -> offer(build, name, notes), 500);
        });
    }

    @JavascriptInterface public String version() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; }
        catch (Exception e) { return ""; }
    }

    @JavascriptInterface public void update(int build) { runOnUiThread(() -> updater.start(build)); }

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
            // remember the theme, so the next start is painted in it from the first frame
            getPreferences(MODE_PRIVATE).edit().putInt("bg", c).apply();
            if (Build.VERSION.SDK_INT >= 33) getSplashScreen().setSplashScreenTheme(themeFor(c));
            page.setBackgroundColor(c);
            getWindow().getDecorView().setSystemUiVisibility(light
                    ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0);
        });
    }

    private static int themeFor(int color) {
        switch (color) {
            case 0xFF14222E: return R.style.Night;
            case 0xFF000000: return R.style.Black;
            case 0xFFDFF1F4: return R.style.Glacier;
            case 0xFF2A1B33: return R.style.Alpen;
            default: return R.style.Snow;
        }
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
        int bg = getPreferences(MODE_PRIVATE).getInt("bg", 0xFF14222E);
        setTheme(themeFor(bg));
        super.onCreate(b);
        WebView web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        page = web;
        web.setFitsSystemWindows(true);
        web.addJavascriptInterface(this, "App");
        // the page can use the App bridge, so no other page may ever be loaded here: links open in the browser
        web.setWebViewClient(new WebViewClient() {
            // shown only once every script has built its part, or the half-made screen flashes by
            @Override public void onPageFinished(WebView v, String url) {
                v.postDelayed(() -> v.setVisibility(View.VISIBLE), 150);
            }

            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if ("https".equals(r.getUrl().getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception ignored) { }
                }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            // without this, a video that has not started yet shows Android's grey play picture
            @Override public Bitmap getDefaultVideoPoster() {
                return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888);
            }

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
        // hidden until the page has finished loading; the timeout is only a safety net
        web.setBackgroundColor(bg);
        web.setVisibility(View.INVISIBLE);
        web.postDelayed(() -> web.setVisibility(View.VISIBLE), 3000);
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        if (req == 2) {
            File ready = new File(getCacheDir(), "backup");
            if (res == RESULT_OK && data != null && data.getData() != null) {
                String said = "Backup saved";
                try (java.io.OutputStream out = getContentResolver().openOutputStream(data.getData())) {
                    Files.copy(ready.toPath(), out);
                } catch (Exception e) {
                    said = "Could not save the backup";
                }
                android.widget.Toast.makeText(this, said, android.widget.Toast.LENGTH_LONG).show();
            }
            ready.delete();
            return;
        }
        if (req == 3) {
            if (res != RESULT_OK || data == null || data.getData() == null) return;
            try {
                // keeps the right to rewrite this one file after restarts
                getContentResolver().takePersistableUriPermission(data.getData(),
                        Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                getSharedPreferences("auto", 0).edit().putString("uri", data.getData().toString()).apply();
                page.evaluateJavascript("window.autoPicked && autoPicked()", null);
            } catch (SecurityException e) {
                android.widget.Toast.makeText(this, "That place does not allow automatic saving", android.widget.Toast.LENGTH_LONG).show();
            }
            return;
        }
        if (req != 1 || picker == null) return;
        picker.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
        picker = null;
    }

    @JavascriptInterface public boolean autoOn() { return getSharedPreferences("auto", 0).contains("uri"); }

    @JavascriptInterface public void autoPick(String name) {
        runOnUiThread(() -> startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE).setType("application/gzip").putExtra(Intent.EXTRA_TITLE, name), 3));
    }

    /** Rewrites the chosen file without asking. */
    @JavascriptInterface public boolean autoWrite(String base64) {
        String uri = getSharedPreferences("auto", 0).getString("uri", null);
        if (uri == null) return false;
        try (java.io.OutputStream out = getContentResolver().openOutputStream(Uri.parse(uri), "wt")) {
            out.write(android.util.Base64.decode(base64, android.util.Base64.DEFAULT));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @JavascriptInterface public void autoOff() {
        String uri = getSharedPreferences("auto", 0).getString("uri", null);
        if (uri != null) try {
            getContentResolver().releasePersistableUriPermission(Uri.parse(uri),
                    Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        } catch (SecurityException ignored) { }
        getSharedPreferences("auto", 0).edit().clear().apply();
    }

    /** Holds the file in the cache while the person picks where it goes, for example Google Drive. */
    @JavascriptInterface public boolean saveBackup(String base64, String name) {
        try {
            Files.write(new File(getCacheDir(), "backup").toPath(), android.util.Base64.decode(base64, android.util.Base64.DEFAULT));
        } catch (Exception e) {
            return false;
        }
        runOnUiThread(() -> startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE).setType("application/gzip").putExtra(Intent.EXTRA_TITLE, name), 2));
        return true;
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

    @JavascriptInterface public void liveStart(String token) {
        runOnUiThread(() -> {
            if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION, "android.permission.POST_NOTIFICATIONS"}, 2);
                return;
            }
            startForegroundService(new Intent(this, LiveService.class).putExtra("token", token)
                    .putExtra("until", System.currentTimeMillis() + 8 * 60 * 60 * 1000L));
        });
    }

    @JavascriptInterface public void liveStop() { stopService(new Intent(this, LiveService.class)); }

    @JavascriptInterface public boolean liveOn() { return LiveService.running; }

    @JavascriptInterface public String liveHere() {
        android.location.Location l = LiveService.here;
        return l == null ? "" : l.getLatitude() + "," + l.getLongitude();
    }

    // own position for the map, only while the app is on screen; it stays on the phone
    private volatile android.location.Location spot;
    private final android.location.LocationListener watcher = new android.location.LocationListener() {
        @Override public void onLocationChanged(android.location.Location l) {
            // a coarse network fix must not override a recent, better GPS one
            if (spot == null || l.getAccuracy() <= spot.getAccuracy() || l.getTime() - spot.getTime() > 10000) spot = l;
        }
        @Override public void onProviderEnabled(String p) { }
        @Override public void onProviderDisabled(String p) { }
        @Override public void onStatusChanged(String p, int s, Bundle b) { }
    };

    @Override protected void onResume() {
        super.onResume();
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            if (!getSharedPreferences("here", 0).getBoolean("asked", false)) {
                getSharedPreferences("here", 0).edit().putBoolean("asked", true).apply();
                requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, 4);
            }
            return;
        }
        android.location.LocationManager lm = getSystemService(android.location.LocationManager.class);
        for (String p : new String[]{android.location.LocationManager.GPS_PROVIDER, android.location.LocationManager.NETWORK_PROVIDER})
            if (lm.getAllProviders().contains(p)) lm.requestLocationUpdates(p, 3000, 0, watcher);
    }

    @Override protected void onPause() {
        getSystemService(android.location.LocationManager.class).removeUpdates(watcher);
        super.onPause();
    }

    @JavascriptInterface public String here() {
        android.location.Location l = spot;
        return l == null ? "" : l.getLatitude() + "," + l.getLongitude();
    }

    @JavascriptInterface public void stop() { stopService(new Intent(this, RecordService.class)); }

    @JavascriptInterface public boolean recording() { return RecordService.running; }

    // raw recordings stay on the phone; "done" marks the ones already turned into sessions
    private java.util.Set<String> done() {
        return new java.util.HashSet<>(getSharedPreferences("rec", 0).getStringSet("done", new java.util.HashSet<>()));
    }

    @JavascriptInterface public String recordings() {
        java.util.Set<String> done = done();
        String active = RecordService.running ? RecordService.file(this).getName() : "";
        org.json.JSONArray out = new org.json.JSONArray();
        String[] names = getFilesDir().list();
        if (names != null) for (String n : names)
            if (n.matches("rec-[0-9]+") && !done.contains(n) && !n.equals(active)) out.put(n);
        return out.toString();
    }

    @JavascriptInterface public String raw(String name) {
        if (!name.matches("rec-[0-9]+")) return "";
        try {
            String body = new String(Files.readAllBytes(new File(getFilesDir(), name).toPath()), "UTF-8");
            return "<gpx><trk><trkseg>" + body + "</trkseg></trk></gpx>";
        } catch (Exception e) {
            return "";
        }
    }

    @JavascriptInterface public void processed(String name) {
        java.util.Set<String> done = done();
        done.add(name);
        getSharedPreferences("rec", 0).edit().putStringSet("done", done).apply();
    }

    @JavascriptInterface public void discard(String name) {
        if (name.matches("rec-[0-9]+")) new File(getFilesDir(), name).delete();
    }

    /** The app's system page, where HyperOS keeps its battery saver and autostart switches. */
    @JavascriptInterface public void appSettings() {
        startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + getPackageName())));
    }

    @JavascriptInterface public boolean unrestricted() {
        return getSystemService(android.os.PowerManager.class).isIgnoringBatteryOptimizations(getPackageName());
    }

    /** Android's own one-tap question; the app's settings page if a phone does not offer it. */
    @JavascriptInterface public void unrestrict() {
        runOnUiThread(() -> {
            try {
                startActivity(new Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                        Uri.parse("package:" + getPackageName())));
            } catch (Exception e) { appSettings(); }
        });
    }

    @JavascriptInterface public String track() {
        try {
            String body = new String(Files.readAllBytes(RecordService.file(this).toPath()), "UTF-8");
            return "<gpx><trk><trkseg>" + body + "</trkseg></trk></gpx>";
        } catch (Exception e) {
            return "";
        }
    }
}
