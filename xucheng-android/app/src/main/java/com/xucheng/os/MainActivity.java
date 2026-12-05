package com.xucheng.os;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import android.widget.EditText;
import android.speech.RecognizerIntent;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Locale;

public class MainActivity extends androidx.fragment.app.FragmentActivity {
    private static final int REQUEST_OPEN = 4101;
    private static final int REQUEST_SAVE = 4102;
    private static final int REQUEST_VOICE = 4103;
    private static final int REQUEST_IMPORT_DOCUMENTS = 4106;
    private static final int REQUEST_EXPORT_DOCUMENT_BUNDLE = 4107;
    private static final int REQUEST_IMPORT_DOCUMENT_BUNDLE = 4108;
    private static final int REQUEST_ON_DEVICE_AUDIO_PERMISSION = 4109;
    private static final int REQUEST_LOCAL_MODEL = 4111;
    private LocalModelEngine localModel;
    private static final String APP_HOST = "appassets.androidplatform.net";
    private WebView webView;
    private ValueCallback<Uri[]> fileCallback;
    private byte[] pendingSave;
    private String pendingMime = "application/octet-stream";
    private String pendingDocumentManifest = "[]";
    private com.k2fsa.sherpa.onnx.OnlineRecognizer sherpaRecognizer;
    private android.media.AudioRecord voiceAudioRecord;
    private volatile boolean voiceActive = false;
    private Thread voiceThread;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        localModel=new LocalModelEngine(getApplicationContext());
        getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
        initBiometric();
        getWindow().setStatusBarColor(0xFF183F34);
        getWindow().setNavigationBarColor(0xFF102B22);
        webView = new WebView(this);
        setContentView(webView);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
        webView.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!"https".equals(uri.getScheme()) || !APP_HOST.equals(uri.getHost())) return blocked();
                String path = uri.getPath();
                if (path != null && path.startsWith("/media/")) {
                    String id = path.substring("/media/".length());
                    java.io.File file = findStoredDocument(id);
                    if (file == null || !file.isFile()) return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
                    try { return new WebResourceResponse(mime(file.getName()), null, new java.io.FileInputStream(file)); }
                    catch (Exception e) { return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0])); }
                }
                if (path == null || path.equals("/") || path.equals("/assets/")) path = "/assets/index.html";
                if (!path.startsWith("/assets/") || path.contains("..")) return blocked();
                String name = path.substring("/assets/".length());
                try {
                    InputStream in = getAssets().open(name);
                    return new WebResourceResponse(mime(name), "UTF-8", in);
                } catch (Exception e) { return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0])); }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                return !("https".equals(u.getScheme()) && APP_HOST.equals(u.getHost()));
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onJsAlert(WebView view, String url, String message, android.webkit.JsResult result) {
                new AlertDialog.Builder(MainActivity.this).setMessage(message).setPositiveButton("确定", (d, w) -> result.confirm()).setOnCancelListener(d -> result.cancel()).show();
                return true;
            }
            @Override public boolean onJsConfirm(WebView view, String url, String message, android.webkit.JsResult result) {
                new AlertDialog.Builder(MainActivity.this).setMessage(message)
                    .setPositiveButton("确定", (d, w) -> result.confirm())
                    .setNegativeButton("取消", (d, w) -> result.cancel())
                    .setOnCancelListener(d -> result.cancel()).show();
                return true;
            }
            @Override public boolean onJsPrompt(WebView view, String url, String message, String defaultValue, android.webkit.JsPromptResult result) {
                EditText input = new EditText(MainActivity.this);
                final String secretPrefix = "\u001fXUCHENG_SECRET\u001f";
                final boolean secret = message != null && message.startsWith(secretPrefix);
                final String label = secret ? message.substring(secretPrefix.length()) : message;
                input.setSingleLine(true);
                input.setInputType(android.text.InputType.TYPE_CLASS_TEXT | (secret
                    ? android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD
                    : android.text.InputType.TYPE_TEXT_VARIATION_NORMAL));
                input.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_DONE |
                    (secret ? android.view.inputmethod.EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING : 0));
                input.setText(defaultValue == null ? "" : defaultValue);
                if (!secret) input.setSelection(input.length());
                AlertDialog dialog = new AlertDialog.Builder(MainActivity.this).setMessage(label).setView(input)
                    .setPositiveButton("确定", (d, w) -> result.confirm(input.getText().toString()))
                    .setNegativeButton("取消", (d, w) -> result.cancel())
                    .setOnCancelListener(d -> result.cancel()).create();
                dialog.setOnDismissListener(d -> { if(secret) input.getText().clear(); });
                input.requestFocus();
                dialog.getWindow().setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE);
                dialog.show();
                input.setOnEditorActionListener((v, action, event) -> {
                    if(action == android.view.inputmethod.EditorInfo.IME_ACTION_DONE) {
                        dialog.getButton(AlertDialog.BUTTON_POSITIVE).performClick();
                        return true;
                    }
                    return false;
                });
                return true;
            }
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                try { startActivityForResult(intent, REQUEST_OPEN); }
                catch (ActivityNotFoundException e) { fileCallback = null; callback.onReceiveValue(null); Toast.makeText(MainActivity.this, "没有可用的文件选择器", Toast.LENGTH_LONG).show(); }
                return true;
            }
        });
        webView.loadUrl("https://" + APP_HOST + "/assets/index.html");
    }

    private WebResourceResponse blocked() {
        return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden", null, new ByteArrayInputStream(new byte[0]));
    }
    private String mime(String name) {
        String n = name.toLowerCase(Locale.ROOT);
        if (n.endsWith(".html")) return "text/html";
        if (n.endsWith(".js")) return "text/javascript";
        if (n.endsWith(".css")) return "text/css";
        if (n.endsWith(".svg")) return "image/svg+xml";
        if (n.endsWith(".json") || n.endsWith(".webmanifest")) return "application/json";
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
        if (n.endsWith(".webp")) return "image/webp";
        if (n.endsWith(".gif")) return "image/gif";
        if (n.endsWith(".svg")) return "image/svg+xml";
        if (n.endsWith(".pdf")) return "application/pdf";
        if (n.endsWith(".mp3")) return "audio/mpeg";
        if (n.endsWith(".m4a")) return "audio/mp4";
        if (n.endsWith(".mp4")) return "video/mp4";
        return "application/octet-stream";
    }

    private class AndroidBridge {
        @JavascriptInterface public boolean localModelSupported(){return localModel!=null&&localModel.supported();}
        @JavascriptInterface public boolean localModelReady(){return localModel!=null&&localModel.ready();}
        @JavascriptInterface public boolean localModelBusy(){return localModel!=null&&localModel.busy();}
        @JavascriptInterface public String localModelDiagnostics(){return localModel==null?"本机模型引擎尚未初始化":localModel.diagnostics();}
        @JavascriptInterface public void pickLocalModel(){runOnUiThread(()->{try{Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("*/*");startActivityForResult(i,REQUEST_LOCAL_MODEL);}catch(Exception e){js("XuchengLocalModelStatus","","无法打开文件选择器");}});}
        @JavascriptInterface public void downloadLocalModel(){localModel.download((m,e)->js("XuchengLocalModelStatus",m,e));}
        @JavascriptInterface public void cancelLocalModel(){if(localModel!=null)localModel.cancel();}
        @JavascriptInterface public void deleteLocalModel(){localModel.delete((m,e)->js("XuchengLocalModelStatus",m,e));}
        @JavascriptInterface public boolean hasBiometricUnlock(){return prefs().contains("bio_cipher");}
        @JavascriptInterface public boolean isBiometricAvailable(){return bioAvailable();}
        @JavascriptInterface public void enableBiometric(String pass){runOnUiThread(()->bioAuth(true,pass));}
        @JavascriptInterface public void authenticateBiometric(){runOnUiThread(()->bioAuth(false,""));}
        @JavascriptInterface public void disableBiometric(){runOnUiThread(()->clearBio());}
        @JavascriptInterface public void updateBackupSnapshot(String envelope){snapshot(envelope);}
        @JavascriptInterface public void configureAutoBackup(boolean on,int days,int retention){runOnUiThread(()->backupPolicy(on,days,retention));}
        @JavascriptInterface public void runBackupNow(){runOnUiThread(()->androidx.work.WorkManager.getInstance(MainActivity.this).enqueueUniqueWork("xucheng-backup-now",androidx.work.ExistingWorkPolicy.KEEP,new androidx.work.OneTimeWorkRequest.Builder(AutoBackupWorker.class).setInputData(new androidx.work.Data.Builder().putBoolean("manual",true).build()).build()));}
        @JavascriptInterface public void selectBackupFolder(){runOnUiThread(()->chooseBackupFolder());}
        @JavascriptInterface public long getLastBackupAt(){return prefs().getLong("backup_last_success",0);}
        @JavascriptInterface public boolean hasNotificationPermission(){return androidx.core.app.NotificationManagerCompat.from(MainActivity.this).areNotificationsEnabled();}
        @JavascriptInterface public void requestNotificationPermission(){runOnUiThread(()->{if(android.os.Build.VERSION.SDK_INT>=33)requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},4105);});}
        @JavascriptInterface public void scheduleReminder(String id,String ignored,long at){runOnUiThread(()->remind(id,at));}
        @JavascriptInterface public void cancelReminder(String id){runOnUiThread(()->cancelRemind(id));}
        @JavascriptInterface public void reconcileReminders(String ids){runOnUiThread(()->reconcile(ids));}
        @JavascriptInterface public void aiChat(String json){new Thread(()->requestAI(json),"xucheng-ai").start();}

        @JavascriptInterface public void startVoiceInput() { runOnUiThread(() -> startOnDeviceSpeech()); }
        @JavascriptInterface public void stopVoiceInput() { runOnUiThread(() -> stopVoiceInputInternal()); }

        @JavascriptInterface public void pickDocuments() { runOnUiThread(() -> beginPickDocuments()); }
        @JavascriptInterface public void openStoredDocument(String id, String mime) { runOnUiThread(() -> openStoredDocumentFile(id, mime)); }
        @JavascriptInterface public void deleteStoredDocument(String id) { deleteStoredDocumentFile(id); }
        @JavascriptInterface public void exportDocumentBundle(String manifest) { runOnUiThread(() -> beginExportDocumentBundle(manifest)); }
        @JavascriptInterface public void importDocumentBundle() { runOnUiThread(() -> beginImportDocumentBundle()); }
        @JavascriptInterface public void updateDocumentIndex(String json) { updateDocumentIndexFile(json); }
        @JavascriptInterface public void configureOriginalFilesBackup(boolean enabled) {
            prefs().edit().putBoolean("backup_original_files", enabled).apply();
            if (!enabled) new java.io.File(getFilesDir(), "xucheng-documents-index.json").delete();
        }
        @JavascriptInterface public void copySensitiveToClipboard(String value, int seconds) { runOnUiThread(() -> copySensitive(value, seconds)); }
        @JavascriptInterface public void setSystemBarsTheme(boolean dark) { runOnUiThread(() -> setBarsTheme(dark)); }

        @JavascriptInterface public void saveFile(String name, String base64, String mime) {
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                runOnUiThread(() -> beginSave(name, bytes, mime));
            } catch (Exception e) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "文件准备失败", Toast.LENGTH_LONG).show());
            }
        }
    }


    private android.content.SharedPreferences prefs(){return getSharedPreferences("xucheng_os_native",MODE_PRIVATE);}
    private static final String BIO="xucheng_biometric_master_v1";
    private androidx.biometric.BiometricPrompt bp;
    private boolean enablingBio;
    private String pendingPass="";
    private void js(String f,Object... args){
        if(webView==null)return;
        StringBuilder call=new StringBuilder("window.").append(f).append("(");
        for(int i=0;i<args.length;i++){if(i>0)call.append(",");Object a=args[i];call.append(a instanceof Boolean?a.toString():org.json.JSONObject.quote(a==null?"":String.valueOf(a)));}
        call.append(")");runOnUiThread(()->{if(webView!=null)webView.evaluateJavascript(call.toString(),null);});
    }
    private boolean bioAvailable(){return androidx.biometric.BiometricManager.from(this).canAuthenticate(androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_STRONG)==androidx.biometric.BiometricManager.BIOMETRIC_SUCCESS;}
    private void initBiometric(){
        bp=new androidx.biometric.BiometricPrompt(this,androidx.core.content.ContextCompat.getMainExecutor(this),new androidx.biometric.BiometricPrompt.AuthenticationCallback(){
            @Override public void onAuthenticationError(int code,CharSequence msg){bioFail(msg.toString());}
            @Override public void onAuthenticationSucceeded(androidx.biometric.BiometricPrompt.AuthenticationResult result){
                try{
                    javax.crypto.Cipher c=result.getCryptoObject().getCipher();
                    if(enablingBio){
                        byte[] enc=c.doFinal(pendingPass.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                        prefs().edit().putString("bio_cipher",Base64.encodeToString(enc,Base64.NO_WRAP)).putString("bio_iv",Base64.encodeToString(c.getIV(),Base64.NO_WRAP)).apply();
                        js("XuchengBiometricEnabled",true,"");
                    }else{
                        byte[] plain=c.doFinal(Base64.decode(prefs().getString("bio_cipher",""),Base64.NO_WRAP));
                        js("XuchengBiometricResult",new String(plain,java.nio.charset.StandardCharsets.UTF_8),"");java.util.Arrays.fill(plain,(byte)0);
                    }
                }catch(Exception e){bioFail("安全密钥不可用，请使用主密码");}
                finally{pendingPass="";}
            }
        });
    }
    private void bioFail(String msg){pendingPass="";if(enablingBio)js("XuchengBiometricEnabled",false,msg);else js("XuchengBiometricResult","",msg);}
    private void clearBio(){
        try{java.security.KeyStore k=java.security.KeyStore.getInstance("AndroidKeyStore");k.load(null);k.deleteEntry(BIO);}catch(Exception ignored){}
        prefs().edit().remove("bio_cipher").remove("bio_iv").apply();
    }
    private void bioAuth(boolean enable,String pass){
        enablingBio=enable;pendingPass=enable?pass:"";
        if(!bioAvailable()){bioFail("设备没有可用的强生物识别");return;}
        try{
            java.security.KeyStore ks=java.security.KeyStore.getInstance("AndroidKeyStore");ks.load(null);
            if(enable&&!ks.containsAlias(BIO)){
                javax.crypto.KeyGenerator kg=javax.crypto.KeyGenerator.getInstance("AES","AndroidKeyStore");
                kg.init(new android.security.keystore.KeyGenParameterSpec.Builder(BIO,android.security.keystore.KeyProperties.PURPOSE_ENCRYPT|android.security.keystore.KeyProperties.PURPOSE_DECRYPT).setBlockModes("GCM").setEncryptionPaddings("NoPadding").setUserAuthenticationRequired(true).setUserAuthenticationValidityDurationSeconds(-1).setInvalidatedByBiometricEnrollment(true).build());kg.generateKey();
            }
            javax.crypto.SecretKey key=(javax.crypto.SecretKey)ks.getKey(BIO,null);
            if(key==null)throw new IllegalStateException("缺少本机密钥");
            javax.crypto.Cipher c=javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
            if(enable)c.init(javax.crypto.Cipher.ENCRYPT_MODE,key);
            else c.init(javax.crypto.Cipher.DECRYPT_MODE,key,new javax.crypto.spec.GCMParameterSpec(128,Base64.decode(prefs().getString("bio_iv",""),Base64.NO_WRAP)));
            bp.authenticate(new androidx.biometric.BiometricPrompt.PromptInfo.Builder().setTitle("序程安全验证").setSubtitle(enable?"启用指纹快捷解锁":"解锁本地保险库").setAllowedAuthenticators(androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_STRONG).setNegativeButtonText("取消").build(),new androidx.biometric.BiometricPrompt.CryptoObject(c));
        }catch(Exception e){bioFail("生物识别密钥无效，请用主密码解锁并重新启用");}
    }
    private void snapshot(String envelope){
        try{
            org.json.JSONObject j=new org.json.JSONObject(envelope);
            if(!"XUCHENG-ENCRYPTED-BACKUP".equals(j.optString("format"))||j.optInt("formatVersion")!=2||j.optString("payload").isEmpty())throw new IllegalArgumentException("Invalid envelope");
            java.io.File dir=new java.io.File(getFilesDir(),"xucheng-backups");dir.mkdirs();
            android.util.AtomicFile af=new android.util.AtomicFile(new java.io.File(dir,"latest.enc"));java.io.FileOutputStream out=af.startWrite();
            try{out.write(envelope.getBytes(java.nio.charset.StandardCharsets.UTF_8));af.finishWrite(out);}catch(Exception ex){af.failWrite(out);throw ex;}
        }catch(Exception e){android.util.Log.w("XUCHENG","Encrypted snapshot unavailable");}
    }
    private void backupPolicy(boolean on,int days,int retention){
        days=Math.max(1,Math.min(30,days));retention=Math.max(3,Math.min(60,retention));
        boolean unchanged=prefs().getBoolean("backup_enabled",false)==on&&prefs().getInt("backup_days",0)==days;
        prefs().edit().putBoolean("backup_enabled",on).putInt("backup_days",days).putInt("backup_retention",retention).apply();
        androidx.work.WorkManager wm=androidx.work.WorkManager.getInstance(this);
        if(!on){wm.cancelUniqueWork("xucheng-auto-backup");return;}
        wm.enqueueUniquePeriodicWork("xucheng-auto-backup",unchanged?androidx.work.ExistingPeriodicWorkPolicy.KEEP:androidx.work.ExistingPeriodicWorkPolicy.UPDATE,new androidx.work.PeriodicWorkRequest.Builder(AutoBackupWorker.class,days,java.util.concurrent.TimeUnit.DAYS).build());
    }
    private void chooseBackupFolder(){Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);try{startActivityForResult(i,4104);}catch(Exception e){Toast.makeText(this,"无法选择备份目录",Toast.LENGTH_LONG).show();}}
    private void remind(String id,long at){
        if(id==null||id.length()>100||at<=System.currentTimeMillis())return;
        androidx.work.WorkManager wm=androidx.work.WorkManager.getInstance(this);
        String name="xucheng-reminder-"+id;
        long previous=prefs().getLong(name,0L);
        if(previous==at)return;
        prefs().edit().putLong(name,at).apply();
        wm.enqueueUniqueWork(name,androidx.work.ExistingWorkPolicy.REPLACE,new androidx.work.OneTimeWorkRequest.Builder(ReminderWorker.class).setInputData(new androidx.work.Data.Builder().putString("id",id).build()).setInitialDelay(Math.max(0,at-System.currentTimeMillis()),java.util.concurrent.TimeUnit.MILLISECONDS).build());
    }
    private void cancelRemind(String id){String name="xucheng-reminder-"+id;androidx.work.WorkManager.getInstance(this).cancelUniqueWork(name);prefs().edit().remove(name).apply();}
    private void reconcile(String ids){try{org.json.JSONArray a=new org.json.JSONArray(ids);java.util.HashSet<String> keep=new java.util.HashSet<>();for(int i=0;i<a.length();i++)keep.add("xucheng-reminder-"+a.getString(i));for(String key:prefs().getAll().keySet())if(key.startsWith("xucheng-reminder-")&&!keep.contains(key))cancelRemind(key.substring("xucheng-reminder-".length()));}catch(Exception ignored){}}
    private boolean privateLiteral(String host){
        if("localhost".equalsIgnoreCase(host)||"127.0.0.1".equals(host)||"[::1]".equals(host))return true;
        if(!host.matches("\\d{1,3}(\\.\\d{1,3}){3}"))return false;
        try{java.net.InetAddress a=java.net.InetAddress.getByName(host);return a.isLoopbackAddress()||a.isSiteLocalAddress();}catch(Exception e){return false;}
    }
    private void requestAI(String raw){
        String id="",mode="";java.net.HttpURLConnection conn=null;
        try{
            org.json.JSONObject q=new org.json.JSONObject(raw);id=q.getString("id");mode=q.getString("mode");if("device".equals(mode)){String result=localModel.generate(q);js("XuchengAIResult",id,result,"");return;}String base=q.getString("baseUrl").trim(),model=q.getString("model").trim(),key=q.optString("apiKey");
            java.net.URL u=new java.net.URL(base);boolean https="https".equals(u.getProtocol()),http="http".equals(u.getProtocol());
            if(u.getUserInfo()!=null||u.getQuery()!=null||u.getRef()!=null||model.isEmpty())throw new IllegalArgumentException("无效网关地址或模型");
            if("cloud".equals(mode)){if(!https||!q.optBoolean("allowCloud"))throw new IllegalArgumentException("云端需要 HTTPS 与明确授权");}
            else if("local".equals(mode)){if(!(https||(http&&privateLiteral(u.getHost()))))throw new IllegalArgumentException("本地 HTTP 仅允许回环/私有 IP");}
            else throw new IllegalArgumentException("AI 已关闭");
            String endpoint=base.replaceAll("/+$","");if(!endpoint.endsWith("/chat/completions"))endpoint+=endpoint.endsWith("/v1")?"/chat/completions":"/v1/chat/completions";
            org.json.JSONObject body=new org.json.JSONObject().put("model",model).put("messages",q.getJSONArray("messages")).put("temperature",0.1);
            byte[] data=body.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8);if(data.length>100000)throw new IllegalArgumentException("请求过大");
            conn=(java.net.HttpURLConnection)new java.net.URL(endpoint).openConnection();conn.setConnectTimeout(8000);conn.setReadTimeout(60000);conn.setInstanceFollowRedirects(false);conn.setRequestMethod("POST");conn.setDoOutput(true);conn.setRequestProperty("Content-Type","application/json; charset=utf-8");if(!key.isEmpty())conn.setRequestProperty("Authorization","Bearer "+key);conn.setFixedLengthStreamingMode(data.length);
            try(java.io.OutputStream out=conn.getOutputStream()){out.write(data);}
            int code=conn.getResponseCode();if(code<200||code>=300)throw new IllegalStateException("AI 服务返回 HTTP "+code);
            java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream();
            try(java.io.InputStream in=conn.getInputStream()){byte[] b=new byte[4096];int n;while((n=in.read(b))!=-1){if(out.size()+n>2097152)throw new IllegalStateException("响应过大");out.write(b,0,n);}}
            String answer=new org.json.JSONObject(out.toString("UTF-8")).getJSONArray("choices").getJSONObject(0).getJSONObject("message").getString("content");
            js("XuchengAIResult",id,answer,"");
        }catch(Exception e){String message="device".equals(mode)?(e.getMessage()==null?"本机推理失败，请检查模型和设备内存":e.getMessage()):(e instanceof IllegalArgumentException||e instanceof IllegalStateException?e.getMessage():"AI 连接失败，请检查服务地址、网络和密钥");js("XuchengAIResult",id,"",message);}
        finally{if(conn!=null)conn.disconnect();}
    }

    private void beginSave(String name, byte[] bytes, String mime) {
        pendingSave = bytes;
        pendingMime = (mime == null || mime.isEmpty()) ? "application/octet-stream" : mime;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(pendingMime);
        intent.putExtra(Intent.EXTRA_TITLE, name == null ? "xucheng-export.dat" : name.replaceAll("[/\\\\]", "_"));
        try { startActivityForResult(intent, REQUEST_SAVE); }
        catch (ActivityNotFoundException e) { pendingSave = null; Toast.makeText(this, "系统不支持选择保存位置", Toast.LENGTH_LONG).show(); }
    }


    private java.io.File documentsDir() {
        java.io.File dir = new java.io.File(getFilesDir(), "xucheng-documents");
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }
    private boolean safeDocumentId(String id) {
        return id != null && id.matches("[0-9a-fA-F-]{36}");
    }
    private boolean safeStorageKey(String key) {
        return key != null && key.matches("[0-9a-fA-F-]{36}(\\.[A-Za-z0-9]{1,10})?");
    }
    private java.io.File findStoredDocument(String id) {
        if (!safeDocumentId(id)) return null;
        java.io.File dir = documentsDir();
        java.io.File[] files = dir.listFiles((d, name) -> name.equals(id) || name.startsWith(id + "."));
        return files == null || files.length == 0 ? null : files[0];
    }
    private synchronized void updateDocumentIndexFile(String json) {
        if (json == null || json.length() > 5_000_000) return;
        java.io.File target = new java.io.File(getFilesDir(), "xucheng-documents-index.json");
        android.util.AtomicFile atomic = new android.util.AtomicFile(target);
        java.io.FileOutputStream out = null;
        try {
            out = atomic.startWrite();
            out.write(json.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            out.getFD().sync();
            atomic.finishWrite(out);
        } catch (Exception e) {
            if (out != null) atomic.failWrite(out);
            android.util.Log.w("XUCHENG", "Document index update failed", e);
        }
    }
    private void beginPickDocuments() {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try { startActivityForResult(intent, REQUEST_IMPORT_DOCUMENTS); }
        catch (ActivityNotFoundException e) { js("XuchengDocumentsImported", "[]", "没有可用的文件选择器"); }
    }
    private String queryDisplayName(Uri uri) {
        try (android.database.Cursor cursor = getContentResolver().query(uri, null, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int col = cursor.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME);
                if (col >= 0) return cursor.getString(col);
            }
        } catch (Exception ignored) {}
        String last = uri.getLastPathSegment();
        return last == null ? "document" : last;
    }
    private String safeFileName(String name) {
        String n = name == null ? "document" : name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        if (n.isEmpty() || ".".equals(n) || "..".equals(n)) n = "document";
        return n.length() > 180 ? n.substring(n.length() - 180) : n;
    }
    private String extensionOf(String name) {
        int i = name == null ? -1 : name.lastIndexOf('.');
        if (i < 0 || i == name.length() - 1) return "";
        String ext = name.substring(i + 1).toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
        return ext.length() > 10 ? ext.substring(0, 10) : ext;
    }
    private String sha256(java.io.File file) throws Exception {
        java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
        try (java.io.InputStream in = new java.io.FileInputStream(file)) {
            byte[] buf = new byte[65536]; int n;
            while ((n = in.read(buf)) != -1) md.update(buf, 0, n);
        }
        StringBuilder out = new StringBuilder();
        for (byte b : md.digest()) out.append(String.format(Locale.ROOT, "%02x", b & 0xff));
        return out.toString();
    }
    private org.json.JSONObject importOneDocument(Uri uri) throws Exception {
        String name = safeFileName(queryDisplayName(uri));
        String mimeType = getContentResolver().getType(uri);
        if (mimeType == null || mimeType.isEmpty()) mimeType = android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(extensionOf(name));
        if (mimeType == null || mimeType.isEmpty()) mimeType = "application/octet-stream";
        String id = java.util.UUID.randomUUID().toString();
        String ext = extensionOf(name);
        String storageKey = id + (ext.isEmpty() ? "" : "." + ext);
        java.io.File target = new java.io.File(documentsDir(), storageKey);
        java.io.File temp = new java.io.File(documentsDir(), storageKey + ".importing");
        long total = 0;
        try (java.io.InputStream in = getContentResolver().openInputStream(uri);
             java.io.FileOutputStream out = new java.io.FileOutputStream(temp)) {
            if (in == null) throw new IllegalStateException("无法读取所选文件");
            byte[] buf = new byte[65536]; int n;
            while ((n = in.read(buf)) != -1) {
                total += n;
                if (total > 268435456L) throw new IllegalStateException("单个文件超过 256 MB 限制");
                out.write(buf, 0, n);
            }
            out.getFD().sync();
        } catch (Exception e) { temp.delete(); throw e; }
        if (!temp.renameTo(target)) { temp.delete(); throw new IllegalStateException("无法保存到应用私有目录"); }
        return new org.json.JSONObject()
            .put("id", id).put("name", name).put("mime", mimeType)
            .put("size", target.length()).put("sha256", sha256(target))
            .put("storageKey", storageKey).put("createdAt", java.time.Instant.now().toString());
    }
    private void importDocumentUris(java.util.ArrayList<Uri> uris) {
        org.json.JSONArray result = new org.json.JSONArray();
        StringBuilder errors = new StringBuilder();
        for (Uri uri : uris) {
            try { result.put(importOneDocument(uri)); }
            catch (Exception e) {
                if (errors.length() > 0) errors.append("；");
                errors.append(e.getMessage() == null ? "某个文件导入失败" : e.getMessage());
            }
        }
        js("XuchengDocumentsImported", result.toString(), errors.toString());
    }
    private void openStoredDocumentFile(String id, String mimeType) {
        try {
            java.io.File file = findStoredDocument(id);
            if (file == null || !file.isFile()) { Toast.makeText(this, "文件本体不存在，请恢复原始文件包", Toast.LENGTH_LONG).show(); return; }
            Uri uri = androidx.core.content.FileProvider.getUriForFile(this, getPackageName() + ".files", file);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, mimeType == null || mimeType.isEmpty() ? mime(file.getName()) : mimeType);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(Intent.createChooser(intent, "打开文件"));
        } catch (Exception e) { Toast.makeText(this, "没有可打开此文件的应用，或文件授权失败", Toast.LENGTH_LONG).show(); }
    }
    private void deleteStoredDocumentFile(String id) {
        java.io.File file = findStoredDocument(id);
        if (file != null && file.isFile()) file.delete();
    }
    private void beginExportDocumentBundle(String manifest) {
        pendingDocumentManifest = manifest == null ? "[]" : manifest;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/zip");
        intent.putExtra(Intent.EXTRA_TITLE, "XUCHENG-original-files-" + java.time.LocalDate.now() + ".zip");
        try { startActivityForResult(intent, REQUEST_EXPORT_DOCUMENT_BUNDLE); }
        catch (ActivityNotFoundException e) { js("XuchengDocumentBundleImported", "[]", "系统不支持创建 ZIP 文件"); }
    }
    private void writeDocumentBundle(Uri targetUri, String rawManifest) {
        try {
            org.json.JSONArray docs = new org.json.JSONArray(rawManifest);
            org.json.JSONObject manifest = new org.json.JSONObject()
                .put("format", "XUCHENG-ORIGINAL-DOCUMENT-BUNDLE")
                .put("version", 1).put("createdAt", java.time.Instant.now().toString())
                .put("documents", docs);
            try (OutputStream raw = getContentResolver().openOutputStream(targetUri);
                 java.util.zip.ZipOutputStream zip = new java.util.zip.ZipOutputStream(raw)) {
                if (raw == null) throw new IllegalStateException("无法创建目标文件");
                zip.putNextEntry(new java.util.zip.ZipEntry("manifest.json"));
                zip.write(manifest.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
                zip.closeEntry();
                byte[] buf = new byte[65536];
                for (int i = 0; i < docs.length(); i++) {
                    org.json.JSONObject d = docs.getJSONObject(i);
                    String key = d.optString("storageKey", "");
                    if (!safeStorageKey(key)) continue;
                    java.io.File file = new java.io.File(documentsDir(), key);
                    if (!file.isFile()) continue;
                    zip.putNextEntry(new java.util.zip.ZipEntry("files/" + key));
                    try (java.io.InputStream in = new java.io.FileInputStream(file)) {
                        int n; while ((n = in.read(buf)) != -1) zip.write(buf, 0, n);
                    }
                    zip.closeEntry();
                }
                zip.finish();
            }
            runOnUiThread(() -> Toast.makeText(this, "原始文件包已导出（未加密）", Toast.LENGTH_LONG).show());
        } catch (Exception e) {
            runOnUiThread(() -> Toast.makeText(this, "文件包导出失败：" + e.getMessage(), Toast.LENGTH_LONG).show());
        }
    }
    private void beginImportDocumentBundle() {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/zip");
        try { startActivityForResult(intent, REQUEST_IMPORT_DOCUMENT_BUNDLE); }
        catch (ActivityNotFoundException e) { js("XuchengDocumentBundleImported", "[]", "系统没有可用的文件选择器"); }
    }
    private void restoreDocumentBundle(Uri sourceUri) {
        java.io.File tempDir = new java.io.File(documentsDir(), ".restore-" + java.util.UUID.randomUUID());
        tempDir.mkdirs();
        try {
            String manifestText = null;
            long total = 0; int count = 0;
            try (java.util.zip.ZipInputStream zip = new java.util.zip.ZipInputStream(getContentResolver().openInputStream(sourceUri))) {
                java.util.zip.ZipEntry entry;
                byte[] buf = new byte[65536];
                while ((entry = zip.getNextEntry()) != null) {
                    String name = entry.getName();
                    if (entry.isDirectory()) { zip.closeEntry(); continue; }
                    if ("manifest.json".equals(name)) {
                        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
                        int n; while ((n = zip.read(buf)) != -1) { if (out.size() + n > 2097152) throw new IllegalStateException("文件清单过大"); out.write(buf, 0, n); }
                        manifestText = out.toString("UTF-8");
                    } else if (name.startsWith("files/") && safeStorageKey(name.substring(6))) {
                        if (++count > 1000) throw new IllegalStateException("文件数量超过限制");
                        java.io.File outFile = new java.io.File(tempDir, name.substring(6));
                        try (java.io.FileOutputStream out = new java.io.FileOutputStream(outFile)) {
                            int n; while ((n = zip.read(buf)) != -1) {
                                total += n; if (total > 1073741824L) throw new IllegalStateException("文件包超过 1 GB 限制");
                                out.write(buf, 0, n);
                            }
                        }
                    }
                    zip.closeEntry();
                }
            }
            if (manifestText == null) throw new IllegalStateException("缺少 manifest.json");
            org.json.JSONObject manifest = new org.json.JSONObject(manifestText);
            if (!"XUCHENG-ORIGINAL-DOCUMENT-BUNDLE".equals(manifest.optString("format")) || manifest.optInt("version") != 1) throw new IllegalStateException("不支持的原始文件包格式");
            org.json.JSONArray docs = manifest.getJSONArray("documents");
            org.json.JSONArray restored = new org.json.JSONArray();
            for (int i = 0; i < docs.length(); i++) {
                org.json.JSONObject d = docs.getJSONObject(i);
                String key = d.optString("storageKey", "");
                if (!safeStorageKey(key)) throw new IllegalStateException("文件清单包含无效路径");
                java.io.File staged = new java.io.File(tempDir, key);
                if (!staged.isFile()) throw new IllegalStateException("文件包缺少：" + d.optString("name", key));
                String actualHash = sha256(staged);
                String expectedHash = d.optString("sha256", "");
                if (!expectedHash.isEmpty() && !expectedHash.equalsIgnoreCase(actualHash)) throw new IllegalStateException("文件完整性校验失败：" + d.optString("name", key));
                java.io.File dest = new java.io.File(documentsDir(), key);
                if (dest.exists()) dest.delete();
                if (!staged.renameTo(dest)) throw new IllegalStateException("无法恢复文件：" + key);
                d.put("sha256", actualHash).put("size", dest.length());
                restored.put(d);
            }
            js("XuchengDocumentBundleImported", restored.toString(), "");
            runOnUiThread(() -> Toast.makeText(this, "原始文件包恢复并校验完成", Toast.LENGTH_LONG).show());
        } catch (Exception e) {
            js("XuchengDocumentBundleImported", "[]", e.getMessage() == null ? "原始文件包恢复失败" : e.getMessage());
        } finally { deleteRecursive(tempDir); }
    }
    private void deleteRecursive(java.io.File file) {
        if (file == null || !file.exists()) return;
        java.io.File[] children = file.listFiles();
        if (children != null) for (java.io.File child : children) deleteRecursive(child);
        file.delete();
    }
    private void copySensitive(String value, int seconds) {
        android.content.ClipboardManager cm = (android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE);
        if (cm == null) return;
        cm.setPrimaryClip(android.content.ClipData.newPlainText("XUCHENG sensitive value", value == null ? "" : value));
        int delay = Math.max(10, Math.min(120, seconds));
        new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
            try {
                if (cm.hasPrimaryClip() && cm.getPrimaryClip() != null) {
                    CharSequence current = cm.getPrimaryClip().getItemAt(0).coerceToText(this);
                    if (value != null && value.contentEquals(current)) {
                        if (android.os.Build.VERSION.SDK_INT >= 28) cm.clearPrimaryClip();
                        else cm.setPrimaryClip(android.content.ClipData.newPlainText("", ""));
                    }
                }
            } catch (Exception ignored) {}
        }, delay * 1000L);
    }
    private void setBarsTheme(boolean dark) {
        getWindow().setStatusBarColor(dark ? 0xFF101A16 : 0xFF183F34);
        getWindow().setNavigationBarColor(dark ? 0xFF0B120F : 0xFF102B22);
        if (android.os.Build.VERSION.SDK_INT >= 26) {
            int flags = dark ? 0 : android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            getWindow().getDecorView().setSystemUiVisibility(flags);
        }
    }
    private void startOnDeviceSpeech() {
        if (voiceActive) { stopVoiceInputInternal(); return; }
        if (androidx.core.content.ContextCompat.checkSelfPermission(this, android.Manifest.permission.RECORD_AUDIO) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO}, REQUEST_ON_DEVICE_AUDIO_PERMISSION);
            return;
        }
        voiceActive = true;
        js("XuchengVoiceState", "loading", "");
        voiceThread = new Thread(this::runSherpaRecognition, "xucheng-offline-speech");
        voiceThread.start();
    }

    private synchronized void ensureSherpaRecognizer() {
        if (sherpaRecognizer != null) return;
        String modelDir = "sherpa-zh";
        com.k2fsa.sherpa.onnx.OnlineTransducerModelConfig transducer = new com.k2fsa.sherpa.onnx.OnlineTransducerModelConfig();
        transducer.setEncoder(modelDir + "/encoder.onnx");
        transducer.setDecoder(modelDir + "/decoder.onnx");
        transducer.setJoiner(modelDir + "/joiner.onnx");
        com.k2fsa.sherpa.onnx.OnlineModelConfig model = new com.k2fsa.sherpa.onnx.OnlineModelConfig();
        model.setTransducer(transducer);
        model.setTokens(modelDir + "/tokens.txt");
        model.setModelType("zipformer");
        model.setDebug(false);
        com.k2fsa.sherpa.onnx.OnlineRecognizerConfig config = new com.k2fsa.sherpa.onnx.OnlineRecognizerConfig();
        config.setModelConfig(model);
        sherpaRecognizer = new com.k2fsa.sherpa.onnx.OnlineRecognizer(getAssets(), config);
    }

    private void runSherpaRecognition() {
        com.k2fsa.sherpa.onnx.OnlineStream stream = null;
        String finalText = "";
        String error = "";
        try {
            ensureSherpaRecognizer();
            int sampleRate = 16000;
            int minBuffer = android.media.AudioRecord.getMinBufferSize(sampleRate, android.media.AudioFormat.CHANNEL_IN_MONO, android.media.AudioFormat.ENCODING_PCM_16BIT);
            if (minBuffer <= 0) throw new IllegalStateException("设备不支持 16 kHz 单声道录音");
            int bufferBytes = Math.max(minBuffer * 2, sampleRate / 5 * 2);
            voiceAudioRecord = new android.media.AudioRecord(
                android.media.MediaRecorder.AudioSource.MIC, sampleRate,
                android.media.AudioFormat.CHANNEL_IN_MONO,
                android.media.AudioFormat.ENCODING_PCM_16BIT, bufferBytes
            );
            if (voiceAudioRecord.getState() != android.media.AudioRecord.STATE_INITIALIZED) throw new IllegalStateException("无法初始化麦克风");
            voiceAudioRecord.startRecording();
            stream = sherpaRecognizer.createStream("");
            js("XuchengVoiceState", "listening", "");
            short[] pcm = new short[1600];
            StringBuilder result = new StringBuilder();
            long startedAt = System.currentTimeMillis(), lastLoudAt = 0;
            boolean heardSpeech = false;
            while (voiceActive && System.currentTimeMillis() - startedAt < 20000) {
                int count = voiceAudioRecord.read(pcm, 0, pcm.length);
                if (count <= 0) {
                    if (!voiceActive) break;
                    continue;
                }
                double energy = 0;
                for (int i = 0; i < count; i++) { double v = pcm[i] / 32768.0; energy += v * v; }
                double rms = Math.sqrt(energy / Math.max(1, count));
                long now = System.currentTimeMillis();
                if (rms > 0.012) { heardSpeech = true; lastLoudAt = now; }
                float[] samples = new float[count];
                for (int i = 0; i < count; i++) samples[i] = pcm[i] / 32768.0f;
                stream.acceptWaveform(samples, sampleRate);
                while (sherpaRecognizer.isReady(stream)) sherpaRecognizer.decode(stream);
                boolean endpoint = sherpaRecognizer.isEndpoint(stream);
                String partial = sherpaRecognizer.getResult(stream).getText();
                if (endpoint) {
                    if (partial != null && !partial.trim().isEmpty()) { result.append(partial.trim()); break; }
                    sherpaRecognizer.reset(stream);
                }
                if (heardSpeech && lastLoudAt > 0 && now - lastLoudAt > 3500) {
                    if (partial != null && !partial.trim().isEmpty()) result.append(partial.trim());
                    break;
                }
            }
            if (result.length() == 0 && stream != null) {
                stream.inputFinished();
                while (sherpaRecognizer.isReady(stream)) sherpaRecognizer.decode(stream);
                String tail = sherpaRecognizer.getResult(stream).getText();
                if (tail != null && !tail.trim().isEmpty()) result.append(tail.trim());
            }
            finalText = result.toString().trim();
            if (finalText.isEmpty() && voiceActive) error = "没有识别到清晰语音，请靠近麦克风后重试";
            else if (!heardSpeech && voiceActive) error = "没有检测到语音输入";
        } catch (Exception e) {
            if (voiceActive) error = "本地中文语音引擎启动或识别失败：" + (e.getMessage() == null ? "请重试" : e.getMessage());
        } finally {
            if (stream != null) { try { stream.release(); } catch (Exception ignored) {} }
            stopAudioRecorder();
            voiceActive = false;
            js("XuchengVoiceResult", finalText, error);
        }
    }

    private void stopVoiceInputInternal() {
        voiceActive = false;
        try { if (voiceAudioRecord != null && voiceAudioRecord.getRecordingState() == android.media.AudioRecord.RECORDSTATE_RECORDING) voiceAudioRecord.stop(); } catch (Exception ignored) {}
    }

    private void stopAudioRecorder() {
        try {
            if (voiceAudioRecord != null) {
                if (voiceAudioRecord.getRecordingState() == android.media.AudioRecord.RECORDSTATE_RECORDING) voiceAudioRecord.stop();
                voiceAudioRecord.release();
            }
        } catch (Exception ignored) {}
        voiceAudioRecord = null;
    }

    private synchronized void releaseSherpaRecognizer() {
        if (sherpaRecognizer != null) { try { sherpaRecognizer.release(); } catch (Exception ignored) {} sherpaRecognizer = null; }
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if(requestCode==REQUEST_LOCAL_MODEL){if(resultCode==RESULT_OK&&data!=null&&data.getData()!=null)localModel.importUri(data.getData(),(m,e)->js("XuchengLocalModelStatus",m,e));return;}
        if (requestCode == REQUEST_IMPORT_DOCUMENTS) {
            if (resultCode == RESULT_OK && data != null) {
                java.util.ArrayList<Uri> uris = new java.util.ArrayList<>();
                if (data.getClipData() != null) {
                    for (int i = 0; i < data.getClipData().getItemCount(); i++) {
                        Uri u = data.getClipData().getItemAt(i).getUri(); if (u != null) uris.add(u);
                    }
                } else if (data.getData() != null) uris.add(data.getData());
                new Thread(() -> importDocumentUris(uris), "xucheng-document-import").start();
            } else { js("XuchengDocumentsImported","[]",""); }
        } else if (requestCode == REQUEST_EXPORT_DOCUMENT_BUNDLE) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                Uri target = data.getData(); String manifest = pendingDocumentManifest;
                new Thread(() -> writeDocumentBundle(target, manifest), "xucheng-document-export").start();
            }
            pendingDocumentManifest = "[]";
        } else if (requestCode == REQUEST_IMPORT_DOCUMENT_BUNDLE) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                Uri source = data.getData();
                new Thread(() -> restoreDocumentBundle(source), "xucheng-document-restore").start();
            }
        } else if (requestCode == REQUEST_ON_DEVICE_AUDIO_PERMISSION) {
            if (resultCode == RESULT_OK) { /* handled below by permission result callback */ }
        } else if(requestCode==4104){
            if(resultCode==RESULT_OK&&data!=null&&data.getData()!=null){
                try{
                    android.net.Uri uri=data.getData();
                    getContentResolver().takePersistableUriPermission(uri,data.getFlags()&(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION));
                    androidx.documentfile.provider.DocumentFile folder=androidx.documentfile.provider.DocumentFile.fromTreeUri(this,uri);
                    if(folder==null||!folder.canWrite())throw new IllegalStateException("目录不可写");
                    prefs().edit().putString("backup_folder_uri",uri.toString()).apply();
                    js("XuchengBackupFolderResult",uri.toString(),folder.getName());
                }catch(Exception e){Toast.makeText(this,"备份目录授权失败",Toast.LENGTH_LONG).show();}
            }
        } else if (requestCode == REQUEST_VOICE) {
            String transcript = "";
            if (resultCode == RESULT_OK && data != null) {
                java.util.ArrayList<String> results = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
                if (results != null && !results.isEmpty()) transcript = results.get(0);
            }
            final String result = transcript;
            String js = "window.XuchengVoiceResult(" + org.json.JSONObject.quote(result) + ", " +
                org.json.JSONObject.quote(result.isEmpty() ? "没有识别到语音，请重试" : "") + ")";
            if (webView != null) webView.evaluateJavascript(js, null);
        } else if (requestCode == REQUEST_OPEN) {
            if (fileCallback != null) {
                Uri[] result = resultCode == RESULT_OK && data != null && data.getData() != null ? new Uri[]{data.getData()} : null;
                fileCallback.onReceiveValue(result);
                fileCallback = null;
            }
        } else if (requestCode == REQUEST_SAVE) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null && pendingSave != null) {
                try (OutputStream out = getContentResolver().openOutputStream(data.getData())) {
                    if (out == null) throw new IllegalStateException("无法打开目标文件");
                    out.write(pendingSave);
                    out.flush();
                    Toast.makeText(this, "文件已保存", Toast.LENGTH_LONG).show();
                } catch (Exception e) { Toast.makeText(this, "保存失败：" + e.getMessage(), Toast.LENGTH_LONG).show(); }
            }
            pendingSave = null;
        }
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_ON_DEVICE_AUDIO_PERMISSION) {
            if (grantResults.length > 0 && grantResults[0] == android.content.pm.PackageManager.PERMISSION_GRANTED) startOnDeviceSpeech();
            else js("XuchengVoiceResult", "", "未授予录音权限，无法开始离线语音输入");
        }
    }

    @Override public void onBackPressed() {
        if (webView == null) { super.onBackPressed(); return; }
        webView.evaluateJavascript("Boolean(window.XuchengHandleBack && window.XuchengHandleBack())", handled -> {
            if ("true".equals(handled)) return;
            if (webView != null && webView.canGoBack()) webView.goBack();
            else MainActivity.super.onBackPressed();
        });
    }
    @Override protected void onDestroy() {
        if(localModel!=null)localModel.cancel();
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        stopVoiceInputInternal();
        stopAudioRecorder();
        releaseSherpaRecognizer();
        if (webView != null) { webView.removeJavascriptInterface("AndroidBridge"); webView.destroy(); }
        super.onDestroy();
    }
}
