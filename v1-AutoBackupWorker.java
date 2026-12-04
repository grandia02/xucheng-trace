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
public class AutoBackupWorker extends Worker {
 public AutoBackupWorker(@NonNull Context c,@NonNull WorkerParameters p){super(c,p);}
 @NonNull @Override public Result doWork(){
  Context c=getApplicationContext();SharedPreferences p=c.getSharedPreferences("xucheng_os_native",Context.MODE_PRIVATE);
  if(!p.getBoolean("backup_enabled",false)&&!getInputData().getBoolean("manual",false))return Result.success();
  File dir=new File(c.getFilesDir(),"xucheng-backups"),latest=new File(dir,"latest.enc");
  if(!latest.isFile()||latest.length()==0)return Result.retry();
  String name="XUCHENG-auto-"+new SimpleDateFormat("yyyyMMdd-HHmmss-SSS",Locale.ROOT).format(new Date())+".xuc";
  File temp=new File(dir,name+".tmp"),target=new File(dir,name);
  try{
   try(InputStream in=new android.util.AtomicFile(latest).openRead();FileOutputStream out=new FileOutputStream(temp)){copy(in,out);out.getFD().sync();}
   if(!temp.renameTo(target))throw new IOException("Unable to persist encrypted snapshot");
   String uri=p.getString("backup_folder_uri","");int keep=Math.max(3,Math.min(60,p.getInt("backup_retention",14)));
   if(!uri.isEmpty()){
    DocumentFile folder=DocumentFile.fromTreeUri(c,Uri.parse(uri));if(folder==null||!folder.canWrite())throw new IOException("Backup directory unavailable");
    DocumentFile dest=folder.createFile("application/octet-stream",name);if(dest==null)throw new IOException("Cannot create backup file");
    try(InputStream in=new FileInputStream(target);OutputStream out=c.getContentResolver().openOutputStream(dest.getUri(),"w")){if(out==null)throw new IOException("Backup output unavailable");copy(in,out);}
    catch(Exception e){dest.delete();throw e;}
    DocumentFile[] all=folder.listFiles();Arrays.sort(all,(a,b)->Long.compare(b.lastModified(),a.lastModified()));int k=0;
    for(DocumentFile f:all){String n=f.getName();if(n!=null&&n.matches("XUCHENG-auto-\\d{8}-\\d{6}-\\d{3}\\.xuc")&&++k>keep)f.delete();}
   }
   File[] all=dir.listFiles((d,n)->n.matches("XUCHENG-auto-\\d{8}-\\d{6}-\\d{3}\\.xuc"));
   if(all!=null){Arrays.sort(all,Comparator.comparingLong(File::lastModified).reversed());for(int i=keep;i<all.length;i++)all[i].delete();}
   p.edit().putLong("backup_last_success",System.currentTimeMillis()).apply();return Result.success();
  }catch(Exception e){temp.delete();android.util.Log.w("XUCHENG","Backup destination unavailable");return Result.retry();}
 }
 private static void copy(InputStream in,OutputStream out)throws IOException{byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1)out.write(b,0,n);out.flush();}
}
