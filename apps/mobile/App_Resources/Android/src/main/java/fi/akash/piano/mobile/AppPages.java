package fi.akash.piano.mobile;

import android.content.Context;
import android.graphics.Bitmap;
import android.net.Uri;
import android.webkit.MimeTypeMap;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

/**
 * Serves a WebView the pages that ship in the app (src/assets), and nothing
 * else: no file of the app's own storage and no other site. The rest it hands
 * to the web view plugin's client. It is Java, as Android asks for files on a
 * background thread, where the JavaScript runtime can't answer.
 */
public class AppPages extends WebViewClient {
  /** The address Google keeps free for an app's own pages. */
  private static final String HOST = "appassets.androidplatform.net";

  private static final String RULES =
      "default-src 'self' data: blob:; script-src 'self' 'wasm-unsafe-eval';"
          + " style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none';"
          + " form-action 'none'";

  private final Context context;
  private final WebViewClient plugin;

  public AppPages(Context context, WebViewClient plugin) {
    this.context = context.getApplicationContext();
    this.plugin = plugin;
  }

  private static boolean ours(Uri url) {
    return "https".equals(url.getScheme()) && HOST.equals(url.getHost());
  }

  @Override
  public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
    Uri url = request.getUrl();
    if (!ours(url)) return null;
    Map<String, String> headers = new HashMap<>();
    headers.put("Content-Security-Policy", RULES);
    try {
      return new WebResourceResponse(
          type(url.getPath()),
          "utf-8",
          200,
          "OK",
          headers,
          context.getAssets().open("app/assets" + url.getPath()));
    } catch (IOException e) {
      return new WebResourceResponse(
          "text/plain", "utf-8", 404, "Not Found", headers, new ByteArrayInputStream(new byte[0]));
    }
  }

  private static String type(String path) {
    String ending = path.substring(path.lastIndexOf('.') + 1);
    // older Androids don't know these two
    if (ending.equals("js")) return "text/javascript";
    if (ending.equals("wasm")) return "application/wasm";
    String known = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ending);
    return known == null ? "application/octet-stream" : known;
  }

  /** The pages lead nowhere else. */
  @Override
  public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
    return !ours(request.getUrl());
  }

  @Override
  public void onPageStarted(WebView view, String url, Bitmap favicon) {
    plugin.onPageStarted(view, url, favicon);
  }

  @Override
  public void onPageFinished(WebView view, String url) {
    plugin.onPageFinished(view, url);
  }

  @Override
  public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
    plugin.onReceivedError(view, request, error);
  }
}
