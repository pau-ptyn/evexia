package com.evexia.app;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import java.time.LocalDate;
import java.util.NavigableMap;

/** The one step log of the app, kept in private storage. The plugin and the service share it. */
final class StepStore {

    interface Listener {
        void onSteps(LocalDate today, long steps);

        /** Counting was turned off outside our screen. */
        void onStatus();
    }

    /** Also named in res/xml/data_extraction_rules.xml. */
    private static final String FILE = "steps";
    private static final String KEY = "log";
    private static final long SAVE_DELAY_MS = 5000;
    /** The API takes no more for one day. */
    private static final long MOST_STEPS = 100_000;

    private static StepStore instance;

    private final Context context;
    private final SharedPreferences file;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable save = this::save;
    private final StepLog log;
    private boolean saveWaits;
    private Listener listener;

    static synchronized StepStore get(Context context) {
        if (instance == null) instance = new StepStore(context.getApplicationContext());
        return instance;
    }

    private StepStore(Context context) {
        this.context = context;
        file = context.getSharedPreferences(FILE, Context.MODE_PRIVATE);
        log = StepLog.load(file.getString(KEY, null));
    }

    static LocalDate today() {
        return StepLog.day(System.currentTimeMillis());
    }

    /** A sensor that can wake the phone is better: it also counts on time while the screen is off. */
    static Sensor sensor(Context context) {
        SensorManager sensors = context.getSystemService(SensorManager.class);
        if (sensors == null) return null;
        Sensor waking = sensors.getDefaultSensor(Sensor.TYPE_STEP_COUNTER, true);
        return waking != null ? waking : sensors.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
    }

    /** Before Android 10 there is no permission to ask for. */
    static boolean allowed(Context context) {
        return (
            Build.VERSION.SDK_INT < Build.VERSION_CODES.Q ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED
        );
    }

    /** Is counting on? If the permission was taken away it goes off, and the person must turn it on again. */
    synchronized boolean isOn() {
        if (log.isOn() && !allowed(context)) turnOff();
        return log.isOn();
    }

    /** @param steps what the account already has for this day. It is used only if the day is still today */
    synchronized void turnOn(String date, long steps) {
        log.turnOn(boot(), SystemClock.elapsedRealtime());
        LocalDate today = today();
        if (today.toString().equals(date)) log.atLeast(today, Math.min(steps, MOST_STEPS));
        save();
    }

    synchronized void turnOff() {
        log.turnOff();
        save();
    }

    /** The Stop button of the notification. An open screen must see it. */
    void turnOffOutside() {
        Listener to;
        synchronized (this) {
            turnOff();
            to = listener;
        }
        if (to != null) to.onStatus();
    }

    synchronized void clear() {
        log.clear();
        save();
    }

    /** Deletes the days, and goes on from zero if counting is on. */
    synchronized void startAgain() {
        log.startAgain(boot(), SystemClock.elapsedRealtime());
        save();
    }

    synchronized NavigableMap<LocalDate, Long> days() {
        return log.lastDays(today());
    }

    synchronized void setListener(Listener listener) {
        this.listener = listener;
    }

    /** An old screen that closes late must not remove the listener of the new one. */
    synchronized void removeListener(Listener old) {
        if (listener == old) listener = null;
    }

    void read(long count, long eventNanos) {
        LocalDate today;
        Long steps;
        Listener to;
        synchronized (this) {
            today = today();
            Long before = log.steps(today);
            log.read(count, eventNanos / 1_000_000, boot(), SystemClock.elapsedRealtime(), System.currentTimeMillis());
            steps = log.steps(today);
            to = steps != null && !steps.equals(before) ? listener : null;
            // Not a write for each step. If the app dies before it, the next reading brings the same steps again.
            if (log.isOn() && !saveWaits) {
                saveWaits = true;
                main.postDelayed(save, SAVE_DELAY_MS);
            }
        }
        if (to != null) to.onSteps(today, steps);
    }

    synchronized void save() {
        main.removeCallbacks(save);
        saveWaits = false;
        file.edit().putString(KEY, log.save()).apply();
    }

    private int boot() {
        return Settings.Global.getInt(context.getContentResolver(), Settings.Global.BOOT_COUNT, -1);
    }
}
