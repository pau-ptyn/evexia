package com.evexia.app;

import android.os.Bundle;
import android.os.SystemClock;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    /** Never hold the logo longer than this, even if the page has a problem. */
    private static final long LONGEST_LOGO_MS = 8000;

    private volatile boolean pageIsDrawn = false;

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
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
