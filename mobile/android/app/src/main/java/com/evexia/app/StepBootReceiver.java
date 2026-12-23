package com.evexia.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Goes on counting after the phone starts again or the app is updated, if the person had it on. */
public class StepBootReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            StepService.start(context);
        }
    }
}
