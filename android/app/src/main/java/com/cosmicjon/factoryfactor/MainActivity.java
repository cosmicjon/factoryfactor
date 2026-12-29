package com.cosmicjon.factoryfactor;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(android.os.Bundle state) {
        registerPlugin(FactoryVault.class);
        super.onCreate(state);
    }
}
