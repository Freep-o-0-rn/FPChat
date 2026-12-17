package ru.fpchat.location;

// JVM-only interoperability fixture for the browser and test server.
public final class CheckCipher {
    public static void main(String[] args) throws Exception {
        String key = new java.io.BufferedReader(new java.io.InputStreamReader(System.in)).readLine();
        if (!PointCipher.valid(key) || !PointCipher.valid(PointCipher.newToken())) throw new AssertionError();
        String json = "{\"latitude\":55.12345,\"longitude\":82.98765,\"accuracy\":12}";
        String[] first = PointCipher.seal(key, json);
        String[] second = PointCipher.seal(key, json);
        if (first[0].equals(second[0])) throw new AssertionError();
        System.out.println(first[0] + " " + first[1]);
    }
}
