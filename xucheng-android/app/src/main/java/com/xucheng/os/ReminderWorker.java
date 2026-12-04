package com.xucheng.os;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
public class ReminderWorker extends Worker {
 public ReminderWorker(@NonNull Context c,@NonNull WorkerParameters p){super(c,p);}
 @NonNull @Override public Result doWork(){
  Context c=getApplicationContext();
  if(Build.VERSION.SDK_INT>=33&&c.checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=PackageManager.PERMISSION_GRANTED)return Result.success();
  if(!NotificationManagerCompat.from(c).areNotificationsEnabled())return Result.success();
  String id=getInputData().getString("id");if(id==null)return Result.success();
  NotificationManager nm=c.getSystemService(NotificationManager.class);
  if(Build.VERSION.SDK_INT>=26)nm.createNotificationChannel(new NotificationChannel("xucheng_reminders","序程重要提醒",NotificationManager.IMPORTANCE_DEFAULT));
  PendingIntent pi=PendingIntent.getActivity(c,id.hashCode(),new Intent(c,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  NotificationCompat.Builder b=new NotificationCompat.Builder(c,"xucheng_reminders").setSmallIcon(R.drawable.ic_notification).setContentTitle("序程提醒").setContentText("有一项事务待处理，解锁后查看详情。").setContentIntent(pi).setAutoCancel(true).setVisibility(NotificationCompat.VISIBILITY_PRIVATE);
  NotificationManagerCompat.from(c).notify(id.hashCode(),b.build());return Result.success();
 }
}
