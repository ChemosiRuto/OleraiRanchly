package com.olerairanchly.app;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.ObjectAnimator;
import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.animation.AccelerateDecelerateInterpolator;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {

    private static final String APP_HOST = "https://olerai-ranchly.vercel.app";
    private static final String APP_ENTRY_URL = APP_HOST + "/portal?source=android-app";

    private static final int BRAND_EMERALD = Color.parseColor("#063D2D");
    private static final int BRAND_GOLD = Color.parseColor("#E49B0F");
    private static final int BRAND_GOLD_SOFT = Color.parseColor("#F3C96A");
    private static final int BRAND_TEXT_MUTED = Color.parseColor("#CBE0D6");
    private static final int BRAND_BUTTON_TEXT = Color.parseColor("#071913");

    private static final int MAX_AUTO_RETRIES = 2;
    private static final long MAX_OVERLAY_SAFETY_MS = 8000L;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private volatile boolean hasMainFrameError = false;
    private volatile boolean isOfflineOverlayVisible = false;
    private int autoRetryCount = 0;
    private String lastTargetUrl = APP_ENTRY_URL;

    private FrameLayout overlayContainer;
    private TextView overlayTitle;
    private TextView overlaySubtitle;
    private ProgressBar overlayProgress;
    private Button overlayRetryButton;

    private ConnectivityManager connectivityManager;
    private ConnectivityManager.NetworkCallback networkCallback;

    private final Runnable autoRetryRunnable = this::performReload;
    private final Runnable overlaySafetyRunnable = () -> {
        if (!hasMainFrameError && !isOfflineOverlayVisible) {
            revealWebViewSmoothly();
        }
    };

    private static final class OleraiNativeBridge {
        @JavascriptInterface
        public void flushCookies() {
            CookieManager.getInstance().flush();
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        super.onCreate(savedInstanceState);

        configureSystemBarsAndInsets();
        installNativeOverlay();
        configureWebViewBehavior();
        configureBackNavigation();
        registerNetworkReconnectMonitor();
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
        mainHandler.removeCallbacks(autoRetryRunnable);
        mainHandler.removeCallbacks(overlaySafetyRunnable);
        unregisterNetworkReconnectMonitor();
        super.onDestroy();
    }

    private int dp(int value) {
        return Math.round(
            TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                value,
                getResources().getDisplayMetrics()
            )
        );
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

    private void installNativeOverlay() {
        ViewGroup contentRoot = findViewById(android.R.id.content);
        if (contentRoot == null) {
            return;
        }

        overlayContainer = new FrameLayout(this);
        overlayContainer.setBackgroundColor(BRAND_EMERALD);
        overlayContainer.setClickable(true);
        overlayContainer.setFocusable(true);
        overlayContainer.setElevation(dp(8));

        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setGravity(Gravity.CENTER);
        column.setPadding(dp(32), dp(32), dp(32), dp(32));

        ImageView iconView = new ImageView(this);
        iconView.setImageResource(R.mipmap.ic_launcher_round);
        iconView.setScaleType(ImageView.ScaleType.FIT_CENTER);
        iconView.setContentDescription("Olerai Ranchly");
        LinearLayout.LayoutParams iconParams = new LinearLayout.LayoutParams(dp(92), dp(92));
        iconParams.bottomMargin = dp(20);
        column.addView(iconView, iconParams);

        TextView eyebrow = new TextView(this);
        eyebrow.setText("OLERAI RANCHLY");
        eyebrow.setTextColor(BRAND_GOLD_SOFT);
        eyebrow.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        eyebrow.setTypeface(Typeface.DEFAULT_BOLD);
        eyebrow.setLetterSpacing(0.18f);
        eyebrow.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams eyebrowParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        );
        eyebrowParams.bottomMargin = dp(8);
        column.addView(eyebrow, eyebrowParams);

        overlayTitle = new TextView(this);
        overlayTitle.setText("Opening your workspace…");
        overlayTitle.setTextColor(Color.WHITE);
        overlayTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20f);
        overlayTitle.setTypeface(Typeface.DEFAULT_BOLD);
        overlayTitle.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams titleParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        );
        titleParams.bottomMargin = dp(8);
        column.addView(overlayTitle, titleParams);

        overlaySubtitle = new TextView(this);
        overlaySubtitle.setText("Connecting securely to Olerai Ranchly");
        overlaySubtitle.setTextColor(BRAND_TEXT_MUTED);
        overlaySubtitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f);
        overlaySubtitle.setGravity(Gravity.CENTER);
        overlaySubtitle.setLineSpacing(dp(2), 1.0f);
        LinearLayout.LayoutParams subtitleParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        );
        subtitleParams.bottomMargin = dp(24);
        column.addView(overlaySubtitle, subtitleParams);

        overlayProgress = new ProgressBar(this);
        overlayProgress.setIndeterminate(true);
        overlayProgress.setIndeterminateTintList(ColorStateList.valueOf(BRAND_GOLD));
        LinearLayout.LayoutParams progressParams = new LinearLayout.LayoutParams(dp(34), dp(34));
        column.addView(overlayProgress, progressParams);

        GradientDrawable btnBackground = new GradientDrawable();
        btnBackground.setColor(BRAND_GOLD);
        btnBackground.setCornerRadius(dp(12));

        overlayRetryButton = new Button(this);
        overlayRetryButton.setText("Try Again");
        overlayRetryButton.setAllCaps(false);
        overlayRetryButton.setTextColor(BRAND_BUTTON_TEXT);
        overlayRetryButton.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f);
        overlayRetryButton.setTypeface(Typeface.DEFAULT_BOLD);
        overlayRetryButton.setBackground(btnBackground);
        overlayRetryButton.setMinimumHeight(dp(48));
        overlayRetryButton.setPadding(dp(32), dp(12), dp(32), dp(12));
        overlayRetryButton.setVisibility(View.GONE);
        overlayRetryButton.setOnClickListener(v -> {
            autoRetryCount = 0;
            showLoadingOverlay("Reconnecting…", "Checking your connection to Olerai Ranchly");
            performReload();
        });
        LinearLayout.LayoutParams buttonParams = new LinearLayout.LayoutParams(
            dp(220),
            ViewGroup.LayoutParams.WRAP_CONTENT
        );
        column.addView(overlayRetryButton, buttonParams);

        FrameLayout.LayoutParams colParams = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT,
            Gravity.CENTER
        );
        overlayContainer.addView(column, colParams);

        contentRoot.addView(
            overlayContainer,
            new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        );

        mainHandler.postDelayed(overlaySafetyRunnable, MAX_OVERLAY_SAFETY_MS);
    }

    private void showLoadingOverlay(String title, String subtitle) {
        mainHandler.post(() -> {
            isOfflineOverlayVisible = false;
            if (overlayContainer == null) return;
            overlayContainer.animate().cancel();
            overlayContainer.setAlpha(1f);
            overlayContainer.setVisibility(View.VISIBLE);
            overlayTitle.setText(title);
            overlaySubtitle.setText(subtitle);
            overlayProgress.setVisibility(View.VISIBLE);
            overlayRetryButton.setVisibility(View.GONE);
        });
    }

    private void showOfflineOverlay() {
        mainHandler.post(() -> {
            isOfflineOverlayVisible = true;
            if (bridge != null && bridge.getWebView() != null) {
                bridge.getWebView().setVisibility(View.INVISIBLE);
            }
            if (overlayContainer == null) return;
            overlayContainer.animate().cancel();
            overlayContainer.setAlpha(1f);
            overlayContainer.setVisibility(View.VISIBLE);
            overlayTitle.setText("No internet connection");
            overlaySubtitle.setText(
                "Check your mobile data or Wi-Fi connection, then tap Try Again. The app will also reconnect automatically once signal returns."
            );
            overlayProgress.setVisibility(View.GONE);
            overlayRetryButton.setVisibility(View.VISIBLE);
        });
    }

    private void revealWebViewSmoothly() {
        mainHandler.post(() -> {
            mainHandler.removeCallbacks(overlaySafetyRunnable);
            isOfflineOverlayVisible = false;
            if (bridge != null && bridge.getWebView() != null) {
                bridge.getWebView().setVisibility(View.VISIBLE);
            }
            if (overlayContainer == null || overlayContainer.getVisibility() != View.VISIBLE) {
                return;
            }
            ObjectAnimator fadeOut = ObjectAnimator.ofFloat(overlayContainer, View.ALPHA, 1f, 0f);
            fadeOut.setDuration(220L);
            fadeOut.setInterpolator(new AccelerateDecelerateInterpolator());
            fadeOut.addListener(new AnimatorListenerAdapter() {
                @Override
                public void onAnimationEnd(Animator animation) {
                    overlayContainer.setVisibility(View.GONE);
                    overlayContainer.setAlpha(1f);
                }
            });
            fadeOut.start();
        });
    }

    private void performReload() {
        mainHandler.post(() -> {
            if (bridge == null || bridge.getWebView() == null) return;
            hasMainFrameError = false;
            String target =
                lastTargetUrl != null && lastTargetUrl.startsWith(APP_HOST)
                    ? lastTargetUrl
                    : APP_ENTRY_URL;
            bridge.getWebView().loadUrl(target);
            mainHandler.removeCallbacks(overlaySafetyRunnable);
            mainHandler.postDelayed(overlaySafetyRunnable, MAX_OVERLAY_SAFETY_MS);
        });
    }

    private boolean isNetworkAvailable() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return true;
            Network active = cm.getActiveNetwork();
            if (active == null) return false;
            NetworkCapabilities caps = cm.getNetworkCapabilities(active);
            return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        } catch (Exception ignored) {
            return true;
        }
    }

    private static boolean isConnectivityError(int errorCode) {
        return errorCode == WebViewClient.ERROR_HOST_LOOKUP
            || errorCode == WebViewClient.ERROR_CONNECT
            || errorCode == WebViewClient.ERROR_IO
            || errorCode == WebViewClient.ERROR_TIMEOUT
            || errorCode == WebViewClient.ERROR_FAILED_SSL_HANDSHAKE;
    }

    private void configureWebViewBehavior() {
        if (bridge == null || bridge.getWebView() == null) {
            return;
        }

        WebView webView = bridge.getWebView();
        webView.setBackgroundColor(BRAND_EMERALD);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        webView.addJavascriptInterface(new OleraiNativeBridge(), "OleraiNative");

        bridge.setWebViewClient(new BridgeWebViewClient(bridge) {
            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                if (url != null && url.startsWith(APP_HOST)) {
                    lastTargetUrl = url;
                    hasMainFrameError = false;
                }
            }

            @Override
            public void onPageCommitVisible(WebView view, String url) {
                super.onPageCommitVisible(view, url);
                if (!hasMainFrameError && url != null && url.startsWith(APP_HOST)) {
                    autoRetryCount = 0;
                    mainHandler.removeCallbacks(autoRetryRunnable);
                    revealWebViewSmoothly();
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                CookieManager.getInstance().flush();
                if (!hasMainFrameError && url != null && url.startsWith(APP_HOST)) {
                    autoRetryCount = 0;
                    mainHandler.removeCallbacks(autoRetryRunnable);
                    revealWebViewSmoothly();
                }
            }

            @Override
            public void onReceivedError(
                WebView view,
                WebResourceRequest request,
                WebResourceError error
            ) {
                if (request != null && request.isForMainFrame() && error != null) {
                    int errorCode = error.getErrorCode();
                    String failingUrl = request.getUrl() != null ? request.getUrl().toString() : "";
                    if (isConnectivityError(errorCode) || !isNetworkAvailable()) {
                        hasMainFrameError = true;
                        if (failingUrl.startsWith(APP_HOST)) {
                            lastTargetUrl = failingUrl;
                        }
                        mainHandler.post(() -> view.setVisibility(View.INVISIBLE));

                        if (autoRetryCount < MAX_AUTO_RETRIES) {
                            autoRetryCount++;
                            long delayMs = autoRetryCount == 1 ? 900L : 1800L;
                            showLoadingOverlay(
                                "Reconnecting…",
                                "Establishing a secure connection to Olerai Ranchly"
                            );
                            mainHandler.removeCallbacks(autoRetryRunnable);
                            mainHandler.postDelayed(autoRetryRunnable, delayMs);
                        } else {
                            showOfflineOverlay();
                        }
                        return;
                    }
                }
                super.onReceivedError(view, request, error);
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                mainHandler.post(MainActivity.this::recreate);
                return true;
            }
        });

        // Handle airplane mode / completely offline startup immediately before WebView error page paints
        if (!isNetworkAvailable()) {
            hasMainFrameError = true;
            showOfflineOverlay();
        } else {
            String currentUrl = webView.getUrl();
            if (currentUrl != null && currentUrl.startsWith(APP_HOST) && webView.getProgress() == 100) {
                revealWebViewSmoothly();
            }
        }
    }

    private void registerNetworkReconnectMonitor() {
        try {
            connectivityManager = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (connectivityManager == null) return;

            NetworkRequest request = new NetworkRequest.Builder()
                .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .build();

            networkCallback = new ConnectivityManager.NetworkCallback() {
                @Override
                public void onAvailable(@NonNull Network network) {
                    if (isOfflineOverlayVisible) {
                        autoRetryCount = 0;
                        showLoadingOverlay("Connection restored", "Opening your Olerai Ranchly workspace…");
                        mainHandler.removeCallbacks(autoRetryRunnable);
                        mainHandler.postDelayed(autoRetryRunnable, 350L);
                    }
                }
            };
            connectivityManager.registerNetworkCallback(request, networkCallback);
        } catch (Exception ignored) {
            // Non-fatal fallback: user still has the native Try Again button
        }
    }

    private void unregisterNetworkReconnectMonitor() {
        try {
            if (connectivityManager != null && networkCallback != null) {
                connectivityManager.unregisterNetworkCallback(networkCallback);
            }
        } catch (Exception ignored) {
            // Safe cleanup
        }
    }

    private void configureBackNavigation() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (isOfflineOverlayVisible) {
                    moveTaskToBack(true);
                    return;
                }
                if (bridge != null && bridge.getWebView() != null && bridge.getWebView().canGoBack()) {
                    bridge.getWebView().goBack();
                } else {
                    moveTaskToBack(true);
                }
            }
        });
    }
}
