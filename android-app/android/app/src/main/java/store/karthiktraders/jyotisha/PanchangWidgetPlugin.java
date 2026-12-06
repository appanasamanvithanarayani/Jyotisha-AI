package store.karthiktraders.jyotisha;

import android.content.Context;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** The page saves the city and the Panchang names in the user's language for the home-screen widget. */
@CapacitorPlugin(name = "PanchangWidget")
public class PanchangWidgetPlugin extends Plugin {
    @PluginMethod
    public void configure(PluginCall call) {
        JSObject data = call.getData();
        String place = data.getString("place", "");
        if (place == null || place.trim().isEmpty()) { call.reject("place is required"); return; }
        Context context = getContext();
        String text = data.toString();
        String old = context.getSharedPreferences(PanchangWidget.PREFS, Context.MODE_PRIVATE).getString(PanchangWidget.KEY_CONFIG, null);
        JSObject result = new JSObject();
        if (!text.equals(old)) {
            context.getSharedPreferences(PanchangWidget.PREFS, Context.MODE_PRIVATE).edit().putString(PanchangWidget.KEY_CONFIG, text).apply();
            PanchangWidget.requestUpdate(context);
            result.put("changed", true);
        } else {
            result.put("changed", false);
        }
        call.resolve(result);
    }
}
