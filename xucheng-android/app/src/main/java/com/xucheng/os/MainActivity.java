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
    private static final String APP_HOST = "appassets.androidplatform.net";
    private WebView webView;
    private ValueCallback<Uri[]> fileCallback;
    private byte[] pendingSave;
    private String pendingMime = "application/octet-stream";

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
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
                input.setSingleLine(true);
                input.setText(defaultValue == null ? "" : defaultValue);
                input.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
                new AlertDialog.Builder(MainActivity.this).setMessage(message).setView(input)
                    .setPositiveButton("确定", (d, w) -> result.confirm(input.getText().toString()))
                    .setNegativeButton("取消", (d, w) -> result.cancel())
                    .setOnCancelListener(d -> result.cancel()).show();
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
        return "application/octet-stream";
    }

    private class AndroidBridge {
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

        @JavascriptInterface public void startVoiceInput() {
            runOnUiThread(() -> {
                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "zh-CN");
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "zh-CN");
                intent.putExtra(RecognizerIntent.EXTRA_ONLY_RETURN_LANGUAGE_PREFERENCE, false);
                intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
                intent.putExtra(RecognizerIntent.EXTRA_PROMPT, "请说出要记录的内容");
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                try { startActivityForResult(intent, REQUEST_VOICE); }
                catch (ActivityNotFoundException e) {
                    webView.evaluateJavascript("window.XuchengVoiceResult('', '本机没有可用的语音识别服务，请使用键盘语音输入')", null);
                }
            });
        }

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
        String id="";java.net.HttpURLConnection conn=null;
        try{
            org.json.JSONObject q=new org.json.JSONObject(raw);id=q.getString("id");String mode=q.getString("mode"),base=q.getString("baseUrl").trim(),model=q.getString("model").trim(),key=q.optString("apiKey");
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
        }catch(Exception e){js("XuchengAIResult",id,"",e instanceof IllegalArgumentException||e instanceof IllegalStateException?e.getMessage():"AI 连接失败，请检查服务地址、网络和密钥");}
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

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if(requestCode==4104){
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

    @Override public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }
    @Override protected void onDestroy() {
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        if (webView != null) { webView.removeJavascriptInterface("AndroidBridge"); webView.destroy(); }
        super.onDestroy();
    }
}
