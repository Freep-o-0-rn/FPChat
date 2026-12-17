package ru.fpchat.location;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

public final class ShareActivity extends Activity {
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private TextView message;
    private Button action;
    private String ticket, key, preview;
    private int generation;
    private boolean confirming;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        ScrollView root = new ScrollView(this);
        root.setBackgroundColor(Color.rgb(242, 246, 251));
        root.setFitsSystemWindows(true);
        LinearLayout stack = new LinearLayout(this);
        int pad = Math.round(24 * getResources().getDisplayMetrics().density);
        stack.setOrientation(LinearLayout.VERTICAL);
        stack.setPadding(pad, pad * 2, pad, pad * 2);
        TextView title = new TextView(this);
        title.setText("FPChat GPS");
        title.setTextSize(26);
        title.setTextColor(Color.rgb(20, 103, 177));
        message = new TextView(this);
        message.setTextSize(17);
        message.setLineSpacing(4, 1.15f);
        message.setPadding(0, pad, 0, pad);
        action = new Button(this);
        action.setGravity(Gravity.CENTER);
        action.setAllCaps(false);
        action.setFilterTouchesWhenObscured(true);
        stack.addView(title);
        stack.addView(message);
        stack.addView(action);
        root.addView(stack);
        setContentView(root);
        handle(getIntent());
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handle(intent);
    }

    private void handle(Intent intent) {
        ui.removeCallbacksAndMessages(null);
        setIntent(new Intent());
        int request = ++generation;
        ticket = key = preview = null;
        confirming = false;
        if (LocationService.running) { showService(); return; }
        if (!Intent.ACTION_VIEW.equals(intent.getAction()) || !"fpchatgps://share/".equals(intent.getDataString())
                || !PointCipher.valid(intent.getStringExtra("ticket")) || !PointCipher.valid(intent.getStringExtra("key"))) {
            note("Начните трансляцию на fpchat.ru. В сообщении нажмите «В фоне», затем «Открыть FPChat GPS».");
            return;
        }
        ticket = intent.getStringExtra("ticket");
        key = intent.getStringExtra("key");
        String token = ticket;
        note("Проверяем трансляцию…");
        worker.execute(() -> {
            try {
                JSONObject info = LocationApi.send("preview", token, new JSONObject());
                String text = "Ваше имя в FPChat\n" + info.getString("author") +
                        "\n\nКто увидит точку\n" + info.getString("audience") +
                        "\n\nДо конца около " + (info.getLong("remainingMs")+59999)/60000 +
                        " мин. Геопозиция будет передаваться и при блокировке экрана. " +
                        "Подтвердите, только если сами открыли эту трансляцию в FPChat.";
                ui.post(() -> {
                    if (isDestroyed() || generation != request) return;
                    preview = text;
                    showConfirmation("");
                });
            } catch (Exception ignored) {
                ui.post(() -> {
                    if (!isDestroyed() && generation == request)
                        note("Не удалось подтвердить трансляцию. Проверьте сеть и откройте «В фоне» заново.");
                });
            }
        });
    }

    private void note(String text) {
        message.setText(text);
        action.setVisibility(Button.GONE);
    }

    private void showConfirmation(String hint) {
        confirming = false;
        message.setText(hint + preview);
        action.setText("Передавать мою геопозицию");
        action.setVisibility(Button.VISIBLE);
        action.setOnClickListener(v -> {
            if (confirming || preview == null || LocationService.running) return;
            confirming = true;
            authorize(true);
        });
    }

    private boolean granted(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    private void authorize(boolean ask) {
        if (Build.VERSION.SDK_INT >= 33 && !granted(Manifest.permission.POST_NOTIFICATIONS) && ask) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
            return;
        }
        if (!getSystemService(NotificationManager.class).areNotificationsEnabled()) {
            showConfirmation("Включите уведомления FPChat GPS для доступа к кнопке остановки.\n\n");return;
        }
        if (!granted(Manifest.permission.ACCESS_FINE_LOCATION) && !granted(Manifest.permission.ACCESS_COARSE_LOCATION)) {
            if (ask) requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION}, 2);
            else showConfirmation("Разрешите геолокацию при использовании приложения.\n\n");
            return;
        }
        if (!getSystemService(LocationManager.class).isLocationEnabled()) {
            showConfirmation("Включите геолокацию на телефоне.\n\n");return;
        }
        try {
            startForegroundService(new Intent(this, LocationService.class)
                    .putExtra("ticket", ticket).putExtra("key", key));
            ticket = key = preview = null;
            note("Подключаемся…");
            ui.postDelayed(this::showService, 500);
        } catch (RuntimeException ignored) {
            showConfirmation("Не удалось запустить службу. Повторите, пока приложение открыто.\n\n");
        }
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        super.onRequestPermissionsResult(code, names, results);
        if (confirming && ticket != null) authorize(code == 1 && granted(Manifest.permission.POST_NOTIFICATIONS));
    }

    private void showService() {
        if (ticket != null) return;
        if (isDestroyed() || preview != null) return;
        note(LocationService.status);
        if (!LocationService.running) return;
        action.setVisibility(Button.VISIBLE);
        action.setText("Остановить трансляцию");
        action.setOnClickListener(v -> {
            if (LocationService.running) startService(new Intent(this, LocationService.class).setAction(LocationService.STOP));
        });
        ui.postDelayed(this::showService, 1000);
    }

    @Override protected void onDestroy() {
        generation++;
        worker.shutdownNow();
        ui.removeCallbacksAndMessages(null);
        super.onDestroy();
    }
}
