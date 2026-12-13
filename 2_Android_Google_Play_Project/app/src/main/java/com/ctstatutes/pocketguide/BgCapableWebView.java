package com.ctstatutes.pocketguide;

import android.content.Context;
import android.view.View;
import android.webkit.WebView;

public class BgCapableWebView extends WebView {
    public BgCapableWebView(Context context) {
        super(context);
    }

    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        // Keep JS statutory sync active if user minimizes app mid-update
        super.onWindowVisibilityChanged(View.VISIBLE);
    }
}
