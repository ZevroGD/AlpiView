package io.github.zevrogd.alpiview;

import android.app.*;
import android.content.Context;
import android.content.Intent;
import android.location.*;
import android.os.*;
import java.io.*;
import java.time.Instant;

public class RecordService extends Service implements LocationListener {
    static volatile boolean running;
    private PowerManager.WakeLock lock;

    static File file(Context c) {
        String name = c.getSharedPreferences("rec", 0).getString("file", "none");
        return new File(c.getFilesDir(), name);
    }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        // a restart by the system has no intent and keeps writing to the same file
        if (i != null && i.getBooleanExtra("new", false) && !running)
            getSharedPreferences("rec", 0).edit().putString("file", "rec-" + System.currentTimeMillis()).commit();
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("rec", "Recording", NotificationManager.IMPORTANCE_LOW));
        Notification n = new Notification.Builder(this, "rec")
                .setContentTitle("AlpiView is recording")
                .setSmallIcon(R.drawable.ic_mono)
                .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE))
                .build();
        try {
            startForeground(1, n);
            if (!running) {
                getSystemService(LocationManager.class).requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000, 0, this);
                lock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "alpiview:rec");
                lock.acquire(12 * 60 * 60 * 1000L);
                running = true;
            }
        } catch (SecurityException e) {
            stopSelf();
        }
        return START_STICKY;
    }

    @Override public void onLocationChanged(Location l) {
        if (l.getAccuracy() > 40) return;
        try (FileWriter w = new FileWriter(file(this), true)) {
            w.write("<trkpt lat=\"" + l.getLatitude() + "\" lon=\"" + l.getLongitude() + "\">"
                    + (l.hasAltitude() ? "<ele>" + l.getAltitude() + "</ele>" : "") + "<time>"
                    + Instant.ofEpochMilli(l.getTime()) + "</time></trkpt>\n");
        } catch (IOException ignored) { }
    }

    @Override public void onProviderEnabled(String p) { }
    @Override public void onProviderDisabled(String p) { }
    @Override public void onStatusChanged(String p, int s, Bundle b) { }

    @Override public void onDestroy() {
        getSystemService(LocationManager.class).removeUpdates(this);
        if (lock != null && lock.isHeld()) lock.release();
        running = false;
    }

    @Override public IBinder onBind(Intent i) { return null; }
}
