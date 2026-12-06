package store.karthiktraders.jyotisha;

import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PdfPrintPlugin.class);    // plugins must be registered before super.onCreate
        registerPlugin(ShortcutsPlugin.class);
        registerPlugin(SystemBarsPlugin.class);   // status bar hidden; navigation bar colour follows the app's look
        registerPlugin(PlayBillingPlugin.class);
        registerPlugin(PanchangWidgetPlugin.class);   // home-screen widget: city and names in the user's language
        super.onCreate(savedInstanceState);
        if (getBridge() != null) getBridge().setWebViewClient(new PaymentWebViewClient(getBridge(), this));   // UPI apps in Razorpay Checkout
        SystemBarsPlugin.hideStatusBar(getWindow());   // applied here too so it never flashes in before the first JS call
        // Edge to edge, Android no longer shrinks the page for the on-screen keyboard, so it covered the chat box. Make
        // room for the keyboard ourselves: the page ends where the keyboard starts.
        View content = findViewById(android.R.id.content);
        if (content != null) ViewCompat.setOnApplyWindowInsetsListener(content, (view, insets) -> {
            view.setPadding(0, 0, 0, insets.getInsets(WindowInsetsCompat.Type.ime()).bottom);
            return insets;
        });
        ShortcutsPlugin.handleIntent(getIntent());   // the app was opened from a Shortcuts button
        // The phone's Back button goes back through the app's own screens; only on the first screen does it close
        // the app. The page tracks its own navigation stack in JS (window.__jyotishaBack()) and is asked directly,
        // rather than trusting the WebView's built-in back/forward list, which can behave unreliably with a
        // pushState-only single-page app on some devices.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView web = getBridge() != null ? getBridge().getWebView() : null;
                if (web == null) { closeApp(); return; }
                web.evaluateJavascript("(window.__jyotishaBack && window.__jyotishaBack()) ? 'true' : 'false'", value -> {
                    if (!"\"true\"".equals(value)) closeApp();
                });
            }

            private void closeApp() {
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        ShortcutsPlugin.handleIntent(intent);       // a Shortcuts button while the app is already open
    }

    @Override
    public void onResume() {   // Capacitor's BridgeActivity.onResume() is public; overriding it as protected fails to compile
        super.onResume();
        SystemBarsPlugin.hideStatusBar(getWindow());   // back from another app or the notification shade: hide it again
        WebView web = getBridge() != null ? getBridge().getWebView() : null;
        if (web != null) web.evaluateJavascript(
                "window.__jyotishaRestorePlayPurchases && window.__jyotishaRestorePlayPurchases()", null);
    }
}
