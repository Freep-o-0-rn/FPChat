package ru.fpchat.location;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

public final class LocationService extends Service implements LocationListener {
    static final String STOP = "ru.fpchat.location.STOP";
    static boolean running;
    static String status = "Трансляция остановлена";
    private static final String CHANNEL = "sharing";
    private static final int NOTICE = 1;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final String writer = PointCipher.newToken();
    private LocationManager gps;
    private NotificationManager notices;
    private String ticket, key;
    private long deadline, lastRequest, revision;
    private boolean busy, claimed;
    private volatile boolean ended;
    private Location latest;

    @Override public IBinder onBind(Intent intent) { return null; }

    private Notification notification() {
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent view = PendingIntent.getActivity(this, 0, new Intent(this, ShareActivity.class), flags);
        PendingIntent stop = PendingIntent.getService(this, 1, new Intent(this, LocationService.class).setAction(STOP), flags);
        return new Notification.Builder(this, CHANNEL).setSmallIcon(R.drawable.pin)
                .setContentTitle("FPChat GPS").setContentText(status).setContentIntent(view)
                .setOnlyAlertOnce(true).setOngoing(true).setShowWhen(false)
                .addAction(new Notification.Action.Builder(null, "Остановить", stop).build()).build();
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || STOP.equals(intent.getAction())) {
            end("Передача остановлена на телефоне", true);return START_NOT_STICKY;
        }
        if (running || ended) return START_NOT_STICKY;
        ticket = intent.getStringExtra("ticket");
        key = intent.getStringExtra("key");
        gps = getSystemService(LocationManager.class);
        notices = getSystemService(NotificationManager.class);
        try {
            notices.createNotificationChannel(new NotificationChannel(CHANNEL, "Трансляция геопозиции", NotificationManager.IMPORTANCE_LOW));
            status = "Подключаемся к трансляции…";
            startForeground(NOTICE, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            if (!PointCipher.valid(ticket) || !PointCipher.valid(key) || !allowed()) {
                end("Проверьте разрешения, геолокацию и уведомления", false);return START_NOT_STICKY;
            }
            running = true;
            deadline = SystemClock.elapsedRealtime() + 120000;
            pump();
        } catch (RuntimeException ignored) {
            end("Не удалось запустить службу геолокации", false);
        }
        return START_NOT_STICKY;
    }

    private boolean granted(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean allowed() {
        return (granted(Manifest.permission.ACCESS_FINE_LOCATION) || granted(Manifest.permission.ACCESS_COARSE_LOCATION))
                && gps.isLocationEnabled() && notices.areNotificationsEnabled()
                && notices.getNotificationChannel(CHANNEL).getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    @SuppressLint("MissingPermission") // allowed() checks both runtime grants, with a second guard for GPS.
    private boolean subscribe() {
        boolean any = false;
        for (String provider : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER}) {
            if (provider.equals(LocationManager.GPS_PROVIDER) && !granted(Manifest.permission.ACCESS_FINE_LOCATION)) continue;
            if (!gps.isProviderEnabled(provider)) continue;
            try {
                gps.requestLocationUpdates(provider, 5000L, 0f, this, Looper.getMainLooper());
                any = true;
            } catch (SecurityException | IllegalArgumentException ignored) {}
        }
        return any;
    }

    @Override public void onLocationChanged(Location location) {
        long now = SystemClock.elapsedRealtimeNanos();
        if (ended || !claimed || !location.hasAccuracy() || now-location.getElapsedRealtimeNanos()>15000000000L) return;
        if (latest != null && (location.getElapsedRealtimeNanos() <= latest.getElapsedRealtimeNanos()
                || (location.getAccuracy() > latest.getAccuracy() * 2 && now-latest.getElapsedRealtimeNanos()<8000000000L))) return;
        latest = new Location(location);
        pump();
    }
    @Override public void onStatusChanged(String provider, int status, Bundle extras) {}
    @Override public void onProviderEnabled(String provider) {}
    @Override public void onProviderDisabled(String provider) { pump(); }

    private final Runnable poll = this::pump;

    private void pump() {
        if (ended) return;
        main.removeCallbacks(poll);
        long now = SystemClock.elapsedRealtime();
        if (now >= deadline || !allowed()) {
            end("Трансляция завершена или разрешение отозвано", true);return;
        }
        main.postDelayed(poll, Math.min(1000, deadline - now));
        if (busy) return;
        if (latest != null && now - latest.getElapsedRealtimeNanos()/1000000L > 15000) latest = null;
        if (lastRequest != 0 && now-lastRequest < (claimed && latest == null ? 15000 : 5000)) return;
        final Location sample = latest;
        latest = null;
        final String code = ticket, secret = key;
        final long version = revision;
        busy = true;
        lastRequest = now;
        worker.execute(() -> {
            try {
                JSONObject body = new JSONObject();
                if (code != null) body.put("writer", writer);
                else if (sample != null) {
                    String plain = new JSONObject().put("latitude", sample.getLatitude())
                            .put("longitude", sample.getLongitude()).put("accuracy", sample.getAccuracy()).toString();
                    String[] point = PointCipher.seal(secret, plain);
                    body.put("revision", version).put("point", new JSONObject().put("iv", point[0]).put("ciphertext", point[1]));
                }
                if (ended) return;
                JSONObject reply = code != null ? LocationApi.send("claim", code, body)
                        : LocationApi.send(sample == null ? "status" : "update", writer, body);
                long remaining = reply.getLong("remainingMs"), rev = reply.getLong("revision");
                boolean sent = reply.optBoolean("accepted");
                main.post(() -> {
                    if (ended) return;
                    busy = false;
                    revision = rev;
                    long until = now + Math.min(remaining, 86400000L);
                    deadline = claimed ? Math.min(deadline, until) : until;
                    if (!allowed() || SystemClock.elapsedRealtime() >= deadline) {
                        end("Трансляция завершена", true);return;
                    }
                    if (!claimed) {
                        claimed = true;ticket = null;
                        if (!subscribe()) { end("Включите точную геолокацию и GPS", true);return; }
                    }
                    show(sent ? "Геопозиция передаётся в фоне" : "Ожидаем свежую точку GPS");
                });
            } catch (LocationApi.Refused e) {
                main.post(() -> end("Трансляция недоступна или завершена", false));
            } catch (java.io.IOException transientError) {
                main.post(() -> { if (!ended) { busy = false;show("Нет связи. Повторяем подключение…"); } });
            } catch (Exception error) {
                main.post(() -> end("Не удалось отправить точку", true));
            }
        });
    }

    @SuppressLint("MissingPermission") // Only called for an ongoing service after checking notifications.
    private void show(String message) {
        if (ended || status.equals(message)) return;
        status = message;
        notices.notify(NOTICE, notification());
    }

    private void end(String reason, boolean notifyServer) {
        if (ended) return;
        ended = true;
        running = false;
        status = reason;
        main.removeCallbacksAndMessages(null);
        if (gps != null) gps.removeUpdates(this);
        latest = null;key = ticket = null;
        stopForeground(STOP_FOREGROUND_REMOVE);
        if (notifyServer && lastRequest != 0) worker.execute(() -> {
            try { LocationApi.send("stop", writer, new JSONObject()); }
            catch (Exception ignored) { /* Device has already stopped and cannot resume. */ }
        });
        worker.shutdown();
        stopSelf();
    }

    @Override public void onDestroy() {
        end("Передача на телефоне остановлена", true);
        super.onDestroy();
    }
}
