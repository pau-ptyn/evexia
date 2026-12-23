package com.evexia.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

/** Counts steps while other apps are open or the screen is off. Android wants a notification for that. */
public class StepService extends Service implements SensorEventListener {

    private static final String TAG = "Steps";
    private static final String ACTION_STOP = "com.evexia.app.STOP_STEPS";
    private static final String CHANNEL = "steps";
    private static final int NOTIFICATION = 1;
    /** With our screen closed, the sensor may keep its readings this long. It saves battery. */
    private static final int LATE_US = 60_000_000;

    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    // Only used on the main thread.
    private static StepService running;
    private static boolean screenOpen;
    /** Android was asked to start the service and has not done it yet. A second request could close the app. */
    private static boolean starting;

    private boolean listening;

    /** Start if counting is on. Safe to call again. */
    static void start(Context context) {
        Context app = context.getApplicationContext();
        MAIN.post(() -> {
            if (starting || (running != null && running.listening)) return;
            if (!StepStore.get(app).isOn() || StepStore.sensor(app) == null) return;
            try {
                starting = true;
                ContextCompat.startForegroundService(app, new Intent(app, StepService.class));
            } catch (IllegalStateException | SecurityException e) {
                starting = false;
                // Android does not allow it now. The app tries again when it opens.
                Log.w(TAG, "Could not start counting", e);
            }
        });
    }

    /**
     * Stop, after the store was turned off. A service that is still starting sees that itself. Android
     * closes the app if we stop such a service from outside before it shows its notification.
     */
    static void stop() {
        MAIN.post(() -> {
            if (running != null && running.listening) running.finish();
        });
    }

    /**
     * Deletes the days and goes on from zero if counting is on. Readings come on the main thread too, so none
     * can slip in between. Listening again throws away the steps that the sensor still holds: they can be from before.
     */
    static void startAgain(Context context, Runnable done) {
        Context app = context.getApplicationContext();
        MAIN.post(() -> {
            StepStore.get(app).startAgain();
            if (running != null && running.listening) running.listen();
            done.run();
        });
    }

    /** While our screen is open, steps come at once. */
    static void setScreenOpen(boolean open) {
        MAIN.post(() -> {
            if (screenOpen == open) return;
            screenOpen = open;
            if (running != null && running.listening) running.listen();
        });
    }

    @Override
    public void onCreate() {
        super.onCreate();
        running = this;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        StepStore store = StepStore.get(this);
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            store.turnOffOutside();
            finish();
            return START_NOT_STICKY;
        }
        starting = false;
        // Always show the notification first, also if we stop right after. Android demands it.
        if (!showNotification() || !store.isOn() || !listen()) {
            finish();
            return START_NOT_STICKY;
        }
        return START_STICKY;
    }

    private boolean showNotification() {
        try {
            int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE ? ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH : 0;
            ServiceCompat.startForeground(this, NOTIFICATION, notification(), type);
            return true;
        } catch (IllegalStateException | SecurityException e) {
            Log.w(TAG, "Could not count in the background", e);
            return false;
        }
    }

    /** Also used to change how late the readings may come. The sensor's number goes on, so no step is lost. */
    private boolean listen() {
        SensorManager sensors = getSystemService(SensorManager.class);
        Sensor sensor = StepStore.sensor(this);
        if (sensors == null || sensor == null) return false;
        sensors.unregisterListener(this);
        listening = sensors.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL, screenOpen ? 0 : LATE_US, MAIN);
        if (!listening) Log.w(TAG, "The step sensor did not start");
        return listening;
    }

    private void finish() {
        listening = false;
        SensorManager sensors = getSystemService(SensorManager.class);
        if (sensors != null) sensors.unregisterListener(this);
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (listening) StepStore.get(this).read((long) event.values[0], event.timestamp);
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    @Override
    public void onDestroy() {
        listening = false;
        SensorManager sensors = getSystemService(SensorManager.class);
        if (sensors != null) sensors.unregisterListener(this);
        StepStore.get(this).save();
        if (running == this) running = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private Notification notification() {
        NotificationChannel channel = new NotificationChannel(
            CHANNEL,
            getString(R.string.steps_channel),
            NotificationManager.IMPORTANCE_LOW
        );
        channel.setShowBadge(false);
        getSystemService(NotificationManager.class).createNotificationChannel(channel);

        // The same intent as the app icon, so it brings back the open app.
        Intent open = new Intent(this, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        Intent stop = new Intent(this, StepService.class).setAction(ACTION_STOP);
        return new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_steps)
            .setColor(ContextCompat.getColor(this, R.color.thread_red))
            .setContentTitle(getString(R.string.steps_counting))
            .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE))
            .addAction(0, getString(R.string.steps_stop), PendingIntent.getService(this, 0, stop, PendingIntent.FLAG_IMMUTABLE))
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setOngoing(true)
            .setShowWhen(false)
            .build();
    }
}
