package ru.fpchat.location;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.spec.SecretKeySpec;

// A different 256-bit key for each handoff, never the room key. The provider
// generates a fresh IV on each init, including after ambiguous HTTP failures.
final class PointCipher {
    static String newToken() {
        byte[] random = new byte[32];
        new SecureRandom().nextBytes(random);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(random);
    }

    static boolean valid(String value) {
        return value != null && value.matches("[A-Za-z0-9_-]{43}");
    }

    static String[] seal(String key, String point) throws GeneralSecurityException {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(Base64.getUrlDecoder().decode(key), "AES"));
        byte[] ciphertext = cipher.doFinal(point.getBytes(StandardCharsets.UTF_8));
        if (cipher.getIV().length != 12) throw new GeneralSecurityException("IV length");
        return new String[]{Base64.getEncoder().encodeToString(cipher.getIV()),
                Base64.getEncoder().encodeToString(ciphertext)};
    }
}
