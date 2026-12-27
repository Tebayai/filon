package com.tebayai.filon;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(BoutiquePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Les panneaux du jeu sont dessinés pour une taille de texte fixe.
        getBridge().getWebView().getSettings().setTextZoom(100);
    }
}
