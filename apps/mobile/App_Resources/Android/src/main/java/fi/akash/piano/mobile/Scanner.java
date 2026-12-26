package fi.akash.piano.mobile;

import android.app.Activity;
import android.content.Intent;
import android.content.IntentSender;
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions;
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning;
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult;
import java.util.List;

/**
 * Google's document scanner (app.gradle), which Google Play services run: the
 * app needs no camera permission. It is here because its classes can't be
 * reached from JavaScript.
 */
public class Scanner {
  public interface Listener {
    /** What starts the scanner. */
    void onReady(IntentSender start);

    /** There is none here: no Google Play services, or too little memory. */
    void onNone(String error);
  }

  /** `pages`: the most to take, 0 for any number. */
  public static void prepare(Activity activity, int pages, Listener listener) {
    // finds each page's edges and straightens it, and changes nothing else
    final GmsDocumentScannerOptions.Builder options =
        new GmsDocumentScannerOptions.Builder()
            .setGalleryImportAllowed(false)
            .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG)
            .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_BASE);
    if (pages > 0) options.setPageLimit(pages);
    GmsDocumentScanning.getClient(options.build())
        .getStartScanIntent(activity)
        .addOnSuccessListener(listener::onReady)
        .addOnFailureListener(error -> listener.onNone(String.valueOf(error)));
  }

  /** The addresses of the pages scanned, in order. */
  public static String[] pages(Intent intent) {
    final GmsDocumentScanningResult result =
        GmsDocumentScanningResult.fromActivityResultIntent(intent);
    final List<GmsDocumentScanningResult.Page> pages = result == null ? null : result.getPages();
    if (pages == null) return new String[0];
    final String[] addresses = new String[pages.size()];
    for (int i = 0; i < addresses.length; i++) addresses[i] = pages.get(i).getImageUri().toString();
    return addresses;
  }
}
