package com.ctstatutes.pocketguide;

import android.content.Context;
import android.content.SharedPreferences;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.net.HttpURLConnection;
import java.net.URL;

public class BgSyncBridge {
    private final Context context;
    private final WebView webView;
    private static final String PREFS = "ct_cgs_bg_sync_prefs";

    public BgSyncBridge(Context context, WebView webView) {
        this.context = context;
        this.webView = webView;
    }

    @JavascriptInterface
    public void setBackgroundSyncEnabled(boolean enabled) {
        SharedPreferences sp = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        sp.edit().putBoolean("bg_enabled", enabled).apply();
    }

    @JavascriptInterface
    public boolean isBackgroundSyncEnabled() {
        SharedPreferences sp = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        return sp.getBoolean("bg_enabled", true);
    }

    @JavascriptInterface
    public String getNativeLastSyncSummary() {
        SharedPreferences sp = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        return sp.getString("last_bg_summary", "");
    }

    @JavascriptInterface
    public void startNativeThreeSourceCheck() {
        runThreeSourceHeadCheck(context, webView);
    }

    public static void runThreeSourceHeadCheck(final Context ctx, final WebView wv) {
        new Thread(() -> {
            String[] urls = new String[] {
                "https://www.cga.ct.gov/current/pub/titles.htm",
                "https://www.cga.ct.gov/2026/sup/titles.htm",
                "https://www.jud.ct.gov/portal/Forms/INFRACTIONS.pdf"
            };
            int okCount = 0;
            for (String u : urls) {
                HttpURLConnection conn = null;
                try {
                    conn = (HttpURLConnection) new URL(u).openConnection();
                    conn.setRequestMethod("HEAD");
                    conn.setConnectTimeout(10000);
                    conn.setReadTimeout(10000);
                    int code = conn.getResponseCode();
                    if (code >= 200 && code < 400) okCount++;
                } catch (Exception ignored) {
                } finally {
                    if (conn != null) conn.disconnect();
                }
            }
            final String summary = "checked=" + okCount + "/3;ts=" + System.currentTimeMillis();
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
               .edit().putString("last_bg_summary", summary).apply();
            if (wv != null) {
                wv.post(() -> wv.evaluateJavascript(
                    "if(window.onNativeBgSyncComplete){window.onNativeBgSyncComplete('" + summary + "');}",
                    null
                ));
            }
        }).start();
    }
}
