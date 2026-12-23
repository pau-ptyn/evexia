package com.evexia.app;

import android.Manifest;
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** Real steps from the phone's own sensor. See docs/activity-design.md. */
@CapacitorPlugin(
    name = "Steps",
    permissions = {
        @Permission(alias = StepsPlugin.STEPS, strings = { Manifest.permission.ACTIVITY_RECOGNITION }),
        @Permission(alias = StepsPlugin.NOTIFICATION, strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class StepsPlugin extends Plugin {

    static final String STEPS = "steps";
    static final String NOTIFICATION = "notification";

    /** The start() calls that wait for an answer of the person. Android shows only one question at a time. */
    private final List<PluginCall> waiting = new ArrayList<>();
    private final StepStore.Listener listener = new StepStore.Listener() {
        @Override
        public void onSteps(LocalDate today, long steps) {
            notifyListeners("steps", day(today, steps));
        }

        @Override
        public void onStatus() {
            notifyListeners("status", status());
        }
    };
    private StepStore store;

    @Override
    public void load() {
        store = StepStore.get(getContext());
        store.setListener(listener);
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(status());
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (!supported()) {
            call.resolve(status());
            return;
        }
        synchronized (waiting) {
            waiting.add(call);
            if (waiting.size() > 1) return;
        }
        if (StepStore.allowed(getContext())) {
            askForNotification(call);
        } else {
            requestPermissionForAlias(STEPS, call, "stepsAnswer");
        }
    }

    @PermissionCallback
    private void stepsAnswer(PluginCall call) {
        if (StepStore.allowed(getContext())) askForNotification(call);
        else answerStart();
    }

    private void askForNotification(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && getPermissionState(NOTIFICATION) != PermissionState.GRANTED) {
            requestPermissionForAlias(NOTIFICATION, call, "notificationAnswer");
        } else {
            turnOn(call);
        }
    }

    /** Counting also works without the notification, so "no" is fine here. */
    @PermissionCallback
    private void notificationAnswer(PluginCall call) {
        turnOn(call);
    }

    private void turnOn(PluginCall call) {
        // The web page sends the account's number for today, so a cleared phone goes on from there.
        store.turnOn(call.getString("date"), call.getInt("steps", 0));
        StepService.start(getContext());
        answerStart();
    }

    private void answerStart() {
        List<PluginCall> calls;
        synchronized (waiting) {
            calls = new ArrayList<>(waiting);
            waiting.clear();
        }
        for (PluginCall call : calls) call.resolve(status());
    }

    @PluginMethod
    public void stop(PluginCall call) {
        store.turnOff();
        StepService.stop();
        call.resolve(status());
    }

    @PluginMethod
    public void days(PluginCall call) {
        JSArray days = new JSArray();
        for (Map.Entry<LocalDate, Long> day : store.days().entrySet()) days.put(day(day.getKey(), day.getValue()));
        call.resolve(new JSObject().put("days", days));
    }

    /** With {goOn: true} it only deletes the numbers: counting goes on from zero if it is on. */
    @PluginMethod
    public void clear(PluginCall call) {
        if (Boolean.TRUE.equals(call.getBoolean("goOn", false))) {
            StepService.startAgain(getContext(), call::resolve);
            return;
        }
        store.clear();
        StepService.stop();
        call.resolve();
    }

    @Override
    protected void handleOnResume() {
        StepService.setScreenOpen(true);
        // Android may have stopped the service, so start it again if counting is on.
        StepService.start(getContext());
    }

    @Override
    protected void handleOnPause() {
        StepService.setScreenOpen(false);
    }

    @Override
    protected void handleOnDestroy() {
        store.removeListener(listener);
    }

    private boolean supported() {
        return StepStore.sensor(getContext()) != null;
    }

    private JSObject status() {
        boolean supported = supported();
        return new JSObject()
            .put("supported", supported)
            .put("allowed", StepStore.allowed(getContext()))
            .put("on", supported && store.isOn());
    }

    private static JSObject day(LocalDate date, long steps) {
        return new JSObject().put("date", date.toString()).put("steps", steps);
    }
}
