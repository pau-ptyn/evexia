package com.evexia.app;

import android.content.Context;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    /** Never hold the logo longer than this, even if the page has a problem. */
    private static final long LONGEST_LOGO_MS = 8000;

    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    private volatile boolean pageIsDrawn = false;
    /** Holds no screen, so it can also run after this one is closed. */
    private Runnable cleanLater;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Keep the logo until our own loading screen is drawn, so no empty screen shows between them.
        long end = SystemClock.uptimeMillis() + LONGEST_LOGO_MS;
        SplashScreen.installSplashScreen(this).setKeepOnScreenCondition(() -> !pageIsDrawn && SystemClock.uptimeMillis() < end);
        bridgeBuilder.addWebViewListener(
            new WebViewListener() {
                @Override
                public void onPageLoaded(WebView webView) {
                    webView.postVisualStateCallback(
                        0,
                        new WebView.VisualStateCallback() {
                            @Override
                            public void onComplete(long requestId) {
                                pageIsDrawn = true;
                            }
                        }
                    );
                }
            }
        );
        registerPlugin(StepsPlugin.class);
        Context app = getApplicationContext();
        cleanLater = () -> clean(app, false);
        clean(app, true); // a new page cannot use an older photo
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    /** Also runs when the person comes back from the camera app. */
    @Override
    public void onStart() {
        super.onStart();
        cleanNowAndLater();
    }

    /** Also runs when the camera app opens for a new photo. */
    @Override
    public void onStop() {
        super.onStop();
        cleanNowAndLater();
    }

    /** If Android ends the app before the second time, the next start does it. */
    private void cleanNowAndLater() {
        cleanLater.run();
        MAIN.removeCallbacks(cleanLater);
        MAIN.postDelayed(cleanLater, OldFiles.KEEP_MS + 5000);
    }

    /** Only the app's own folders, never the gallery. */
    private static void clean(Context app, boolean allPhotos) {
        try {
            OldFiles.clean(app.getExternalFilesDir(Environment.DIRECTORY_PICTURES), app.getCacheDir(), System.currentTimeMillis(), allPhotos);
        } catch (RuntimeException e) {
            Log.w("Files", "Could not look for old files", e);
        }
    }
}
