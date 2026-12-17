package ru.fpchat.location;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONException;
import org.json.JSONObject;

final class LocationApi {
    private static final String URL_STRING = "https://fpchat.ru/api/location/android";
    static final class Refused extends IOException {}

    // Never follow a redirect with a credential. Nothing from the external intent
    // controls the endpoint, method or headers.
    static JSONObject send(String op, String token, JSONObject data) throws IOException, JSONException {
        HttpsURLConnection c = (HttpsURLConnection) new URL(URL_STRING).openConnection();
        try {
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(6000);
            c.setReadTimeout(6000);
            c.setRequestMethod("POST");
            c.setUseCaches(false);
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            byte[] body = data.put("op", op).put("token", token).toString().getBytes(StandardCharsets.UTF_8);
            c.setFixedLengthStreamingMode(body.length);
            try (OutputStream out = c.getOutputStream()) { out.write(body); }
            int status = c.getResponseCode();
            if (status >= 500 || status == 429 || status == 408) throw new IOException();
            if (status != 200) throw new Refused();
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] chunk = new byte[1024];
                int n;
                while ((n = in.read(chunk)) != -1) {
                    if (bytes.size() + n > 8192) throw new Refused();
                    bytes.write(chunk, 0, n);
                }
                JSONObject response = new JSONObject(bytes.toString("UTF-8"));
                if (!response.optBoolean("ok")) throw new Refused();
                return response;
            }
        } finally { c.disconnect(); }
    }
}
