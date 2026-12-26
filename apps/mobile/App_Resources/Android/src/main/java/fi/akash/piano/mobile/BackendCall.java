package fi.akash.piano.mobile;

import android.os.Handler;
import android.os.Looper;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;

/**
 * A request to the backend that NativeScript's own can't make well: one whose
 * answer comes line by line for as long as the connection lasts, or one that
 * sends a file without copying it byte by byte on the app's main thread. The
 * listener hears of it on the main thread.
 */
public class BackendCall {
  public interface Listener {
    void onOpen(int status);

    void onLine(String line);

    /** Once, last: null when the answer ended by itself. */
    void onEnd(String error);
  }

  private static final int CONNECT_MS = 15_000;

  private final Handler main = new Handler(Looper.getMainLooper());
  private final Listener listener;
  private volatile HttpURLConnection connection;
  private volatile boolean cancelled;

  /** `silenceMs` without a byte means the connection is gone. */
  public BackendCall(
      String method,
      String url,
      String token,
      String contentType,
      ByteBuffer body,
      int silenceMs,
      Listener listener) {
    this.listener = listener;
    final byte[] bytes = body == null ? null : new byte[body.remaining()];
    if (body != null) body.get(bytes);
    new Thread(() -> run(method, url, token, contentType, bytes, silenceMs), "backend-call").start();
  }

  public void cancel() {
    cancelled = true;
    final HttpURLConnection open = connection;
    // closing it writes to the network, which the main thread may not
    if (open != null) new Thread(open::disconnect).start();
  }

  private void run(
      String method, String url, String token, String contentType, byte[] body, int silenceMs) {
    String error = null;
    try {
      final HttpURLConnection open = (HttpURLConnection) new URL(url).openConnection();
      connection = open;
      open.setRequestMethod(method);
      open.setRequestProperty("authorization", "Bearer " + token);
      open.setConnectTimeout(CONNECT_MS);
      open.setReadTimeout(silenceMs);
      open.setUseCaches(false);
      if (body != null) {
        open.setDoOutput(true);
        if (contentType != null) open.setRequestProperty("content-type", contentType);
        open.setFixedLengthStreamingMode(body.length);
        try (OutputStream out = open.getOutputStream()) {
          out.write(body);
        }
      }
      if (cancelled) throw new IOException("cancelled");
      final int status = open.getResponseCode();
      main.post(() -> listener.onOpen(status));
      if (status < 400)
        try (BufferedReader lines =
            new BufferedReader(
                new InputStreamReader(open.getInputStream(), StandardCharsets.UTF_8))) {
          for (String line; !cancelled && (line = lines.readLine()) != null; ) {
            final String read = line;
            if (!read.isEmpty()) main.post(() -> listener.onLine(read));
          }
        }
    } catch (Exception e) {
      error = String.valueOf(e);
    } finally {
      if (connection != null) connection.disconnect();
    }
    final String why = cancelled ? "cancelled" : error;
    main.post(() -> listener.onEnd(why));
  }
}
