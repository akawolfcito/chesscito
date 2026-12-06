package com.chesscito.learn;

import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;
import java.util.Locale;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final long SYSTEM_BARS_TIMEOUT_MS = 3000;
    private final Runnable hideSystemBars = this::restoreImmersiveMode;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        WindowCompat.enableEdgeToEdge(getWindow());
        sanitizeLaunchIntent(getIntent());
        registerPlugin(ChesscitoAuthPlugin.class);

        bridgeBuilder.addWebViewListener(new WebViewListener() {
            @Override
            public void onPageCommitVisible(WebView view, String url) {
                publishControlInsets(view, ViewCompat.getRootWindowInsets(view));
            }
        });
        super.onCreate(savedInstanceState);

        if (getBridge() != null) {
            WebView webView = getBridge().getWebView();
            View content = findViewById(android.R.id.content);
            ViewCompat.setOnApplyWindowInsetsListener(content, (view, insets) -> {
                publishControlInsets(webView, insets);
                // A swipe reveals real insets so controls can clear the bars
                // while they are visible. Return to immersive after the reveal.
                view.removeCallbacks(hideSystemBars);
                if (hasWindowFocus() && (insets.isVisible(WindowInsetsCompat.Type.statusBars())
                    || insets.isVisible(WindowInsetsCompat.Type.navigationBars()))) {
                    view.postDelayed(hideSystemBars, SYSTEM_BARS_TIMEOUT_MS);
                }
                return ViewCompat.onApplyWindowInsets(view, insets);
            });
            ViewCompat.requestApplyInsets(content);
            configureBackNavigation(webView);
        }
        restoreImmersiveMode();
    }

    @Override
    public void onResume() {
        super.onResume();
        if (hasWindowFocus()) restoreImmersiveMode();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            restoreImmersiveMode();
        } else {
            View content = findViewById(android.R.id.content);
            if (content != null) content.removeCallbacks(hideSystemBars);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        sanitizeLaunchIntent(intent);
        super.onNewIntent(intent);
    }

    private void restoreImmersiveMode() {
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(
            getWindow(), getWindow().getDecorView()
        );
        controller.setAppearanceLightStatusBars(false);
        controller.setAppearanceLightNavigationBars(false);
        controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_DEFAULT);
        controller.hide(WindowInsetsCompat.Type.systemBars());
    }

    private void publishControlInsets(WebView webView, WindowInsetsCompat insets) {
        if (getBridge() == null || insets == null) return;

        // Keep the existing margins for the Hub, dialogs and other consumers.
        Insets safe = insets.getInsetsIgnoringVisibility(
            WindowInsetsCompat.Type.systemBars()
                | WindowInsetsCompat.Type.displayCutout()
                | WindowInsetsCompat.Type.mandatorySystemGestures()
        );
        Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
        Insets cutout = insets.getInsetsIgnoringVisibility(WindowInsetsCompat.Type.displayCutout());
        Insets gestures = insets.getInsets(WindowInsetsCompat.Type.mandatorySystemGestures());
        Insets tappable = insets.getInsetsIgnoringVisibility(WindowInsetsCompat.Type.tappableElement());
        // Three-button navigation can report the hidden bar as a gesture inset.
        // Leave room for any gesture region beyond the system's tappable bar.
        int gestureBottom = Math.max(0, gestures.bottom - tappable.bottom);
        int layoutTop = Math.max(bars.top, cutout.top);
        int dockBottom = Math.max(Math.max(bars.bottom, cutout.bottom), gestureBottom);
        float density = webView.getResources().getDisplayMetrics().density;
        webView.evaluateJavascript(String.format(Locale.ROOT, """
            (() => {
                if (location.origin !== %s) return;
                const style = document.documentElement.style;
                style.setProperty('--chesscito-android-safe-top', '%dpx');
                style.setProperty('--chesscito-android-safe-right', '%dpx');
                style.setProperty('--chesscito-android-safe-bottom', '%dpx');
                style.setProperty('--chesscito-android-safe-left', '%dpx');
                style.setProperty('--chesscito-android-layout-top', '%dpx');
                style.setProperty('--chesscito-android-dock-bottom', '%dpx');
            })()
            """,
            JSONObject.quote(getBridge().getLocalUrl()),
            (int) Math.ceil(safe.top / density),
            (int) Math.ceil(safe.right / density),
            (int) Math.ceil(safe.bottom / density),
            (int) Math.ceil(safe.left / density),
            (int) Math.ceil(layoutTop / density),
            (int) Math.ceil(dockBottom / density)
        ), null);
    }

    private void configureBackNavigation(WebView webView) {
        String localOrigin = getBridge().getLocalUrl();
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            private boolean checkingDialog;

            @Override
            public void handleOnBackPressed() {
                if (checkingDialog) return;

                String currentUrl = webView.getUrl();
                if (localOrigin.startsWith("https://") && currentUrl != null
                    && (currentUrl.equals(localOrigin) || currentUrl.startsWith(localOrigin + "/"))) {
                    checkingDialog = true;
                    webView.evaluateJavascript(String.format(Locale.ROOT, """
                        (() => {
                            if (location.protocol !== "https:" || location.origin !== %s) return false;
                            const dialogs = document.querySelectorAll('[role="dialog"][data-state="open"]');
                            const dialog = dialogs[dialogs.length - 1];
                            if (!dialog) return false;
                            // Radix cancels Escape when it dismisses the top layer or the sheet vetoes it.
                            return !dialog.dispatchEvent(new KeyboardEvent('keydown', {
                                key: 'Escape',
                                code: 'Escape',
                                bubbles: true,
                                cancelable: true,
                            }));
                        })()
                        """, JSONObject.quote(localOrigin)), handled -> {
                            checkingDialog = false;
                            if (!"true".equals(handled) && !isFinishing() && !isDestroyed()
                                && currentUrl.equals(webView.getUrl())) {
                                navigateBack();
                            }
                        });
                    return;
                }
                navigateBack();
            }

            private void navigateBack() {
                if (webView.canGoBack()) {
                    webView.goBack();
                    return;
                }

                // At the root, defer to Android's default Back behavior.
                setEnabled(false);
                try {
                    getOnBackPressedDispatcher().onBackPressed();
                } finally {
                    setEnabled(true);
                }
            }
        });
    }

    private void sanitizeLaunchIntent(Intent intent) {
        if (intent == null || intent.getData() == null) return;
        if (!Intent.ACTION_VIEW.equals(intent.getAction()) || !ChesscitoAuthPlugin.isCallback(intent.getData(), getPackageName())) {
            intent.setData(null);
        }
    }
}
