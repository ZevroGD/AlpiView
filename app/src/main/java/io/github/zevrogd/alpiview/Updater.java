package io.github.zevrogd.alpiview;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.provider.Settings;
import android.widget.Toast;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Scanner;
import org.json.JSONObject;

/** Looks for a newer GitHub release when the app is opened and installs it if the user agrees. */
class Updater {
    static final String RESULT = "alpiview.INSTALL";
    private static final String REPO = "https://github.com/ZevroGD/AlpiView";
    private final Activity activity;
    // other apps can start this activity, so installer results must prove they come from our own request
    private final String secret = java.util.UUID.randomUUID().toString();
    private long checked;
    private int waiting; // build to install once "install unknown apps" has been allowed
    private boolean busy;

    Updater(Activity a) { activity = a; }

    void check() {
        if (waiting > 0 && activity.getPackageManager().canRequestPackageInstalls()) {
            int build = waiting;
            waiting = 0;
            download(build);
            return;
        }
        // opening the file picker and coming back should not ask again
        if (busy || System.currentTimeMillis() - checked < 600_000) return;
        checked = System.currentTimeMillis();
        new Thread(() -> {
            try (InputStream in = open("https://api.github.com/repos/ZevroGD/AlpiView/releases/latest");
                 Scanner text = new Scanner(in, "UTF-8").useDelimiter("\\A")) {
                JSONObject release = new JSONObject(text.next());
                int latest = Integer.parseInt(release.getString("tag_name").replace("build-", ""));
                int mine = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionCode;
                if (latest > mine) activity.runOnUiThread(() -> ask(latest, release.optString("name"), release.optString("body")));
            } catch (Exception ignored) {
                // offline or rate limited: try again at the next opening
            }
        }).start();
    }

    private static InputStream open(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(10_000);
        c.setReadTimeout(20_000);
        c.setRequestProperty("User-Agent", "AlpiView");
        return c.getInputStream();
    }

    private void ask(int build, String name, String notes) {
        // installing restarts the app, which would cut off a recording
        if (activity.isFinishing() || RecordService.running) return;
        ((MainActivity) activity).offer(build, name, notes);
    }

    /** Called when the user taps Update in the app's own prompt. */
    void start(int build) {
        if (RecordService.running) return;
        if (activity.getPackageManager().canRequestPackageInstalls()) {
            download(build);
        } else {
            waiting = build;
            activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + activity.getPackageName())));
        }
    }

    private void toast(String s) {
        activity.runOnUiThread(() -> Toast.makeText(activity, s, Toast.LENGTH_LONG).show());
    }

    private void download(int build) {
        busy = true;
        toast("Downloading update…");
        new Thread(() -> {
            try {
                PackageInstaller installer = activity.getPackageManager().getPackageInstaller();
                int id = installer.createSession(new PackageInstaller.SessionParams(
                        PackageInstaller.SessionParams.MODE_FULL_INSTALL));
                try (PackageInstaller.Session session = installer.openSession(id)) {
                    try (InputStream in = open(REPO + "/releases/download/build-" + build + "/AlpiView.apk");
                         OutputStream out = session.openWrite("apk", 0, -1)) {
                        byte[] buf = new byte[65536];
                        for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                        session.fsync(out);
                    }
                    Intent back = new Intent(activity, MainActivity.class).setAction(RESULT).putExtra("secret", secret);
                    session.commit(PendingIntent.getActivity(activity, 0, back,
                            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE).getIntentSender());
                }
            } catch (Exception e) {
                toast("Update failed. It will be offered again next time.");
            }
            busy = false;
        }).start();
    }

    /** The installer answers through the activity: show its confirmation screen or report failure. */
    void result(Intent i) {
        if (!RESULT.equals(i.getAction()) || !secret.equals(i.getStringExtra("secret"))) return;
        int status = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            activity.startActivity((Intent) i.getParcelableExtra(Intent.EXTRA_INTENT));
        } else if (status != PackageInstaller.STATUS_SUCCESS && status != PackageInstaller.STATUS_FAILURE_ABORTED) {
            toast("Update failed: " + i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
        }
    }
}
