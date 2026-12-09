package com.olerairanchly.app;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.ObjectAnimator;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.Window;
import android.view.animation.AccelerateDecelerateInterpolator;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {

    private static final String LOCAL_OFFLINE_URL = "https://localhost/offline.html";
    private static final int BRAND_EMERALD = Color.parseColor("#063D2D");
    private static final long MAX_SPLASH_MS = 3500L;

    private volatile boolean isFirstPageReady = false;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Runnable splashTimeoutRunnable = () -> isFirstPageReady = true;

    private static final class OleraiNativeBridge {
        @JavascriptInterface
        public void flushCookies() {
            CookieManager.getInstance().flush();
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen splashScreen = SplashScreen.installSplashScreen(this);
        splashScreen.setKeepOnScreenCondition(() -> !isFirstPageReady);
        splashScreen.setOnExitAnimationListener(splashScreenView -> {
            View splashView = splashScreenView.getView();
            ObjectAnimator fadeOut = ObjectAnimator.ofFloat(splashView, View.ALPHA, 1f, 0f);
            fadeOut.setInterpolator(new AccelerateDecelerateInterpolator());
            fadeOut.setDuration(260L);
            fadeOut.addListener(new AnimatorListenerAdapter() {
                @Override
                public void onAnimationEnd(Animator animation) {
                    splashScreenView.remove();
                }
            });
            fadeOut.start();
        });
        mainHandler.postDelayed(splashTimeoutRunnable, MAX_SPLASH_MS);

        super.onCreate(savedInstanceState);

        configureSystemBarsAndInsets();
        configureWebViewBehavior();
        configureBackNavigation();
    }

    @Override
    public void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    public void onStop() {
        super.onStop();
        CookieManager.getInstance().flush();
    }

    @Override
    public void onDestroy() {
        mainHandler.removeCallbacks(splashTimeoutRunnable);
        super.onDestroy();
    }

    private void configureSystemBarsAndInsets() {
        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);

        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(window, window.getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
        }

        View contentRoot = findViewById(android.R.id.content);
        if (contentRoot != null) {
            contentRoot.setBackgroundColor(BRAND_EMERALD);
            ViewCompat.setOnApplyWindowInsetsListener(contentRoot, (view, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() |
                    WindowInsetsCompat.Type.displayCutout() |
                    WindowInsetsCompat.Type.ime()
                );
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(contentRoot);
        }
    }

    private static boolean isOfflineNetworkError(int errorCode) {
        return errorCode == WebViewClient.ERROR_HOST_LOOKUP
            || errorCode == WebViewClient.ERROR_CONNECT
            || errorCode == WebViewClient.ERROR_IO
            || errorCode == WebViewClient.ERROR_TIMEOUT
            || errorCode == WebViewClient.ERROR_FAILED_SSL_HANDSHAKE;
    }

    private void markFirstPageReady() {
        isFirstPageReady = true;
        mainHandler.removeCallbacks(splashTimeoutRunnable);
    }

    private void configureWebViewBehavior() {
        if (bridge == null || bridge.getWebView() == null) {
            markFirstPageReady();
            return;
        }

        WebView webView = bridge.getWebView();
        webView.setBackgroundColor(BRAND_EMERALD);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        webView.addJavascriptInterface(new OleraiNativeBridge(), "OleraiNative");

        bridge.setWebViewClient(new BridgeWebViewClient(bridge) {
            @Override
            public void onPageCommitVisible(WebView view, String url) {
                super.onPageCommitVisible(view, url);
                markFirstPageReady();
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                CookieManager.getInstance().flush();
                markFirstPageReady();
            }

            @Override
            public void onReceivedError(
                WebView view,
                WebResourceRequest request,
                WebResourceError error
            ) {
                super.onReceivedError(view, request, error);
                if (request != null && request.isForMainFrame() && error != null) {
                    int errorCode = error.getErrorCode();
                    String failingUrl = request.getUrl() != null ? request.getUrl().toString() : "";
                    if (isOfflineNetworkError(errorCode) && !failingUrl.startsWith(LOCAL_OFFLINE_URL)) {
                        markFirstPageReady();
                        view.loadUrl(LOCAL_OFFLINE_URL);
                    }
                }
            }
        });
    }

    private void configureBackNavigation() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (bridge != null && bridge.getWebView() != null && bridge.getWebView().canGoBack()) {
                    bridge.getWebView().goBack();
                } else {
                    moveTaskToBack(true);
                }
            }
        });
    }
}
