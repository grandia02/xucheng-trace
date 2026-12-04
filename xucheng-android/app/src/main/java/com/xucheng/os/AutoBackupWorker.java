package com.xucheng.os;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import androidx.annotation.NonNull;
import androidx.documentfile.provider.DocumentFile;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.*;
import java.util.*;
import java.text.SimpleDateFormat;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.json.JSONArray;
import org.json.JSONObject;

public class AutoBackupWorker extends Worker {
 public AutoBackupWorker(@NonNull Context c,@NonNull WorkerParameters p){super(c,p);}
 @NonNull @Override public Result doWork(){
  Context c=getApplicationContext();
  SharedPreferences p=c.getSharedPreferences("xucheng_os_native",Context.MODE_PRIVATE);
  boolean manual=getInputData().getBoolean("manual",false);
  if(!p.getBoolean("backup_enabled",false)&&!manual)return Result.success();
  File dir=new File(c.getFilesDir(),"xucheng-backups");
  if(!dir.exists())dir.mkdirs();
  File latest=new File(dir,"latest.enc");
  if(!latest.isFile()||latest.length()==0)return Result.retry();
  String stamp=new SimpleDateFormat("yyyyMMdd-HHmmss-SSS",Locale.ROOT).format(new Date());
  String name="XUCHENG-auto-"+stamp+".xuc";
  File temp=new File(dir,name+".tmp"),target=new File(dir,name);
  int keep=Math.max(3,Math.min(60,p.getInt("backup_retention",14)));
  String uri=p.getString("backup_folder_uri","");
  try{
   try(InputStream in=new android.util.AtomicFile(latest).openRead();FileOutputStream out=new FileOutputStream(temp)){copy(in,out);out.getFD().sync();}
   if(!temp.renameTo(target))throw new IOException("Unable to persist encrypted snapshot");
   if(!uri.isEmpty()){
    DocumentFile folder=DocumentFile.fromTreeUri(c,Uri.parse(uri));
    if(folder==null||!folder.canWrite())throw new IOException("Backup directory unavailable");
    copyToFolder(c,folder,target,name,"application/octet-stream");
   }

   // Original documents are deliberately NOT encrypted and never enter the .xuc payload.
   // They are written as a separate, clearly named plain ZIP only after explicit opt-in.
   if(p.getBoolean("backup_original_files",false)){
    File rawZip=createOriginalFilesBundle(c,dir,stamp);
    if(rawZip!=null&&!uri.isEmpty()){
     DocumentFile folder=DocumentFile.fromTreeUri(c,Uri.parse(uri));
     if(folder==null||!folder.canWrite())throw new IOException("Backup directory unavailable");
     copyToFolder(c,folder,rawZip,rawZip.getName(),"application/zip");
    }
   }

   if(!uri.isEmpty()){
    DocumentFile folder=DocumentFile.fromTreeUri(c,Uri.parse(uri));
    DocumentFile[] all=folder.listFiles();
    Arrays.sort(all,(a,b)->Long.compare(b.lastModified(),a.lastModified()));
    int encryptedCount=0,rawCount=0;
    for(DocumentFile f:all){
     String n=f.getName();if(n==null)continue;
     if(n.matches("XUCHENG-auto-\\d{8}-\\d{6}-\\d{3}\\.xuc")&&++encryptedCount>keep)f.delete();
     if(n.matches("XUCHENG-files-auto-\\d{8}-\\d{6}-\\d{3}\\.zip")&&++rawCount>keep)f.delete();
    }
   }
   retainLocal(dir,keep,"XUCHENG-auto-.*\\.xuc");
   retainLocal(dir,keep,"XUCHENG-files-auto-.*\\.zip");
   p.edit().putLong("backup_last_success",System.currentTimeMillis()).apply();
   return Result.success();
  }catch(Exception e){
   temp.delete();
   android.util.Log.w("XUCHENG","Backup destination unavailable",e);
   return Result.retry();
  }
 }
 private static void copyToFolder(Context c,DocumentFile folder,File source,String name,String mime)throws Exception{
  DocumentFile dest=folder.createFile(mime,name);
  if(dest==null)throw new IOException("Cannot create backup file: "+name);
  try(InputStream in=new FileInputStream(source);OutputStream out=c.getContentResolver().openOutputStream(dest.getUri(),"w")){
   if(out==null)throw new IOException("Backup output unavailable");
   copy(in,out);
  }catch(Exception e){dest.delete();throw e;}
 }
 private static File createOriginalFilesBundle(Context c,File backupDir,String stamp)throws Exception{
  File index=new File(c.getFilesDir(),"xucheng-documents-index.json");
  if(!index.isFile()||index.length()==0)return null;
  String raw=new String(java.nio.file.Files.readAllBytes(index.toPath()),java.nio.charset.StandardCharsets.UTF_8);
  JSONArray source=new JSONArray(raw),available=new JSONArray();
  File docsDir=new File(c.getFilesDir(),"xucheng-documents");
  for(int i=0;i<source.length();i++){
   JSONObject d=source.optJSONObject(i);if(d==null)continue;
   String key=d.optString("storageKey","");
   if(!safeStorageKey(key))continue;
   File file=new File(docsDir,key);
   if(file.isFile()&&file.getCanonicalFile().getParentFile().equals(docsDir.getCanonicalFile()))available.put(d);
  }
  if(available.length()==0)return null;
  JSONObject manifest=new JSONObject()
    .put("format","XUCHENG-ORIGINAL-DOCUMENT-BUNDLE")
    .put("version",1)
    .put("createdAt",java.time.Instant.now().toString())
    .put("documents",available);
  File zipFile=new File(backupDir,"XUCHENG-files-auto-"+stamp+".zip");
  try(ZipOutputStream zip=new ZipOutputStream(new BufferedOutputStream(new FileOutputStream(zipFile)))){
   zip.putNextEntry(new ZipEntry("manifest.json"));
   zip.write(manifest.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
   zip.closeEntry();
   byte[] buf=new byte[65536];
   for(int i=0;i<available.length();i++){
    JSONObject d=available.getJSONObject(i);
    String key=d.getString("storageKey");
    File file=new File(docsDir,key);
    zip.putNextEntry(new ZipEntry("files/"+key));
    try(InputStream in=new FileInputStream(file)){int n;while((n=in.read(buf))!=-1)zip.write(buf,0,n);}
    zip.closeEntry();
   }
   zip.finish();
  }
  return zipFile;
 }
 private static boolean safeStorageKey(String key){
  return key!=null&&key.matches("[0-9a-fA-F-]{36}(\\.[A-Za-z0-9]{1,10})?");
 }
 private static void retainLocal(File dir,int keep,String regex){
  File[] all=dir.listFiles((d,n)->n.matches(regex));
  if(all==null)return;
  Arrays.sort(all,Comparator.comparingLong(File::lastModified).reversed());
  for(int i=keep;i<all.length;i++)all[i].delete();
 }
 private static void copy(InputStream in,OutputStream out)throws IOException{
  byte[] b=new byte[65536];int n;while((n=in.read(b))!=-1)out.write(b,0,n);out.flush();
 }
}
