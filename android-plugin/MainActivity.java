package net.crazynet.crazywifi;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WifiSignalPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
