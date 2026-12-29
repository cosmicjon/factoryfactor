package com.cosmicjon.factoryfactor;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.security.KeyStore;
import java.nio.charset.StandardCharsets;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name="FactoryVault")
public class FactoryVault extends Plugin {
    private static final String ALIAS = "ff.save.v1";
    private AtomicFile file(String name) {
        return new AtomicFile(new File(getContext().getNoBackupFilesDir(), name));
    }
    private SecretKey key(boolean create) throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(ALIAS)) return (SecretKey) ks.getKey(ALIAS, null);
        if (!create) throw new IOException();
        KeyGenerator gen = KeyGenerator.getInstance("AES","AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setKeySize(256).setBlockModes("GCM").setEncryptionPaddings("NoPadding").build());
        return gen.generateKey();
    }
    private String decode(byte[] data) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE,key(false),new GCMParameterSpec(128,data,0,12));
        return new String(c.doFinal(data,12,data.length-12),StandardCharsets.UTF_8);
    }
    @PluginMethod public synchronized void read(PluginCall call) {
        JSObject result = new JSObject();
        for (String name : new String[]{"current","previous"}) {
            try {
                result.put("data",decode(file(name).readFully()));
                result.put("recovered",name.equals("previous"));
                call.resolve(result); return;
            } catch (Exception ignored) {}
        }
        if (file("current").getBaseFile().exists() || file("previous").getBaseFile().exists())
            call.reject("Falha de integridade do salvamento.");
        else call.resolve(result);
    }
    private void writeFile(AtomicFile target, byte[] bytes) throws IOException {
        FileOutputStream out = target.startWrite();
        try { out.write(bytes); target.finishWrite(out); }
        catch (IOException ex) { target.failWrite(out); throw ex; }
    }
    @PluginMethod public synchronized void write(PluginCall call) {
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE,key(true));
            if(c.getIV().length != 12) throw new IOException();
            ByteArrayOutputStream data = new ByteArrayOutputStream();
            data.write(c.getIV());
            data.write(c.doFinal(call.getString("data").getBytes(StandardCharsets.UTF_8)));
            AtomicFile current = file("current");
            byte[] valid = null;
            try { byte[] old = current.readFully(); decode(old); valid = old; }
            catch (Exception ignored) {}
            if (valid != null) writeFile(file("previous"),valid);
            writeFile(current,data.toByteArray());
            call.resolve();
        } catch (Exception error) { call.reject("Não foi possível gravar a partida."); }
    }
}
