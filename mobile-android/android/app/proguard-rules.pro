# OleraiRanchly R8 / ProGuard keep rules

# Keep WebView @JavascriptInterface methods (used by OleraiNative.flushCookies)
-keepattributes *Annotation*
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keepclassmembers class com.olerairanchly.app.MainActivity$OleraiNativeBridge {
    public *;
}

# Keep Capacitor plugins and bridge entry points
-keep class com.getcapacitor.** { *; }
-keep class * extends com.getcapacitor.Plugin { *; }
-keepclassmembers class * extends com.getcapacitor.Plugin {
    @com.getcapacitor.PluginMethod <methods>;
}

# Preserve clean stack traces for Play Console crash diagnostics
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
