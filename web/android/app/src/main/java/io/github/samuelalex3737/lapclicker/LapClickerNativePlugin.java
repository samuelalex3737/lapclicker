package io.github.samuelalex3737.lapclicker;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.graphics.Rect;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.view.View;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.ArrayDeque;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * LapClicker's own native code (no third-party libraries):
 *
 * - Discovery: browses the agent's mDNS service (_lapclicker._tcp) with Android's NsdManager and
 *   reports each laptop's fixed id, name, address and port from its TXT record. Runs only while
 *   the app is in front.
 * - Secure storage: values are encrypted with AES-GCM using a key that never leaves the Android
 *   Keystore, then kept in the app's private preferences.
 * - Gamer mode's screen: sideways, full screen, awake, and swipes from the edges stay in the game.
 */
@CapacitorPlugin(name = "LapClickerNative")
public class LapClickerNativePlugin extends Plugin {

    private static final String SERVICE_TYPE = "_lapclicker._tcp.";
    private static final String KEY_ALIAS = "lapclicker.secure.v1";
    private static final String PREFS = "lapclicker.secure";
    private static final int GCM_TAG_BITS = 128;
    private static final int IV_BYTES = 12;

    private NsdManager nsd;
    private NsdManager.DiscoveryListener discovery;
    private WifiManager.MulticastLock multicastLock;
    private boolean wanted = false;
    /** Service name -> laptop id, so a lost service can be reported by id. */
    private final Map<String, String> ids = new HashMap<>();
    /** NsdManager resolves one service at a time on older Android versions. */
    private final ArrayDeque<NsdServiceInfo> toResolve = new ArrayDeque<>();
    private boolean resolving = false;

    @Override
    public void load() {
        nsd = (NsdManager) getContext().getSystemService(Context.NSD_SERVICE);
    }

    // ------------------------------------------------------------------ discovery

    @PluginMethod
    public void startDiscovery(PluginCall call) {
        wanted = true;
        startBrowsing();
        call.resolve();
    }

    @PluginMethod
    public void stopDiscovery(PluginCall call) {
        wanted = false;
        stopBrowsing();
        call.resolve();
    }

    @Override
    protected void handleOnResume() {
        if (wanted) startBrowsing();
    }

    @Override
    protected void handleOnPause() {
        stopBrowsing();
    }

    @Override
    protected void handleOnDestroy() {
        stopBrowsing();
    }

    private synchronized void startBrowsing() {
        if (nsd == null || discovery != null) return;
        WifiManager wifi = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        if (wifi != null) {
            multicastLock = wifi.createMulticastLock("lapclicker-discovery");
            multicastLock.setReferenceCounted(false);
            multicastLock.acquire();
        }
        discovery = new NsdManager.DiscoveryListener() {
            @Override
            public void onDiscoveryStarted(String serviceType) {}

            @Override
            public void onDiscoveryStopped(String serviceType) {}

            @Override
            public void onStartDiscoveryFailed(String serviceType, int errorCode) {
                stopBrowsing();
            }

            @Override
            public void onStopDiscoveryFailed(String serviceType, int errorCode) {}

            @Override
            public void onServiceFound(NsdServiceInfo service) {
                queueResolve(service);
            }

            @Override
            public void onServiceLost(NsdServiceInfo service) {
                String id;
                synchronized (LapClickerNativePlugin.this) {
                    id = ids.remove(service.getServiceName());
                }
                if (id != null) {
                    JSObject lost = new JSObject();
                    lost.put("agentId", id);
                    notifyListeners("laptopLost", lost);
                }
            }
        };
        try {
            nsd.discoverServices(SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, discovery);
        } catch (RuntimeException e) {
            discovery = null;
            releaseLock();
        }
    }

    private synchronized void stopBrowsing() {
        if (nsd != null && discovery != null) {
            try {
                nsd.stopServiceDiscovery(discovery);
            } catch (RuntimeException ignored) {
                // Already stopped.
            }
        }
        discovery = null;
        toResolve.clear();
        resolving = false;
        releaseLock();
    }

    private void releaseLock() {
        if (multicastLock != null && multicastLock.isHeld()) multicastLock.release();
        multicastLock = null;
    }

    private synchronized void queueResolve(NsdServiceInfo service) {
        toResolve.add(service);
        resolveNext();
    }

    @SuppressWarnings("deprecation") // resolveService works on every supported version.
    private synchronized void resolveNext() {
        if (resolving || discovery == null) return;
        NsdServiceInfo next = toResolve.poll();
        if (next == null) return;
        resolving = true;
        nsd.resolveService(next, new NsdManager.ResolveListener() {
            @Override
            public void onResolveFailed(NsdServiceInfo service, int errorCode) {
                done();
            }

            @Override
            public void onServiceResolved(NsdServiceInfo service) {
                report(service);
                done();
            }

            private void done() {
                synchronized (LapClickerNativePlugin.this) {
                    resolving = false;
                }
                resolveNext();
            }
        });
    }

    @SuppressWarnings("deprecation") // getHost(): the single address is all the agent announces.
    private void report(NsdServiceInfo service) {
        InetAddress host = service.getHost();
        Map<String, byte[]> txt = service.getAttributes();
        String id = text(txt, "id");
        // Only laptops on this network: a private IPv4 address and a well-formed id.
        if (!(host instanceof Inet4Address) || !host.isSiteLocalAddress() && !host.isLinkLocalAddress()) return;
        if (id == null || !id.matches("[0-9a-f]{16}")) return;
        String name = text(txt, "name");
        synchronized (this) {
            ids.put(service.getServiceName(), id);
        }
        JSObject laptop = new JSObject();
        laptop.put("agentId", id);
        laptop.put("name", name != null && !name.isEmpty() ? name : service.getServiceName());
        laptop.put("host", host.getHostAddress());
        laptop.put("port", service.getPort());
        laptop.put("https", "1".equals(text(txt, "https")));
        notifyListeners("laptopFound", laptop);
    }

    private static String text(Map<String, byte[]> txt, String key) {
        byte[] value = txt.get(key);
        return value == null ? null : new String(value, StandardCharsets.UTF_8);
    }

    // ------------------------------------------------------------------ secure storage

    private final View.OnLayoutChangeListener keepEdges = (view, left, top, right, bottom, a, b, c, d) -> excludeEdges(view, true);

    /** Edge swipes would mean "Back" on Android 10 and later: in a game they are aiming. */
    private static void excludeEdges(View view, boolean on) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return;
        view.setSystemGestureExclusionRects(
            on ? Collections.singletonList(new Rect(0, 0, view.getWidth(), view.getHeight())) : Collections.emptyList()
        );
    }

    @PluginMethod
    public void gameScreen(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            View view = getBridge().getWebView();
            getActivity().setRequestedOrientation(
                on ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
            );
            WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getActivity().getWindow(), view);
            view.removeOnLayoutChangeListener(keepEdges);
            if (on) {
                bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                bars.hide(WindowInsetsCompat.Type.systemBars());
                view.addOnLayoutChangeListener(keepEdges);
            } else {
                bars.show(WindowInsetsCompat.Type.systemBars());
            }
            view.setKeepScreenOn(on);
            excludeEdges(view, on);
            call.resolve();
        });
    }

    @PluginMethod
    public void secureGet(PluginCall call) {
        String key = call.getString("key");
        if (key == null) {
            call.reject("key is required");
            return;
        }
        JSObject result = new JSObject();
        String stored = prefs().getString(key, null);
        String value = null;
        if (stored != null) {
            try {
                value = decrypt(stored);
            } catch (Exception e) {
                // The key is gone (for example after a restore to another phone): start empty.
                prefs().edit().remove(key).apply();
            }
        }
        result.put("value", value);
        call.resolve(result);
    }

    @PluginMethod
    public void secureSet(PluginCall call) {
        String key = call.getString("key");
        String value = call.getString("value");
        if (key == null || value == null) {
            call.reject("key and value are required");
            return;
        }
        try {
            prefs().edit().putString(key, encrypt(value)).apply();
            call.resolve();
        } catch (Exception e) {
            call.reject("Couldn't store it securely", e);
        }
    }

    @PluginMethod
    public void secureRemove(PluginCall call) {
        String key = call.getString("key");
        if (key != null) prefs().edit().remove(key).apply();
        call.resolve();
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static SecretKey secretKey() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(KEY_ALIAS)) {
            return ((KeyStore.SecretKeyEntry) store.getEntry(KEY_ALIAS, null)).getSecretKey();
        }
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(
            new KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        );
        return generator.generateKey();
    }

    private static String encrypt(String plain) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, secretKey());
        byte[] iv = cipher.getIV();
        byte[] sealed = cipher.doFinal(plain.getBytes(StandardCharsets.UTF_8));
        byte[] out = new byte[iv.length + sealed.length];
        System.arraycopy(iv, 0, out, 0, iv.length);
        System.arraycopy(sealed, 0, out, iv.length, sealed.length);
        return Base64.encodeToString(out, Base64.NO_WRAP);
    }

    private static String decrypt(String stored) throws Exception {
        byte[] all = Base64.decode(stored, Base64.NO_WRAP);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, secretKey(), new GCMParameterSpec(GCM_TAG_BITS, all, 0, IV_BYTES));
        byte[] plain = cipher.doFinal(all, IV_BYTES, all.length - IV_BYTES);
        return new String(plain, StandardCharsets.UTF_8);
    }
}
