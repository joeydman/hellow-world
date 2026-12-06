package app.mmckitchen;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Receives the widget numbers from the web app and refreshes every home-screen widget. */
@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridge extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        String json = call.getString("json", "{}");
        getContext().getSharedPreferences(Widgets.PREFS, 0).edit().putString(Widgets.KEY, json).apply();
        Widgets.updateAll(getContext());
        call.resolve(new JSObject());
    }
}
