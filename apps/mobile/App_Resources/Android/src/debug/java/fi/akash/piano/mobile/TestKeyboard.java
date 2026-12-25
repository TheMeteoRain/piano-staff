package fi.akash.piano.mobile;

import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.midi.MidiDeviceService;
import android.media.midi.MidiReceiver;
import android.util.Log;
import java.io.IOException;

/**
 * A virtual MIDI keyboard in debug builds, which Android offers to apps as it
 * offers a real one, so the end-to-end tests run the app's whole MIDI path.
 * adb plays it (only the shell may): e2e/keyboard.mjs.
 */
public class TestKeyboard extends MidiDeviceService {
  private static TestKeyboard running;

  @Override
  public void onCreate() {
    super.onCreate();
    running = this;
  }

  @Override
  public void onDestroy() {
    running = null;
    super.onDestroy();
  }

  @Override
  public MidiReceiver[] onGetInputPortReceivers() {
    return new MidiReceiver[0];
  }

  /** `--ez plug true|false` plugs it in or out, `--es bytes 903C50` sends. */
  public static class Keys extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
      if (intent.hasExtra("plug"))
        context
            .getPackageManager()
            .setComponentEnabledSetting(
                new ComponentName(context, TestKeyboard.class),
                intent.getBooleanExtra("plug", false)
                    ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                    : PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                PackageManager.DONT_KILL_APP);
      String hex = intent.getStringExtra("bytes");
      if (hex == null) return;
      if (running == null) {
        Log.w("TestKeyboard", "no app is listening");
        return;
      }
      byte[] bytes = new byte[hex.length() / 2];
      for (int i = 0; i < bytes.length; i++)
        bytes[i] = (byte) Integer.parseInt(hex.substring(2 * i, 2 * i + 2), 16);
      try {
        running.getOutputPortReceivers()[0].send(bytes, 0, bytes.length);
      } catch (IOException e) {
        Log.w("TestKeyboard", "could not send", e);
      }
    }
  }
}
