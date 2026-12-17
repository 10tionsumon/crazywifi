package net.crazynet.crazywifi;

import android.Manifest;
import android.content.Context;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;

@CapacitorPlugin(
    name = "WifiSignal",
    permissions = {
        @Permission(strings = { Manifest.permission.ACCESS_FINE_LOCATION }, alias = "location")
    }
)
public class WifiSignalPlugin extends Plugin {

    @SuppressWarnings("deprecation")
    @PluginMethod
    public void get(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            Context ctx = getContext().getApplicationContext();
            WifiManager wm = (WifiManager) ctx.getSystemService(Context.WIFI_SERVICE);
            WifiInfo info = wm.getConnectionInfo();
            int rssi = info != null ? info.getRssi() : -127;
            boolean connected = wm.isWifiEnabled() && info != null && rssi > -127 && rssi < 0;
            String ssid = info != null ? info.getSSID() : "";
            if (ssid == null || ssid.equals("<unknown ssid>")) {
                ssid = "";
            } else {
                ssid = ssid.replace("\"", "");
            }
            ret.put("connected", connected);
            ret.put("rssi", rssi);
            ret.put("linkSpeed", info != null ? info.getLinkSpeed() : 0);
            ret.put("frequency", info != null ? info.getFrequency() : 0);
            ret.put("ssid", ssid);
        } catch (Exception e) {
            ret.put("connected", false);
            ret.put("rssi", -127);
            ret.put("linkSpeed", 0);
            ret.put("frequency", 0);
            ret.put("ssid", "");
        }
        call.resolve(ret);
    }
}
