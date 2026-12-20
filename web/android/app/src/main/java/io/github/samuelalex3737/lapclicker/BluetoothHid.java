package io.github.samuelalex3737.lapclicker;

import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothClass;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothHidDevice;
import android.bluetooth.BluetoothHidDeviceAppSdpSettings;
import android.bluetooth.BluetoothProfile;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.annotation.RequiresApi;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;

/**
 * Makes the phone a Bluetooth keyboard, mouse and media remote (Android's HID device role,
 * Android 9 and later). The laptop sees an ordinary Bluetooth keyboard: nothing to install there.
 *
 * Everything runs on one worker thread, so the state needs no locks and reports keep their
 * order. Android takes the keyboard role away while the app is in the background;
 * {@link #resume()} takes it back and reconnects to the last laptop.
 *
 * The plugin checks the Bluetooth permission before creating this, and every task also survives
 * it being taken away while the app runs.
 */
@RequiresApi(Build.VERSION_CODES.P)
@SuppressLint("MissingPermission")
final class BluetoothHid {

    interface Listener {
        void onStatus(JSObject status, boolean connected);
    }

    private static final String PREFS = "lapclicker.bluetooth";
    private static final String LAST_HOST = "lastHost";
    private static final int MAX_REGISTER_ATTEMPTS = 4;
    /** Pause between key reports: faster ones can get lost on the laptop's side. */
    private static final long KEY_GAP_MS = 10;
    private static final int SEND_TRIES = 40;
    private static final long SEND_RETRY_MS = 5;

    private final Context context;
    private final BluetoothAdapter adapter;
    private final Listener listener;
    private final ScheduledExecutorService worker = Executors.newSingleThreadScheduledExecutor();

    private byte[] descriptor = new byte[0];
    private BluetoothHidDevice hid;
    private boolean wanted = false;
    private boolean registered = false;
    private int registerAttempts = 0;
    /** Outdated timeouts compare their number with this and do nothing. */
    private int step = 0;
    private BluetoothDevice host;
    private BluetoothDevice target;
    private boolean connectFailed = false;
    private String state = "off";

    BluetoothHid(Context context, BluetoothAdapter adapter, Listener listener) {
        this.context = context.getApplicationContext();
        this.adapter = adapter;
        this.listener = listener;
    }

    // ------------------------------------------------------------------ called by the plugin

    void start(byte[] reportDescriptor) {
        run(() -> {
            wanted = true;
            descriptor = reportDescriptor;
            registerAttempts = 0;
            if (registered) publish();
            else open();
        });
    }

    /** The app is in front again: take back the keyboard role Android removed meanwhile. */
    void resume() {
        run(() -> {
            if (!wanted || registered || !adapter.isEnabled()) return;
            registerAttempts = 0;
            open();
        });
    }

    void stop() {
        run(() -> {
            wanted = false;
            releaseAll();
            close();
            set("off");
        });
    }

    void shutdown() {
        stop();
        worker.shutdown();
    }

    void adapterTurnedOff() {
        run(() -> {
            if (!wanted) return;
            close();
            set("bluetoothOff");
        });
    }

    void adapterTurnedOn() {
        resume();
    }

    /** A laptop just paired with the phone. Most connect by themselves; help the others. */
    void paired(BluetoothDevice device) {
        later(1500, () -> {
            publish();
            if (registered && host == null && target == null && isComputer(device)) connectTo(device, false);
        });
    }

    void connect(String address) {
        run(() -> {
            if (registered) connectTo(adapter.getRemoteDevice(address), false);
        });
    }

    void disconnect() {
        run(() -> {
            releaseAll();
            // Asked for by the person: don't reconnect by itself next time.
            prefs().edit().remove(LAST_HOST).apply();
            if (hid != null && host != null) hid.disconnect(host);
        });
    }

    void release() {
        run(this::releaseAll);
    }

    void send(int[] ids, byte[][] data, boolean important) {
        run(() -> {
            for (int i = 0; i < ids.length; i++) sendOne(ids[i], data[i], important);
        });
    }

    JSArray hosts() {
        JSArray list = new JSArray();
        for (BluetoothDevice device : bonded()) {
            if (!isComputer(device)) continue;
            JSObject entry = new JSObject();
            entry.put("address", device.getAddress());
            entry.put("name", nameOf(device));
            list.put(entry);
        }
        return list;
    }

    // ------------------------------------------------------------------ taking the keyboard role

    private void open() {
        set("starting");
        if (hid != null) {
            register();
            return;
        }
        if (!adapter.getProfileProxy(context, proxyListener, BluetoothProfile.HID_DEVICE)) {
            set("unsupported");
            return;
        }
        // Some makers leave the role out and Android then simply never answers.
        timeout(6000, () -> {
            if (hid == null) set("unsupported");
        });
    }

    private final BluetoothProfile.ServiceListener proxyListener = new BluetoothProfile.ServiceListener() {
        @Override
        public void onServiceConnected(int profile, BluetoothProfile proxy) {
            run(() -> {
                hid = (BluetoothHidDevice) proxy;
                if (wanted) register();
                else close();
            });
        }

        @Override
        public void onServiceDisconnected(int profile) {
            run(() -> {
                hid = null;
                registered = false;
                host = null;
                target = null;
                if (wanted) set(adapter.isEnabled() ? "starting" : "bluetoothOff");
            });
        }
    };

    private void register() {
        if (!wanted || registered || hid == null) return;
        registerAttempts++;
        BluetoothHidDeviceAppSdpSettings settings = new BluetoothHidDeviceAppSdpSettings(
            "LapClicker",
            "Keyboard, mouse and media remote",
            "LapClicker",
            BluetoothHidDevice.SUBCLASS1_COMBO,
            descriptor
        );
        boolean asked = hid.registerApp(settings, null, null, this::runQuietly, callback);
        // Refused (the app isn't quite in front yet, or another app has the role), or no answer.
        timeout(asked ? 4000 : 800, this::registerAgainOrGiveUp);
    }

    private void registerAgainOrGiveUp() {
        if (registered || !wanted) return;
        if (registerAttempts >= MAX_REGISTER_ATTEMPTS) set("busy");
        else register();
    }

    private void close() {
        step++;
        if (hid != null) {
            if (registered) hid.unregisterApp();
            adapter.closeProfileProxy(BluetoothProfile.HID_DEVICE, hid);
        }
        hid = null;
        registered = false;
        host = null;
        target = null;
    }

    private final BluetoothHidDevice.Callback callback = new BluetoothHidDevice.Callback() {
        @Override
        public void onAppStatusChanged(BluetoothDevice pluggedDevice, boolean isRegistered) {
            registered = isRegistered;
            if (isRegistered) {
                registerAttempts = 0;
                connectFailed = false;
                if (host == null) {
                    set("ready");
                    connectLast();
                }
                return;
            }
            host = null;
            target = null;
            // Refused, or taken away (Android does that in the background): ask again, a few times.
            // resume() starts over once the app is in front.
            if (wanted) {
                set("starting");
                timeout(800, BluetoothHid.this::registerAgainOrGiveUp);
            }
        }

        @Override
        public void onConnectionStateChanged(BluetoothDevice device, int connection) {
            if (connection == BluetoothProfile.STATE_CONNECTED) {
                host = device;
                target = null;
                connectFailed = false;
                prefs().edit().putString(LAST_HOST, device.getAddress()).apply();
                set("connected");
            } else if (connection == BluetoothProfile.STATE_DISCONNECTED) {
                if (device.equals(host)) {
                    host = null;
                    if (registered) set("ready");
                } else if (device.equals(target)) {
                    connectionFailed(true);
                }
            }
        }

        @Override
        public void onGetReport(BluetoothDevice device, byte type, byte id, int bufferSize) {
            int size = reportSize(id);
            if (hid == null) return;
            if (type == BluetoothHidDevice.REPORT_TYPE_INPUT && size > 0) {
                hid.replyReport(device, type, id, new byte[size]);
            } else {
                hid.reportError(device, BluetoothHidDevice.ERROR_RSP_INVALID_RPT_ID);
            }
        }

        @Override
        public void onSetReport(BluetoothDevice device, byte type, byte id, byte[] data) {
            if (hid != null) hid.reportError(device, BluetoothHidDevice.ERROR_RSP_SUCCESS);
        }

        @Override
        public void onVirtualCableUnplug(BluetoothDevice device) {
            // The laptop removed this phone.
            prefs().edit().remove(LAST_HOST).apply();
            if (device.equals(host)) host = null;
            if (registered) set("ready");
        }
    };

    // ------------------------------------------------------------------ the laptop

    private void connectLast() {
        String last = prefs().getString(LAST_HOST, null);
        if (last == null) return;
        for (BluetoothDevice device : bonded()) {
            if (device.getAddress().equals(last)) connectTo(device, true);
        }
    }

    /** `quiet`: an automatic try, which shouldn't complain when the laptop is off. */
    private void connectTo(BluetoothDevice device, boolean quiet) {
        if (hid == null || !registered || host != null) return;
        target = device;
        connectFailed = false;
        set("connecting");
        if (!hid.connect(device)) {
            connectionFailed(!quiet);
            return;
        }
        timeout(15000, () -> {
            if (target == null || host != null) return;
            hid.disconnect(target);
            connectionFailed(!quiet);
        });
    }

    private void connectionFailed(boolean tell) {
        target = null;
        connectFailed = tell;
        if (registered) set("ready");
    }

    private List<BluetoothDevice> bonded() {
        try {
            return new ArrayList<>(adapter.getBondedDevices());
        } catch (SecurityException e) {
            return new ArrayList<>();
        }
    }

    /** Computers, and devices that don't say what they are. Headphones and watches are left out. */
    private static boolean isComputer(BluetoothDevice device) {
        BluetoothClass type = device.getBluetoothClass();
        if (type == null) return true;
        int major = type.getMajorDeviceClass();
        return (
            major == BluetoothClass.Device.Major.COMPUTER ||
            major == BluetoothClass.Device.Major.MISC ||
            major == BluetoothClass.Device.Major.UNCATEGORIZED
        );
    }

    private static String nameOf(BluetoothDevice device) {
        String name = device.getName();
        return name == null || name.isEmpty() ? device.getAddress() : name;
    }

    // ------------------------------------------------------------------ reports

    /** Keep in step with REPORT_SIZES in web/src/lib/hid.ts. */
    private static int reportSize(int id) {
        switch (id) {
            case 1:
                return 8;
            case 2:
                return 7;
            case 3:
                return 2;
            default:
                return 0;
        }
    }

    private void sendOne(int id, byte[] data, boolean important) {
        if (hid == null || host == null || data.length != reportSize(id)) return;
        boolean sent = hid.sendReport(host, id, data);
        if (!important) return; // A lost bit of pointer motion doesn't matter; a lost key-up does.
        for (int tries = 1; !sent && tries < SEND_TRIES && host != null; tries++) {
            pause(SEND_RETRY_MS);
            sent = hid.sendReport(host, id, data);
        }
        pause(KEY_GAP_MS);
    }

    private void releaseAll() {
        for (int id = 1; id <= 3; id++) sendOne(id, new byte[reportSize(id)], true);
    }

    private static void pause(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    // ------------------------------------------------------------------ status and threading

    private void set(String next) {
        step++;
        state = next;
        publish();
    }

    private void publish() {
        listener.onStatus(status(state, adapter, host == null ? target : host, connectFailed), "connected".equals(state));
    }

    static JSObject status(String state, BluetoothAdapter adapter, BluetoothDevice host, boolean connectFailed) {
        JSObject status = new JSObject();
        Object phoneName = JSONObject.NULL;
        Object hostName = JSONObject.NULL;
        Object hostAddress = JSONObject.NULL;
        try {
            if (adapter != null && adapter.getName() != null) phoneName = adapter.getName();
            if (host != null) {
                hostAddress = host.getAddress();
                hostName = nameOf(host);
            }
        } catch (SecurityException e) {
            // No permission (yet): the names stay empty.
        }
        status.put("state", state);
        status.put("phoneName", phoneName);
        status.put("hostName", hostName);
        status.put("hostAddress", hostAddress);
        status.put("connectFailed", connectFailed);
        return status;
    }

    private SharedPreferences prefs() {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private void run(Runnable task) {
        runQuietly(guarded(task));
    }

    /** Also the executor for Android's callbacks, which can still arrive after shutdown. */
    private void runQuietly(Runnable task) {
        try {
            ((Executor) worker).execute(guarded(task));
        } catch (RejectedExecutionException e) {
            // Shut down: nothing left to do.
        }
    }

    private void later(long ms, Runnable task) {
        try {
            worker.schedule(guarded(task), ms, TimeUnit.MILLISECONDS);
        } catch (RejectedExecutionException e) {
            // Shut down.
        }
    }

    /** Runs only if nothing has changed state in the meantime. */
    private void timeout(long ms, Runnable task) {
        int current = step;
        later(ms, () -> {
            if (current == step) task.run();
        });
    }

    private Runnable guarded(Runnable task) {
        return () -> {
            try {
                task.run();
            } catch (SecurityException e) {
                hid = null;
                registered = false;
                host = null;
                target = null;
                state = "noPermission";
                listener.onStatus(status(state, null, null, false), false);
            }
        };
    }
}
