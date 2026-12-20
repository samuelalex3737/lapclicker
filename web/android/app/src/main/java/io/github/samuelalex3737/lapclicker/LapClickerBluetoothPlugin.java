package io.github.samuelalex3737.lapclicker;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;
import android.view.WindowManager;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Bluetooth mode's bridge to the web side (web/src/lib/bluetoothNative.ts): permission, turning
 * Bluetooth on, making the phone visible, and passing reports to {@link BluetoothHid}.
 */
@CapacitorPlugin(
    name = "LapClickerBluetooth",
    permissions = {
        @Permission(
            alias = LapClickerBluetoothPlugin.NEARBY,
            strings = { Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_ADVERTISE }
        )
    }
)
public class LapClickerBluetoothPlugin extends Plugin {

    static final String NEARBY = "nearby";
    private static final int VISIBLE_SECONDS = 120;

    private BluetoothAdapter adapter;
    private BluetoothHid hid;
    private boolean active = false;
    private boolean receiving = false;
    private volatile boolean destroyed = false;

    @Override
    public void load() {
        BluetoothManager manager = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        adapter = manager == null ? null : manager.getAdapter();
    }

    // ------------------------------------------------------------------ methods

    @PluginMethod
    public void start(PluginCall call) {
        byte[] descriptor = bytes(call.getString("descriptor"));
        if (descriptor == null) {
            call.reject("descriptor must be hex");
            return;
        }
        active = true;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P || adapter == null) {
            finish(call, "unsupported");
        } else if (!allowed()) {
            requestPermissionForAlias(NEARBY, call, "permissionAnswered");
        } else {
            turnOnThenBegin(call, descriptor);
        }
    }

    @PermissionCallback
    private void permissionAnswered(PluginCall call) {
        if (call == null) return;
        if (allowed()) turnOnThenBegin(call, bytes(call.getString("descriptor")));
        else finish(call, "noPermission");
    }

    private void turnOnThenBegin(PluginCall call, byte[] descriptor) {
        listen();
        if (adapter.isEnabled()) {
            begin(call, descriptor);
        } else {
            startActivityForResult(call, new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), "bluetoothAnswered");
        }
    }

    @ActivityCallback
    private void bluetoothAnswered(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (adapter.isEnabled()) begin(call, bytes(call.getString("descriptor")));
        else finish(call, "bluetoothOff");
    }

    private void begin(PluginCall call, byte[] descriptor) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return; // start() already checked.
        if (active) {
            if (hid == null) hid = new BluetoothHid(getContext(), adapter, this::statusChanged);
            hid.start(descriptor);
        }
        call.resolve(simpleStatus("starting"));
    }

    @PluginMethod
    public void stop(PluginCall call) {
        active = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && hid != null) hid.stop();
        call.resolve();
    }

    @PluginMethod
    public void makeVisible(PluginCall call) {
        if (adapter == null || !allowed()) {
            call.reject("Bluetooth isn't allowed");
            return;
        }
        Intent intent = new Intent(BluetoothAdapter.ACTION_REQUEST_DISCOVERABLE);
        intent.putExtra(BluetoothAdapter.EXTRA_DISCOVERABLE_DURATION, VISIBLE_SECONDS);
        startActivityForResult(call, intent, "visibleAnswered");
    }

    @ActivityCallback
    private void visibleAnswered(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject answer = new JSObject();
        // Android answers with the number of seconds, or RESULT_CANCELED (0).
        answer.put("seconds", Math.max(0, result.getResultCode()));
        call.resolve(answer);
    }

    @PluginMethod
    public void hosts(PluginCall call) {
        JSObject answer = new JSObject();
        boolean ready = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && hid != null && allowed();
        answer.put("hosts", ready ? hid.hosts() : new JSArray());
        call.resolve(answer);
    }

    @PluginMethod
    public void connect(PluginCall call) {
        String address = call.getString("address");
        if (address == null || !BluetoothAdapter.checkBluetoothAddress(address)) {
            call.reject("address is required");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && hid != null) hid.connect(address);
        call.resolve();
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && hid != null) hid.disconnect();
        call.resolve();
    }

    @PluginMethod(returnType = PluginMethod.RETURN_NONE)
    public void send(PluginCall call) {
        JSArray reports = call.getArray("reports");
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P || hid == null || reports == null) return;
        int[] ids = new int[reports.length()];
        byte[][] data = new byte[reports.length()][];
        try {
            for (int i = 0; i < ids.length; i++) {
                JSONObject report = reports.getJSONObject(i);
                ids[i] = report.getInt("id");
                data[i] = bytes(report.getString("data"));
                if (data[i] == null) return;
            }
        } catch (JSONException e) {
            return;
        }
        hid.send(ids, data, Boolean.TRUE.equals(call.getBoolean("important", false)));
    }

    // ------------------------------------------------------------------ app and Bluetooth events

    @Override
    protected void handleOnResume() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && active && hid != null) hid.resume();
    }

    @Override
    protected void handleOnPause() {
        // Nothing may stay pressed on the laptop while the app isn't in front.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && hid != null) hid.release();
    }

    @Override
    protected void handleOnDestroy() {
        if (receiving) getContext().unregisterReceiver(receiver);
        receiving = false;
        destroyed = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && hid != null) hid.shutdown();
        hid = null;
    }

    private void listen() {
        if (receiving) return;
        IntentFilter filter = new IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED);
        filter.addAction(BluetoothDevice.ACTION_BOND_STATE_CHANGED);
        // Both are broadcasts only the system can send.
        getContext().registerReceiver(receiver, filter);
        receiving = true;
    }

    private final BroadcastReceiver receiver = new BroadcastReceiver() {
        @Override
        @SuppressWarnings("deprecation") // The typed getParcelableExtra needs Android 13.
        public void onReceive(Context context, Intent intent) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P || hid == null) return;
            if (BluetoothAdapter.ACTION_STATE_CHANGED.equals(intent.getAction())) {
                int state = intent.getIntExtra(BluetoothAdapter.EXTRA_STATE, BluetoothAdapter.ERROR);
                if (state == BluetoothAdapter.STATE_ON) hid.adapterTurnedOn();
                else if (state == BluetoothAdapter.STATE_TURNING_OFF) hid.adapterTurnedOff();
                return;
            }
            int bond = intent.getIntExtra(BluetoothDevice.EXTRA_BOND_STATE, BluetoothDevice.ERROR);
            BluetoothDevice device = intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
            if (bond == BluetoothDevice.BOND_BONDED && device != null) hid.paired(device);
        }
    };

    // ------------------------------------------------------------------ helpers

    private boolean allowed() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.S || getPermissionState(NEARBY) == PermissionState.GRANTED;
    }

    private void finish(PluginCall call, String state) {
        JSObject status = simpleStatus(state);
        notifyListeners("status", status);
        call.resolve(status);
    }

    private JSObject simpleStatus(String state) {
        JSObject status = new JSObject();
        status.put("state", state);
        status.put("phoneName", JSONObject.NULL);
        status.put("hostName", JSONObject.NULL);
        status.put("hostAddress", JSONObject.NULL);
        status.put("connectFailed", false);
        return status;
    }

    private void statusChanged(JSObject status, boolean connected) {
        if (destroyed) return;
        notifyListeners("status", status);
        // A remote whose screen goes dark loses the connection: Android ends it in the background.
        getActivity()
            .runOnUiThread(() -> {
                if (connected) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
    }

    /** Hex to bytes, or null when it isn't hex. */
    private static byte[] bytes(String hex) {
        if (hex == null || hex.length() % 2 != 0 || !hex.matches("[0-9a-f]*")) return null;
        byte[] out = new byte[hex.length() / 2];
        for (int i = 0; i < out.length; i++) out[i] = (byte) Integer.parseInt(hex.substring(2 * i, 2 * i + 2), 16);
        return out;
    }
}
