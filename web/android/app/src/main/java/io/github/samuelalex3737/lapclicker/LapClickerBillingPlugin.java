package io.github.samuelalex3737.lapclicker;

import android.content.Intent;
import android.net.Uri;
import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * LapClicker Premium, a monthly subscription sold through Google Play Billing (the only way
 * Google Play allows selling it). Google handles the payment; this only asks Play whether the
 * person has an active subscription, starts Play's purchase screen, and acknowledges purchases.
 *
 * The product id must match the subscription created in Play Console.
 */
@CapacitorPlugin(name = "LapClickerBilling")
public class LapClickerBillingPlugin extends Plugin implements PurchasesUpdatedListener {

    static final String PRODUCT_ID = "premium_monthly";

    private BillingClient client;
    private ProductDetails details;
    private PluginCall purchaseCall;
    private final List<Runnable> waiting = new ArrayList<>();
    private boolean connecting = false;

    @Override
    public void load() {
        client = BillingClient.newBuilder(getContext())
            .setListener(this)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection()
            .build();
    }

    /** Runs `then` once Play's billing service is ready, or rejects `call` if it can't be. */
    private synchronized void whenReady(PluginCall call, Runnable then) {
        if (client.isReady()) {
            then.run();
            return;
        }
        waiting.add(then);
        if (connecting) return;
        connecting = true;
        client.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(BillingResult result) {
                List<Runnable> run;
                synchronized (LapClickerBillingPlugin.this) {
                    connecting = false;
                    run = new ArrayList<>(waiting);
                    waiting.clear();
                }
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    for (Runnable r : run) r.run();
                } else {
                    call.reject("Google Play billing isn't available on this phone.", code(result));
                }
            }

            @Override
            public void onBillingServiceDisconnected() {
                synchronized (LapClickerBillingPlugin.this) {
                    connecting = false;
                }
            }
        });
    }

    private static String code(BillingResult result) {
        return String.valueOf(result.getResponseCode());
    }

    /** The subscription's price as Play shows it to this person, and any free trial. */
    @PluginMethod
    public void product(PluginCall call) {
        whenReady(call, () -> {
            QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
                .setProductList(Collections.singletonList(
                    QueryProductDetailsParams.Product.newBuilder()
                        .setProductId(PRODUCT_ID)
                        .setProductType(BillingClient.ProductType.SUBS)
                        .build()))
                .build();
            client.queryProductDetailsAsync(params, (result, found) -> {
                JSObject out = new JSObject();
                List<ProductDetails> list = found.getProductDetailsList();
                if (result.getResponseCode() != BillingClient.BillingResponseCode.OK || list.isEmpty()) {
                    out.put("available", false);
                    call.resolve(out);
                    return;
                }
                details = list.get(0);
                ProductDetails.SubscriptionOfferDetails offer = bestOffer(details);
                out.put("available", offer != null);
                if (offer != null) {
                    for (ProductDetails.PricingPhase phase : offer.getPricingPhases().getPricingPhaseList()) {
                        if (phase.getPriceAmountMicros() == 0) {
                            out.put("trial", phase.getBillingPeriod());
                        } else {
                            out.put("price", phase.getFormattedPrice());
                            out.put("period", phase.getBillingPeriod());
                        }
                    }
                }
                call.resolve(out);
            });
        });
    }

    /** Play lists only offers this person may take: prefer one with a free trial. */
    private static ProductDetails.SubscriptionOfferDetails bestOffer(ProductDetails product) {
        List<ProductDetails.SubscriptionOfferDetails> offers = product.getSubscriptionOfferDetails();
        if (offers == null || offers.isEmpty()) return null;
        for (ProductDetails.SubscriptionOfferDetails offer : offers) {
            for (ProductDetails.PricingPhase phase : offer.getPricingPhases().getPricingPhaseList()) {
                if (phase.getPriceAmountMicros() == 0) return offer;
            }
        }
        return offers.get(0);
    }

    /** Opens Play's purchase screen. Resolves when the person finishes or backs out. */
    @PluginMethod
    public void purchase(PluginCall call) {
        whenReady(call, () -> {
            ProductDetails product = details;
            ProductDetails.SubscriptionOfferDetails offer = product == null ? null : bestOffer(product);
            if (product == null || offer == null) {
                call.reject("Premium isn't on sale yet.");
                return;
            }
            if (purchaseCall != null) {
                call.reject("A purchase is already open.");
                return;
            }
            BillingFlowParams params = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(
                    BillingFlowParams.ProductDetailsParams.newBuilder()
                        .setProductDetails(product)
                        .setOfferToken(offer.getOfferToken())
                        .build()))
                .build();
            call.setKeepAlive(true);
            purchaseCall = call;
            getActivity().runOnUiThread(() -> {
                BillingResult result = client.launchBillingFlow(getActivity(), params);
                if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) finishPurchase(result, null);
            });
        });
    }

    @Override
    public void onPurchasesUpdated(BillingResult result, List<Purchase> purchases) {
        finishPurchase(result, purchases);
    }

    private void finishPurchase(BillingResult result, List<Purchase> purchases) {
        int responseCode = result.getResponseCode();
        boolean premium = false;
        boolean pending = false;
        if (responseCode == BillingClient.BillingResponseCode.OK && purchases != null) {
            for (Purchase purchase : purchases) {
                if (!isPremium(purchase)) continue;
                if (purchase.getPurchaseState() == Purchase.PurchaseState.PENDING) pending = true;
                if (grants(purchase)) {
                    premium = true;
                    acknowledge(purchase);
                }
            }
        }
        PluginCall call = purchaseCall;
        purchaseCall = null;
        if (premium) tell(true);
        if (call == null) return;
        call.setKeepAlive(false);
        JSObject out = new JSObject();
        if (premium) out.put("result", "purchased");
        else if (pending) out.put("result", "pending");
        else if (responseCode == BillingClient.BillingResponseCode.USER_CANCELED) out.put("result", "cancelled");
        else if (responseCode == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) out.put("result", "owned");
        else {
            call.reject("The purchase didn't go through.", code(result));
            return;
        }
        call.resolve(out);
    }

    /** Whether this person has Premium now: asks Play, so it works after reinstalling too. */
    @PluginMethod
    public void restore(PluginCall call) {
        whenReady(call, () -> client.queryPurchasesAsync(
            QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build(),
            (result, purchases) -> {
                if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    call.reject("Couldn't check with Google Play.", code(result));
                    return;
                }
                boolean premium = false;
                for (Purchase purchase : purchases) {
                    if (isPremium(purchase) && grants(purchase)) {
                        premium = true;
                        acknowledge(purchase);
                    }
                }
                tell(premium);
                JSObject out = new JSObject();
                out.put("premium", premium);
                call.resolve(out);
            }));
    }

    /** Play's own subscriptions page, where the person can cancel or change their payment method. */
    @PluginMethod
    public void manage(PluginCall call) {
        Uri page = Uri.parse("https://play.google.com/store/account/subscriptions?sku=" + PRODUCT_ID + "&package=" + getContext().getPackageName());
        Intent intent = new Intent(Intent.ACTION_VIEW, page);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    private static boolean isPremium(Purchase purchase) {
        for (Purchase.Product product : purchase.getProductsList()) {
            if (PRODUCT_ID.equals(product.getProductId())) return true;
        }
        return false;
    }

    /** Paid and not paused or on hold: a suspended subscription doesn't count. */
    private static boolean grants(Purchase purchase) {
        return purchase.getPurchaseState() == Purchase.PurchaseState.PURCHASED && !purchase.isSuspended();
    }

    /** Play refunds purchases not acknowledged within 3 days. */
    private void acknowledge(Purchase purchase) {
        if (purchase.isAcknowledged()) return;
        AcknowledgePurchaseParams params = AcknowledgePurchaseParams.newBuilder().setPurchaseToken(purchase.getPurchaseToken()).build();
        client.acknowledgePurchase(params, result -> {
            // A failed acknowledgement is retried the next time the app checks purchases.
        });
    }

    private void tell(boolean premium) {
        JSObject state = new JSObject();
        state.put("premium", premium);
        notifyListeners("premium", state);
    }
}
