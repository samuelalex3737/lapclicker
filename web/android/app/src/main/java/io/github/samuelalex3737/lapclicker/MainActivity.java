package io.github.samuelalex3737.lapclicker;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // LapClicker's own plugins (discovery and secure storage; Bluetooth keyboard and mouse;
        // the Premium subscription).
        // npm plugins register themselves.
        registerPlugin(LapClickerNativePlugin.class);
        registerPlugin(LapClickerBluetoothPlugin.class);
        registerPlugin(LapClickerBillingPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
