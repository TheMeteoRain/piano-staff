package fi.akash.piano.mobile;

import android.app.Activity;
import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Prints an HTML page with Android's print dialog. */
public class Printer {
  /** 12 mm, in thousandths of an inch */
  private static final int MARGIN = 472;

  /** Kept while the print dialog asks it for its pages. */
  private static WebView page;

  public static void print(Activity activity, String name, String html) {
    page = new WebView(activity);
    page.setWebViewClient(
        new WebViewClient() {
          @Override
          public void onPageFinished(WebView view, String url) {
            if (view != page) return;
            final PrintManager printing =
                (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
            printing.print(
                name,
                view.createPrintDocumentAdapter(name),
                new PrintAttributes.Builder()
                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                    .setMinMargins(
                        new PrintAttributes.Margins(MARGIN, MARGIN, MARGIN, MARGIN))
                    .build());
          }
        });
    page.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
  }
}
