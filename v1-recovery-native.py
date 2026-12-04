from pathlib import Path
root=Path("xucheng-android")
pkg=root/"app/src/main/java/com/xucheng/os"
p=pkg/"MainActivity.java";s=p.read_text()
s=s.replace("extends Activity","extends androidx.fragment.app.FragmentActivity")
s=s.replace("super.onCreate(state);","super.onCreate(state);\n        getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);\n        initBiometric();",1)
s=s.replace("private class AndroidBridge {", """private class AndroidBridge {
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
""")
# Native backup folder selection, only persist grants actually obtained.
s=s.replace("if (requestCode == REQUEST_VOICE) {", """if(requestCode==4104){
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
        } else if (requestCode == REQUEST_VOICE) {""")
s=s.replace("    private void beginSave(",Path("v1-recovery-native-services.java.txt").read_text()+"\n    private void beginSave(")
p.write_text(s)
# The earlier patch already updates the manifest; explicitly enforce required declarations.
p=root/"app/src/main/AndroidManifest.xml";s=p.read_text()
for perm in ["INTERNET","USE_BIOMETRIC","USE_FINGERPRINT","POST_NOTIFICATIONS"]:
    if "android.permission."+perm not in s:s=s.replace("<application",'<uses-permission android:name="android.permission.'+perm+'"/>\n    <application',1)
s=s.replace('android:usesCleartextTraffic="false"','android:usesCleartextTraffic="true"')
p.write_text(s)
p=root/"app/src/main/res/values/styles.xml";p.write_text(p.read_text().replace("android:style/Theme.Material.Light.NoActionBar","Theme.AppCompat.Light.NoActionBar"))
p=root/"app/build.gradle";s=p.read_text()
assert "versionName '1.0.0'" in s and "versionCode 100000" in s
assert "androidx.biometric" in s and "androidx.work" in s
p.write_text(s)
for name in ["AutoBackupWorker.java","ReminderWorker.java"]:
    (pkg/name).write_text(Path("v1-"+name).read_text())
p=root/"app/src/main/res/drawable/ic_notification.xml"
p.write_text('<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24"><path android:fillColor="#FFFFFFFF" android:pathData="M12,2C8,2 5,6 5,10L5,16L3,18L3,19L21,19L21,18L19,16L19,10C19,6 16,2 12,2M9,20C9,23 15,23 15,20Z"/></vector>')
# Add UI policy controls that were not present in the interrupted chunk.
p=root/"app/src/main/assets/app.js";s=p.read_text()
s=s.replace('<button class="secondary" data-action="lock-now">立即锁定</button>', '<button class="secondary" data-action="lock-now">立即锁定</button><button class="secondary" data-action="save-security">保存安全设置</button>')
s=s.replace('<div class="security-status"><span class="status-dot', '<label>后台自动锁定<select id="autoLockMinutes">'+''.join('<option value="'+str(n)+'" '+chr(36)+"{Number(p.security?.autoLockMinutes)==="+str(n)+"?'selected':''}"+'>'+('关闭' if not n else str(n)+' 分钟')+'</option>' for n in [0,1,5,15])+'</select></label><div class="security-status"><span class="status-dot',1)
s=s.replace('<div class="setting-buttons"><button class="primary" data-action="save-reminders">','<div class="setting-form-grid"><label>免打扰开始<input type="time" id="quietStart" value="'+chr(36)+"{rm.quietStart||'22:00'}"+'"></label><label>免打扰结束<input type="time" id="quietEnd" value="'+chr(36)+"{rm.quietEnd||'07:00'}"+'"></label></div><div class="setting-buttons"><button class="secondary" data-action="request-notifications">授权系统通知</button><button class="primary" data-action="save-reminders">')
s=s.replace('<div class="backup-destination">','<div class="backup-destination">最近成功备份：'+chr(36)+"{window.AndroidBridge?.getLastBackupAt?.()?new Date(window.AndroidBridge.getLastBackupAt()).toLocaleString('zh-CN'):'尚未执行'}"+'<br>')
# After restoring a backup, keep logical space selection valid and cancel stale work.
s=s.replace("vault=data;await persist();","vault=data;activeSpaceId=vault.preferences.activeSpaceId||'personal';window.AndroidBridge?.configureAutoBackup?.(vault.preferences.backup.enabled,vault.preferences.backup.intervalDays,vault.preferences.backup.retention);await persist();")
# Avoid duplicate unlocks and data leakage from active modal on lock.
s=s.replace("function lock(){vault=null;", "function lock(){for(const d of document.querySelectorAll('dialog[open]'))d.close();vault=null;")
s=s.replace("function lock(){for(const d of document.querySelectorAll('dialog[open]'))d.close();vault=null;","function lock(){for(const d of document.querySelectorAll('dialog[open]'))d.close();$('#content').innerHTML='';vault=null;")
s=s.replace("if(raw){vault=await decryptVault(JSON.parse(raw),pass)}else","if(raw){vault=await decryptVault(JSON.parse(raw),pass);await persist()}else")
# Completion history must survive reopening.
s=s.replace("it.completionReply=String(reply||'').trim();","it.completionReply=String(reply||'已完成').trim()||'已完成';it.completionHistory=Array.isArray(it.completionHistory)?it.completionHistory:[];it.completionHistory.push({doneAt:it.doneAt,reply:it.completionReply});")
p.write_text(s)
