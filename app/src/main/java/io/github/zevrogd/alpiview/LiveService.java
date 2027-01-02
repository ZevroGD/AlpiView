package io.github.zevrogd.alpiview;

import android.app.*;
import android.content.Intent;
import android.location.*;
import android.os.*;
import java.net.HttpURLConnection;
import java.net.URL;

/** Sends the position to friends every 30 seconds, also with the screen off. Ends by itself. */
public class LiveService extends Service implements LocationListener {
    private static final String API = "https://alpiview.alpiview-3496f2.workers.dev";
    static volatile boolean running;
    static volatile Location here;
    private HandlerThread thread;
    private Handler work;
    private PowerManager.WakeLock lock;
    private String token;
    private long until;
    private int idle;

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (System.currentTimeMillis() > until) { stopSelf(); return; }
            // twice in a row, so a restart of both services has time to bring recording back
            idle = RecordService.running ? 0 : idle + 1;
            if (idle > 1) { stopSelf(); return; }
            Location l = here;
            // an old fix would show friends a place you have already left
            if (l != null && System.currentTimeMillis() - l.getTime() < 120000
                    && post("{\"action\":\"live_send\",\"lat\":" + l.getLatitude() + ",\"lon\":" + l.getLongitude() + "}") == 401) {
                stopSelf();
                return;
            }
            work.postDelayed(this, l == null ? 5000 : 30000);
        }
    };

    private int post(String body) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(API).openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(15000);
            c.setDoOutput(true);
            c.setRequestProperty("content-type", "application/json");
            c.setRequestProperty("authorization", "Bearer " + token);
            c.getOutputStream().write(body.getBytes("UTF-8"));
            int code = c.getResponseCode();
            c.disconnect();
            return code;
        } catch (Exception e) {
            return 0;
        }
    }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        if (i == null || "stop".equals(i.getAction())) { stopSelf(); return START_NOT_STICKY; }
        token = i.getStringExtra("token");
        until = i.getLongExtra("until", 0);
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("live", "Live location", NotificationManager.IMPORTANCE_LOW));
        PendingIntent stop = PendingIntent.getService(this, 1, new Intent(this, LiveService.class).setAction("stop"), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, "live")
                .setContentTitle("AlpiView is sharing your location with friends")
                .setSmallIcon(R.drawable.ic_mono)
                .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE))
                .addAction(new Notification.Action.Builder(null, "Stop", stop).build())
                .build();
        try {
            startForeground(2, n);
            if (!running) {
                getSystemService(LocationManager.class).requestLocationUpdates(LocationManager.GPS_PROVIDER, 10000, 0, this);
                lock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "alpiview:live");
                lock.acquire(9 * 60 * 60 * 1000L);
                thread = new HandlerThread("live");
                thread.start();
                work = new Handler(thread.getLooper());
                work.post(tick);
                running = true;
            }
        } catch (SecurityException e) {
            stopSelf();
        }
        // restarted by the system with the same token and end time
        return START_REDELIVER_INTENT;
    }

    @Override public void onLocationChanged(Location l) {
        if (l.getAccuracy() <= 100) here = l;
    }

    @Override public void onProviderEnabled(String p) { }
    @Override public void onProviderDisabled(String p) { }
    @Override public void onStatusChanged(String p, int s, Bundle b) { }

    @Override public void onDestroy() {
        getSystemService(LocationManager.class).removeUpdates(this);
        if (work != null) {
            work.removeCallbacks(tick);
            // same thread as the sends, so the removal always arrives last
            work.post(() -> post("{\"action\":\"live_stop\"}"));
            thread.quitSafely();
        }
        if (lock != null && lock.isHeld()) lock.release();
        running = false;
        here = null;
    }

    @Override public IBinder onBind(Intent i) { return null; }
}
