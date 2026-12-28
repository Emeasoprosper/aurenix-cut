package com.aurenix.cut;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Collections;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Shows the editor, which ships inside the app, and connects it to the phone's files, microphone and gallery. */
public class MainActivity extends Activity {
  private static final String HOST = "appassets.androidplatform.net";
  private static final int PICK = 1, MIC = 2, STORE = 3;
  private WebView web;
  private ValueCallback<Uri[]> chooser;
  private PermissionRequest mic;
  private final Map<Integer, Save> saves = Collections.synchronizedMap(new HashMap<>());
  private int next = 1;
  private TextToSpeech tts;
  private volatile boolean ttsReady;

  private static class Save { OutputStream out; Uri uri; File file; String mime; }

  /** The fingerprint of the key that signs the real app. A changed copy has a different one and will not open. */
  private static final String KEY = "8703AF1B728AC3B442D220F804B7831DF453F0B981BD720FCDC79C075F388D58";

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    if (genuine()) { open(); takeSignIn(getIntent()); return; }
    android.widget.TextView t = new android.widget.TextView(this);
    t.setText("This copy of Aurenix Cut has been changed by someone else, so it will not open. Delete it and get the real app from aurenix-cut.vercel.app");
    t.setTextSize(18); t.setTextColor(0xFFEDF2F4); t.setBackgroundColor(0xFF12171B); t.setGravity(android.view.Gravity.CENTER); t.setPadding(64, 64, 64, 64);
    setContentView(t);
  }

  @SuppressWarnings("deprecation")
  private boolean genuine() {
    if (debug()) return true;
    try {
      android.content.pm.Signature[] s = Build.VERSION.SDK_INT >= 28
        ? getPackageManager().getPackageInfo(getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES).signingInfo.getApkContentsSigners()
        : getPackageManager().getPackageInfo(getPackageName(), PackageManager.GET_SIGNATURES).signatures;
      if (s == null || s.length != 1) return false;
      StringBuilder h = new StringBuilder();
      for (byte b : java.security.MessageDigest.getInstance("SHA-256").digest(s[0].toByteArray())) h.append(String.format(Locale.ROOT, "%02X", b));
      return KEY.contentEquals(h);
    } catch (PackageManager.NameNotFoundException | java.security.NoSuchAlgorithmException e) { return false; }
  }

  private void open() {
    web = new WebView(this);
    web.setBackgroundColor(0xFF12171B);
    if (debug()) WebView.setWebContentsDebuggingEnabled(true);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    s.setGeolocationEnabled(false);
    s.setTextZoom(100);
    web.addJavascriptInterface(new Bridge(), "AndroidApp");
    web.setWebViewClient(new Client());
    web.setWebChromeClient(new Chrome());
    setContentView(web);
    web.loadUrl("https://" + HOST + "/app");
  }

  /** The one-time code that comes back from the browser after Google sign-in. Useless without the secret kept in the app. */
  private String signIn = "";

  private void takeSignIn(Intent i) {
    Uri u = i == null ? null : i.getData();
    if (u == null || !"aurenixcut".equals(u.getScheme()) || !"signin".equals(u.getHost())) return;
    String c = u.getQueryParameter("code");
    if (c == null || !c.matches("[A-Za-z0-9._-]{20,1200}")) return;
    signIn = c;
    if (web != null) web.evaluateJavascript("window.takeSignIn && takeSignIn()", null);
  }

  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); takeSignIn(i); }

  private static final String BOX = "aurenix-secrets";

  private static javax.crypto.SecretKey box() throws java.security.GeneralSecurityException, IOException {
    java.security.KeyStore ks = java.security.KeyStore.getInstance("AndroidKeyStore");
    ks.load(null);
    if (ks.getKey(BOX, null) == null) {
      javax.crypto.KeyGenerator g = javax.crypto.KeyGenerator.getInstance("AES", "AndroidKeyStore");
      g.init(new android.security.keystore.KeyGenParameterSpec.Builder(BOX, android.security.keystore.KeyProperties.PURPOSE_ENCRYPT | android.security.keystore.KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes("GCM").setEncryptionPaddings("NoPadding").setKeySize(256).build());
      g.generateKey();
    }
    return (javax.crypto.SecretKey) ks.getKey(BOX, null);
  }

  private static final Map<String, String[]> APPS = new HashMap<>();
  static {
    APPS.put("tiktok", new String[]{"com.zhiliaoapp.musically", "com.ss.android.ugc.trill"});
    APPS.put("instagram", new String[]{"com.instagram.android"});
    APPS.put("whatsapp", new String[]{"com.whatsapp", "com.whatsapp.w4b"});
    APPS.put("youtube", new String[]{"com.google.android.youtube"});
    APPS.put("facebook", new String[]{"com.facebook.katana", "com.facebook.lite"});
    APPS.put("x", new String[]{"com.twitter.android"});
    APPS.put("telegram", new String[]{"org.telegram.messenger"});
  }
  private volatile String shareTo = "";

  private String installed(String app) {
    String[] l = APPS.get(app);
    if (l != null) for (String p : l) if (getPackageManager().getLaunchIntentForPackage(p) != null) return p;
    return null;
  }

  private boolean debug() { return (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0; }

  @Override public void onBackPressed() {
    if (web == null) { finish(); return; }
    web.evaluateJavascript("window.goBack ? goBack() : false", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
  }

  @Override protected void onDestroy() { if (tts != null) tts.shutdown(); if (web != null) { web.destroy(); web = null; } super.onDestroy(); }

  private static String mime(String p) {
    String e = p.substring(p.lastIndexOf('.') + 1);
    switch (e) {
      case "html": return "text/html";
      case "js": case "mjs": return "text/javascript";
      case "css": return "text/css";
      case "svg": return "image/svg+xml";
      case "png": return "image/png";
      case "wasm": return "application/wasm";
      case "woff2": return "font/woff2";
      case "mp4": return "video/mp4";
      default: return "application/octet-stream";
    }
  }

  private class Client extends WebViewClient {
    @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
      Uri u = r.getUrl();
      if (!HOST.equals(u.getHost())) return null;
      String p = u.getPath() == null ? "/" : u.getPath();
      if (p.equals("/") || p.equals("/app")) p = "/app.html";
      Map<String, String> h = new HashMap<>();
      h.put("Cache-Control", "no-cache");
      try {
        String m = mime(p);
        boolean text = m.startsWith("text/") || m.endsWith("xml");
        return new WebResourceResponse(m, text ? "utf-8" : null, 200, "OK", h, getAssets().open("www" + p));
      } catch (IOException e) {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new ByteArrayInputStream(new byte[0]));
      }
    }

    @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
      Uri u = r.getUrl();
      if (HOST.equals(u.getHost())) return false;
      if ("https".equals(u.getScheme()) || "http".equals(u.getScheme())) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException ignored) { }
      }
      return true;
    }

    @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
      if (v == web) { web.destroy(); open(); }
      return true;
    }
  }

  private class Chrome extends WebChromeClient {
    @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
      if (chooser != null) chooser.onReceiveValue(null);
      chooser = cb;
      java.util.LinkedHashSet<String> types = new java.util.LinkedHashSet<>();
      boolean any = false;
      for (String a : p.getAcceptTypes()) for (String t : a.split(",")) {
        t = t.trim();
        if (t.contains("/")) types.add(t); else if (!t.isEmpty()) any = true;
      }
      Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE);
      i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
      if (types.isEmpty() || any) i.setType("*/*");
      else { i.setType(types.size() == 1 ? types.iterator().next() : "*/*"); i.putExtra(Intent.EXTRA_MIME_TYPES, types.toArray(new String[0])); }
      try { startActivityForResult(i, PICK); } catch (ActivityNotFoundException e) { chooser = null; cb.onReceiveValue(null); }
      return true;
    }

    @Override public void onPermissionRequest(PermissionRequest r) {
      runOnUiThread(() -> {
        boolean audio = false;
        for (String x : r.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x)) audio = true;
        if (!audio || !HOST.equals(r.getOrigin().getHost())) { r.deny(); return; }
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        else { mic = r; requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MIC); }
      });
    }
  }

  @Override protected void onActivityResult(int code, int result, Intent data) {
    super.onActivityResult(code, result, data);
    if (code != PICK || chooser == null) return;
    Uri[] out = null;
    if (result == RESULT_OK && data != null) {
      ClipData c = data.getClipData();
      if (c != null) { out = new Uri[c.getItemCount()]; for (int i = 0; i < out.length; i++) out[i] = c.getItemAt(i).getUri(); }
      else if (data.getData() != null) out = new Uri[]{data.getData()};
    }
    chooser.onReceiveValue(out);
    chooser = null;
  }

  @Override public void onRequestPermissionsResult(int code, String[] p, int[] g) {
    super.onRequestPermissionsResult(code, p, g);
    boolean ok = g.length > 0 && g[0] == PackageManager.PERMISSION_GRANTED;
    if (code == MIC && mic != null) { if (ok) mic.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE}); else mic.deny(); mic = null; }
  }

  /** Called by the editor. Files arrive in small pieces so long videos do not fill the memory. */
  private class Bridge {
    @JavascriptInterface public boolean debug() { return MainActivity.this.debug(); }

    /** The phone's offline voices as JSON, Nigerian English first. Empty while the engine is starting. */
    @JavascriptInterface public String voices() {
      if (tts == null) {
        tts = new TextToSpeech(MainActivity.this, st -> ttsReady = st == TextToSpeech.SUCCESS);
        return "[]";
      }
      if (!ttsReady || tts.getVoices() == null) return "[]";
      List<Voice> l = new ArrayList<>();
      for (Voice v : tts.getVoices()) if (!v.isNetworkConnectionRequired() && !v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) l.add(v);
      l.sort((a, b) -> { int d = rank(a) - rank(b); return d != 0 ? d : (a.getLocale().getDisplayName(Locale.ENGLISH) + a.getName()).compareTo(b.getLocale().getDisplayName(Locale.ENGLISH) + b.getName()); });
      org.json.JSONArray out = new org.json.JSONArray();
      Map<String, Integer> count = new HashMap<>();
      try {
        for (Voice v : l) {
          String n = v.getLocale().getDisplayName(Locale.ENGLISH);
          int k = count.merge(n, 1, Integer::sum);
          out.put(new org.json.JSONObject().put("id", v.getName()).put("name", n + " " + k));
        }
      } catch (org.json.JSONException e) { return "[]"; }
      return out.toString();
    }

    private int rank(Voice v) {
      String c = v.getLocale().getCountry(), g = v.getLocale().getLanguage();
      return c.equals("NG") ? 0 : g.equals("en") ? 1 : 2;
    }

    @JavascriptInterface public void speak(int id, String text, String voice) {
      File f = new File(getCacheDir(), "voice" + id + ".wav");
      if (!ttsReady) { spoken(id, f, "Turn on Text to speech in your phone settings first."); return; }
      for (Voice v : tts.getVoices()) if (v.getName().equals(voice)) tts.setVoice(v);
      tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
        @Override public void onStart(String u) { }
        @Override public void onDone(String u) { spoken(id, f, null); }
        @Override public void onError(String u) { spoken(id, f, "The phone could not make that voice. Try another one."); }
      });
      if (text.length() > TextToSpeech.getMaxSpeechInputLength()) { spoken(id, f, "That text is too long. Split it into parts."); return; }
      if (tts.synthesizeToFile(text, null, f, "u" + id) != TextToSpeech.SUCCESS) spoken(id, f, "The phone could not make that voice. Try another one.");
    }

    private void spoken(int id, File f, String error) {
      String b = "";
      if (error == null) try { b = Base64.encodeToString(java.nio.file.Files.readAllBytes(f.toPath()), Base64.NO_WRAP); } catch (IOException e) { error = "The voice file could not be read."; }
      f.delete();
      String js = "nativeVoice(" + id + ",'" + b + "'," + (error == null ? "null" : org.json.JSONObject.quote(error)) + ")";
      runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); });
    }

    @JavascriptInterface public String signInCode() { String c = signIn; signIn = ""; return c; }

    @JavascriptInterface public String seal(String s) {
      try {
        javax.crypto.Cipher c = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
        c.init(javax.crypto.Cipher.ENCRYPT_MODE, box());
        return Base64.encodeToString(c.getIV(), Base64.NO_WRAP) + "." + Base64.encodeToString(c.doFinal(s.getBytes(java.nio.charset.StandardCharsets.UTF_8)), Base64.NO_WRAP);
      } catch (java.security.GeneralSecurityException | IOException | RuntimeException e) { return ""; }
    }

    @JavascriptInterface public String unseal(String s) {
      try {
        String[] p = s.split("\\.");
        javax.crypto.Cipher c = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
        c.init(javax.crypto.Cipher.DECRYPT_MODE, box(), new javax.crypto.spec.GCMParameterSpec(128, Base64.decode(p[0], Base64.NO_WRAP)));
        return new String(c.doFinal(Base64.decode(p[1], Base64.NO_WRAP)), java.nio.charset.StandardCharsets.UTF_8);
      } catch (java.security.GeneralSecurityException | IOException | RuntimeException e) { return ""; }
    }

    /** Which of the known apps are on this phone, as a comma list. */
    @JavascriptInterface public String shareApps() {
      StringBuilder b = new StringBuilder();
      for (String a : new String[]{"tiktok", "whatsapp", "instagram", "youtube", "facebook", "x", "telegram"}) if (installed(a) != null) b.append(b.length() > 0 ? "," : "").append(a);
      return b.toString();
    }

    @JavascriptInterface public void shareWith(String app) { shareTo = APPS.containsKey(app) ? app : ""; }

    @JavascriptInterface public void shareText(String t) {
      Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, t);
      runOnUiThread(() -> { try { startActivity(Intent.createChooser(i, null)); } catch (ActivityNotFoundException ignored) { } });
    }

    @JavascriptInterface public void keepOn(boolean on) {
      runOnUiThread(() -> { if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); });
    }

    @JavascriptInterface public int begin(String name, String mime) {
      name = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "").trim();
      if (name.isEmpty() || name.startsWith(".")) name = "Aurenix Cut" + name;
      boolean vid = mime.startsWith("video/"), img = mime.startsWith("image/"), aud = mime.startsWith("audio/");
      String dir = vid ? Environment.DIRECTORY_MOVIES : img ? Environment.DIRECTORY_PICTURES : aud ? Environment.DIRECTORY_MUSIC : Environment.DIRECTORY_DOWNLOADS;
      Save s = new Save();
      s.mime = mime.isEmpty() ? "application/octet-stream" : mime;
      try {
        if (Build.VERSION.SDK_INT >= 29) {
          ContentValues v = new ContentValues();
          v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
          v.put(MediaStore.MediaColumns.MIME_TYPE, s.mime);
          v.put(MediaStore.MediaColumns.RELATIVE_PATH, dir + "/Aurenix Cut");
          v.put(MediaStore.MediaColumns.IS_PENDING, 1);
          Uri base = vid ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : img ? MediaStore.Images.Media.EXTERNAL_CONTENT_URI : aud ? MediaStore.Audio.Media.EXTERNAL_CONTENT_URI : MediaStore.Downloads.EXTERNAL_CONTENT_URI;
          s.uri = getContentResolver().insert(base, v);
          if (s.uri == null) return 0;
          s.out = getContentResolver().openOutputStream(s.uri);
        } else {
          if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, STORE));
            return -1;
          }
          File d = new File(Environment.getExternalStoragePublicDirectory(dir), "Aurenix Cut");
          if (!d.exists() && !d.mkdirs()) return 0;
          s.file = new File(d, name);
          int dot = name.lastIndexOf('.');
          for (int i = 1; s.file.exists(); i++) s.file = new File(d, dot > 0 ? name.substring(0, dot) + " (" + i + ")" + name.substring(dot) : name + " (" + i + ")");
          s.out = new FileOutputStream(s.file);
        }
      } catch (IOException | RuntimeException e) { return 0; }
      if (s.out == null) return 0;
      synchronized (saves) { saves.put(next, s); return next++; }
    }

    @JavascriptInterface public boolean write(int id, String b64) {
      Save s = saves.get(id);
      if (s == null) return false;
      try { s.out.write(Base64.decode(b64, Base64.DEFAULT)); return true; }
      catch (IOException | IllegalArgumentException e) { cancel(id); return false; }
    }

    @JavascriptInterface public void cancel(int id) {
      Save s = saves.remove(id);
      if (s == null) return;
      try { s.out.close(); } catch (IOException ignored) { }
      if (s.uri != null) getContentResolver().delete(s.uri, null, null); else if (s.file != null) s.file.delete();
    }

    @JavascriptInterface public boolean end(int id, boolean share) {
      Save s = saves.remove(id);
      if (s == null) return false;
      try { s.out.close(); } catch (IOException e) { return false; }
      if (s.uri != null) {
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.IS_PENDING, 0);
        getContentResolver().update(s.uri, v, null, null);
        if (share) send(s.uri, s.mime);
      } else MediaScannerConnection.scanFile(MainActivity.this, new String[]{s.file.getPath()}, new String[]{s.mime}, (path, uri) -> { if (share && uri != null) send(uri, s.mime); });
      return true;
    }

    private void send(Uri u, String m) {
      Intent i = new Intent(Intent.ACTION_SEND).setType(m).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      i.setClipData(ClipData.newRawUri("", u));
      String to = installed(shareTo);
      shareTo = "";
      runOnUiThread(() -> {
        if (to != null) try { startActivity(new Intent(i).setPackage(to)); return; } catch (ActivityNotFoundException ignored) { }
        startActivity(Intent.createChooser(i, "Share"));
      });
    }
  }
}
