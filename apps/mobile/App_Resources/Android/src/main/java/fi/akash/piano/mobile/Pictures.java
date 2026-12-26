package fi.akash.piano.mobile;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.ImageDecoder;
import android.graphics.Matrix;
import android.graphics.pdf.PdfRenderer;
import android.media.ExifInterface;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;

/**
 * Pictures of printed music made off the app's main thread, which hears of
 * them through the listener: photos as JPEG files, and a PDF's pages as PNG
 * files.
 */
public class Pictures {
  public interface Listener {
    /** Before a page is drawn, 1-based. */
    void onPage(int page, int pages);

    /** Once, last. `error`: null when all went well, else "locked" for a PDF
     * with a password, or what went wrong. */
    void onEnd(String error);
  }

  private interface Work {
    void run() throws Exception;
  }

  private static final int JPEG_QUALITY = 90;

  private final Handler main = new Handler(Looper.getMainLooper());
  private final Listener listener;
  private volatile boolean cancelled;

  public Pictures(Listener listener) {
    this.listener = listener;
  }

  public void cancel() {
    cancelled = true;
  }

  /** The picture at `from` upright as a JPEG file, at most `maxWidth` wide. */
  public void jpeg(Context context, String from, String to, int maxWidth) {
    start(
        () -> {
          final Bitmap picture = upright(context, Uri.parse(from), maxWidth);
          write(picture, Bitmap.CompressFormat.JPEG, to);
        });
  }

  /** Each page of a PDF, `width` pixels wide, as `folder`/1.png and so on. */
  public void pages(String pdf, String folder, int width) {
    start(
        () -> {
          try (ParcelFileDescriptor file =
                  ParcelFileDescriptor.open(new File(pdf), ParcelFileDescriptor.MODE_READ_ONLY);
              PdfRenderer renderer = new PdfRenderer(file)) {
            final int pages = renderer.getPageCount();
            for (int i = 0; i < pages && !cancelled; i++) {
              final int page = i + 1;
              main.post(() -> listener.onPage(page, pages));
              try (PdfRenderer.Page drawn = renderer.openPage(i)) {
                final int height =
                    Math.max(1, Math.round((float) width * drawn.getHeight() / drawn.getWidth()));
                final Bitmap picture = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
                picture.eraseColor(Color.WHITE);
                drawn.render(picture, null, null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT);
                write(picture, Bitmap.CompressFormat.PNG, folder + "/" + page + ".png");
              }
            }
          }
        });
  }

  private void start(Work work) {
    new Thread(
            () -> {
              String error = null;
              try {
                work.run();
              } catch (SecurityException e) {
                error = "locked";
              } catch (Exception | OutOfMemoryError e) {
                error = String.valueOf(e);
              }
              final String why = cancelled ? "cancelled" : error;
              main.post(() -> listener.onEnd(why));
            },
            "pictures")
        .start();
  }

  private static void write(Bitmap picture, Bitmap.CompressFormat format, String to)
      throws IOException {
    try (FileOutputStream out = new FileOutputStream(to)) {
      if (!picture.compress(format, JPEG_QUALITY, out)) throw new IOException("not written");
    } finally {
      picture.recycle();
    }
  }

  private static Bitmap upright(Context context, Uri from, int maxWidth) throws IOException {
    if (Build.VERSION.SDK_INT >= 28)
      return ImageDecoder.decodeBitmap(
          ImageDecoder.createSource(context.getContentResolver(), from),
          (decoder, info, source) -> {
            decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
            final int width = info.getSize().getWidth();
            if (width > maxWidth)
              decoder.setTargetSize(
                  maxWidth, Math.round((float) info.getSize().getHeight() * maxWidth / width));
          });
    final Bitmap read;
    try (InputStream in = context.getContentResolver().openInputStream(from)) {
      read = BitmapFactory.decodeStream(in);
    }
    if (read == null) throw new IOException("not a picture");
    final Matrix turn = new Matrix();
    final boolean sideways;
    try (InputStream in = context.getContentResolver().openInputStream(from)) {
      final int way =
          new ExifInterface(in)
              .getAttributeInt(
                  ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
      sideways =
          way == ExifInterface.ORIENTATION_ROTATE_90
              || way == ExifInterface.ORIENTATION_ROTATE_270;
      if (way == ExifInterface.ORIENTATION_ROTATE_90) turn.postRotate(90);
      else if (way == ExifInterface.ORIENTATION_ROTATE_180) turn.postRotate(180);
      else if (way == ExifInterface.ORIENTATION_ROTATE_270) turn.postRotate(270);
    }
        final float scale =
        Math.min(1f, (float) maxWidth / (sideways ? read.getHeight() : read.getWidth()));
    turn.postScale(scale, scale);
    return Bitmap.createBitmap(read, 0, 0, read.getWidth(), read.getHeight(), turn, true);
  }
}
