package com.tebayai.filon;

import android.app.Activity;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONException;

/**
 * Achats Google Play et vidéos récompensées. Le jeu (js/ui.js) décide de ce que le joueur reçoit :
 * un achat n'est consommé qu'une fois les diamants enregistrés, sinon il est représenté au lancement suivant.
 * Tout se passe sur le fil principal.
 */
@CapacitorPlugin(name = "Boutique")
public class BoutiquePlugin extends Plugin {

    private BillingClient billing;
    private boolean connecting = false;
    private final List<PluginCall> waitingCalls = new ArrayList<>();
    private final List<Runnable> waitingTasks = new ArrayList<>();
    private final Map<String, ProductDetails> products = new HashMap<>();
    private PluginCall buying = null;
    private boolean adsStarted = false;
    private boolean adBusy = false;

    private void ui(Runnable r) {
        getBridge().executeOnMainThread(r);
    }

    // --- Achats ---

    @Override
    public void load() {
        billing = BillingClient.newBuilder(getContext())
            .setListener((result, purchases) -> ui(() -> onPurchases(result, purchases)))
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection()
            .build();
    }

    /** Lance la tâche une fois Google Play joignable, ou rejette l'appel. */
    private void connected(PluginCall call, Runnable task) {
        ui(() -> {
            if (billing.isReady()) {
                task.run();
                return;
            }
            waitingCalls.add(call);
            waitingTasks.add(task);
            if (connecting) return;
            connecting = true;
            billing.startConnection(
                new BillingClientStateListener() {
                    @Override
                    public void onBillingSetupFinished(BillingResult result) {
                        ui(() -> connectionDone(ok(result)));
                    }

                    @Override
                    public void onBillingServiceDisconnected() {
                        ui(() -> connectionDone(false));
                    }
                }
            );
        });
    }

    private void connectionDone(boolean ok) {
        connecting = false;
        List<PluginCall> calls = new ArrayList<>(waitingCalls);
        List<Runnable> tasks = new ArrayList<>(waitingTasks);
        waitingCalls.clear();
        waitingTasks.clear();
        for (int i = 0; i < calls.size(); i++) {
            if (ok) tasks.get(i).run();
            else calls.get(i).reject("Google Play est injoignable", "indisponible");
        }
    }

    private static boolean ok(BillingResult result) {
        return result.getResponseCode() == BillingClient.BillingResponseCode.OK;
    }

    /** { ids } vers { products: [{ id, price }] }, prix écrit dans la monnaie du joueur. */
    @PluginMethod
    public void products(PluginCall call) {
        List<QueryProductDetailsParams.Product> wanted = new ArrayList<>();
        try {
            for (Object id : call.getArray("ids", new JSArray()).toList()) {
                wanted.add(
                    QueryProductDetailsParams.Product.newBuilder()
                        .setProductId(String.valueOf(id))
                        .setProductType(BillingClient.ProductType.INAPP)
                        .build()
                );
            }
        } catch (JSONException e) {
            call.reject("Liste de produits illisible");
            return;
        }
        if (wanted.isEmpty()) {
            call.reject("Aucun produit demandé");
            return;
        }
        connected(call, () ->
            billing.queryProductDetailsAsync(
                QueryProductDetailsParams.newBuilder().setProductList(wanted).build(),
                (result, found) ->
                    ui(() -> {
                        if (!ok(result)) {
                            call.reject(result.getDebugMessage(), "indisponible");
                            return;
                        }
                        JSArray list = new JSArray();
                        for (ProductDetails p : found.getProductDetailsList()) {
                            ProductDetails.OneTimePurchaseOfferDetails offer = p.getOneTimePurchaseOfferDetails();
                            if (offer == null) continue;
                            products.put(p.getProductId(), p);
                            JSObject o = new JSObject();
                            o.put("id", p.getProductId());
                            o.put("price", offer.getFormattedPrice());
                            list.put(o);
                        }
                        JSObject out = new JSObject();
                        out.put("products", list);
                        call.resolve(out);
                    })
            )
        );
    }

    /** { id } vers { state } : « paid », « pending » (paiement en attente) ou « cancelled ». Les achats payés arrivent par « purchase ». */
    @PluginMethod
    public void buy(PluginCall call) {
        connected(call, () -> {
            ProductDetails p = products.get(call.getString("id", ""));
            if (p == null || p.getOneTimePurchaseOfferDetails() == null) {
                call.reject("Produit inconnu", "indisponible");
                return;
            }
            if (buying != null) {
                call.reject("Un achat est déjà en cours", "occupe");
                return;
            }
            BillingFlowParams.ProductDetailsParams.Builder item = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(p);
            String offer = p.getOneTimePurchaseOfferDetails().getOfferToken();
            if (offer != null && !offer.isEmpty()) item.setOfferToken(offer);
            buying = call;
            BillingResult result = billing.launchBillingFlow(
                getActivity(),
                BillingFlowParams.newBuilder().setProductDetailsParamsList(List.of(item.build())).build()
            );
            if (!ok(result)) onPurchases(result, null);
        });
    }

    private void onPurchases(BillingResult result, List<Purchase> purchases) {
        PluginCall call = buying;
        buying = null;
        int code = result.getResponseCode();
        if (code == BillingClient.BillingResponseCode.OK && purchases != null) {
            JSArray paid = paid(purchases);
            if (paid.length() > 0) {
                JSObject event = new JSObject();
                event.put("purchases", paid);
                notifyListeners("purchase", event);
            }
            finish(call, paid.length() > 0 ? "paid" : "pending");
        } else if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
            finish(call, "cancelled");
        } else if (call != null) {
            call.reject(result.getDebugMessage(), code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED ? "possede" : "echec");
        }
    }

    private static void finish(PluginCall call, String state) {
        if (call == null) return;
        JSObject out = new JSObject();
        out.put("state", state);
        call.resolve(out);
    }

    private static JSArray paid(List<Purchase> purchases) {
        JSArray list = new JSArray();
        for (Purchase p : purchases) {
            if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED) continue;
            for (String id : p.getProducts()) {
                JSObject o = new JSObject();
                o.put("id", id);
                o.put("token", p.getPurchaseToken());
                o.put("quantity", p.getQuantity());
                list.put(o);
            }
        }
        return list;
    }

    /** Achats payés mais pas encore consommés : jeu fermé pendant l'achat, paiement validé plus tard... */
    @PluginMethod
    public void unfinished(PluginCall call) {
        connected(call, () ->
            billing.queryPurchasesAsync(
                QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),
                (result, purchases) ->
                    ui(() -> {
                        if (!ok(result)) {
                            call.reject(result.getDebugMessage(), "indisponible");
                            return;
                        }
                        JSObject out = new JSObject();
                        out.put("purchases", paid(purchases));
                        call.resolve(out);
                    })
            )
        );
    }

    /** { token } : termine un achat déjà crédité, ce qui permet de racheter le même pack. */
    @PluginMethod
    public void consume(PluginCall call) {
        String token = call.getString("token", "");
        if (token.isEmpty()) {
            call.reject("Achat inconnu");
            return;
        }
        connected(call, () ->
            billing.consumeAsync(ConsumeParams.newBuilder().setPurchaseToken(token).build(), (result, t) -> {
                if (ok(result)) call.resolve();
                else call.reject(result.getDebugMessage(), "echec");
            })
        );
    }

    // --- Vidéos récompensées ---
    // Rien n'est demandé à Google tant que le joueur n'a pas choisi de regarder une vidéo.

    /** Vers { earned } une fois la vidéo fermée. */
    @PluginMethod
    public void watch(PluginCall call) {
        ui(() -> {
            if (adBusy) {
                call.reject("Une vidéo est déjà en cours", "occupe");
                return;
            }
            adBusy = true;
            if (BuildConfig.PUB_TEST) loadAd(call); // les pubs de test de Google n'ont pas de formulaire de consentement
            else consent(call);
        });
    }

    private void fail(PluginCall call, String why) {
        adBusy = false;
        call.reject(why, "indisponible");
    }

    private void consent(PluginCall call) {
        Activity activity = getActivity();
        ConsentInformation info = UserMessagingPlatform.getConsentInformation(activity);
        info.requestConsentInfoUpdate(
            activity,
            new ConsentRequestParameters.Builder().build(),
            () ->
                UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity, error -> {
                    if (info.canRequestAds()) loadAd(call);
                    else fail(call, error == null ? "Consentement absent" : error.getMessage());
                }),
            error -> {
                // Un choix déjà fait reste valable.
                if (info.canRequestAds()) loadAd(call);
                else fail(call, error.getMessage());
            }
        );
    }

    private void loadAd(PluginCall call) {
        if (!adsStarted) {
            adsStarted = true;
            MobileAds.initialize(getContext());
        }
        RewardedAd.load(
            getContext(),
            BuildConfig.PUB_RECOMPENSE,
            new AdRequest.Builder().build(),
            new RewardedAdLoadCallback() {
                @Override
                public void onAdLoaded(RewardedAd ad) {
                    showAd(call, ad);
                }

                @Override
                public void onAdFailedToLoad(LoadAdError error) {
                    fail(call, error.getMessage());
                }
            }
        );
    }

    private void showAd(PluginCall call, RewardedAd ad) {
        boolean[] earned = { false };
        ad.setFullScreenContentCallback(
            new FullScreenContentCallback() {
                @Override
                public void onAdDismissedFullScreenContent() {
                    adBusy = false;
                    JSObject out = new JSObject();
                    out.put("earned", earned[0]);
                    call.resolve(out);
                }

                @Override
                public void onAdFailedToShowFullScreenContent(AdError error) {
                    fail(call, error.getMessage());
                }
            }
        );
        ad.show(getActivity(), reward -> earned[0] = true);
    }

    /** Rouvre le choix de confidentialité des pubs. Vers { shown } : faux si le pays du joueur n'en demande pas. */
    @PluginMethod
    public void privacy(PluginCall call) {
        ui(() -> {
            Activity activity = getActivity();
            ConsentInformation info = UserMessagingPlatform.getConsentInformation(activity);
            info.requestConsentInfoUpdate(
                activity,
                new ConsentRequestParameters.Builder().build(),
                () -> {
                    boolean needed =
                        info.getPrivacyOptionsRequirementStatus() == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
                    JSObject out = new JSObject();
                    out.put("shown", needed);
                    if (!needed) {
                        call.resolve(out);
                        return;
                    }
                    UserMessagingPlatform.showPrivacyOptionsForm(activity, error -> {
                        if (error == null) call.resolve(out);
                        else call.reject(error.getMessage(), "indisponible");
                    });
                },
                error -> call.reject(error.getMessage(), "indisponible")
            );
        });
    }

    @Override
    protected void handleOnDestroy() {
        billing.endConnection();
    }
}
