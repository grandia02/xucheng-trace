package com.xucheng.anmian
import android.Manifest
import android.app.*
import android.content.*
import android.content.pm.PackageManager
import android.media.*
import android.os.*
import android.view.Gravity
import android.widget.*
import java.io.*
import kotlin.math.sqrt

class MainActivity:Activity(){
 private lateinit var info:TextView
 override fun onCreate(savedInstanceState:Bundle?){
  super.onCreate(savedInstanceState)
  val p=LinearLayout(this).apply{orientation=1;setPadding(28,40,28,24);setBackgroundColor(0xff102923.toInt())}
  p.addView(TextView(this).apply{text="序程 · 安眠";textSize=28f;setTextColor(0xffe7f1eb.toInt())})
  p.addView(TextView(this).apply{text="本地睡眠声学监测  ·  V1.0.0";textSize=14f;setTextColor(0xffa9c9bb.toInt())})
  info=TextView(this).apply{text="尚未开始监测";textSize=18f;setTextColor(-1);setPadding(0,40,0,40)}
  p.addView(info)
  fun b(s:String,fn:()->Unit){p.addView(Button(this).apply{text=s;setOnClickListener{fn()}})}
  b("开始整夜监测"){start()}
  b("停止监测"){startService(Intent(this,MonitorService::class.java).setAction("STOP"));info.text="已发送停止指令"}
  b("打开本地数据目录说明"){info.text="录音保存在应用私有目录 Anmian/。正常状态每30秒保存1秒、8kHz参考音频；疑似声学异常保存前后各2分钟16kHz音频。"}
  p.addView(TextView(this).apply{text="必须保持前台通知。疑似声学事件不是呼吸暂停诊断，手机麦克风不能测量气流或血氧。";setTextColor(0xffb7cfc4.toInt());textSize=12f})
  setContentView(ScrollView(this).apply{addView(p)})
 }
 private fun start(){
  val perms= mutableListOf(Manifest.permission.RECORD_AUDIO)
  if(Build.VERSION.SDK_INT>=33)perms.add(Manifest.permission.POST_NOTIFICATIONS)
  if(perms.any{checkSelfPermission(it)!=PackageManager.PERMISSION_GRANTED}){requestPermissions(perms.toTypedArray(),7);return}
  startForegroundService(Intent(this,MonitorService::class.java));info.text="监测已启动，请确认常驻通知"
 }
 override fun onRequestPermissionsResult(r:Int,p:Array<out String>,g:IntArray){super.onRequestPermissionsResult(r,p,g);if(r==7&&g.isNotEmpty()&&g[0]==0)start()}
}

class MonitorService:Service(){
 @Volatile private var running=false
 private var recorder:AudioRecord?=null
 private var worker:Thread?=null
 private var lock:PowerManager.WakeLock?=null
 private val rate=16000
 private val ring=ShortArray(rate*120)
 private var wp=0
 private var count=0
 private var lastSound=0L
 private var lastNormal=0L
 private var eventAt=0L
 private var eventPostUntil=0L
 private var pre:ShortArray?=null
 private var csv:BufferedWriter?=null
 private lateinit var dir:File
 override fun onBind(i:Intent?):IBinder?=null
 override fun onStartCommand(i:Intent?,f:Int,id:Int):Int{
  if(i?.action=="STOP"){stopSelf();return START_NOT_STICKY}
  if(!running)startMonitor()
  return START_STICKY
 }
 private fun startMonitor(){
  dir=File(filesDir,"Anmian").apply{mkdirs()}
  File(dir,"normal").mkdirs();File(dir,"events").mkdirs()
  val nm=getSystemService(NOTIFICATION_SERVICE) as NotificationManager
  if(Build.VERSION.SDK_INT>=26)nm.createNotificationChannel(NotificationChannel("sleep","睡眠监测",NotificationManager.IMPORTANCE_LOW))
  val n=Notification.Builder(this,"sleep").setContentTitle("序程·安眠正在监测").setContentText("麦克风持续采集；点击应用停止").setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setOngoing(true).build()
  startForeground(31,n)
  lock=(getSystemService(POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"Anmian:Monitor").also{it.acquire()}
  val min=AudioRecord.getMinBufferSize(rate,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT)
  recorder=AudioRecord(MediaRecorder.AudioSource.MIC,rate,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,maxOf(min,rate))
  if(recorder?.state!=AudioRecord.STATE_INITIALIZED){stopSelf();return}
  csv=File(dir,"metrics.csv").bufferedWriter(Charsets.UTF_8).apply{append("timestamp,rms,marker\n")}
  running=true;recorder!!.startRecording()
  worker=Thread{
   val buf=ShortArray(1600)
   while(running){
    val nread=recorder?.read(buf,0,buf.size)?:-1
    if(nread<=0)continue
    var sum=0.0
    synchronized(ring){for(k in 0 until nread){ring[wp]=buf[k];wp=(wp+1)%ring.size;if(count<ring.size)count++};for(k in 0 until nread){val v=buf[k].toDouble();sum+=v*v}}
    val rms=sqrt(sum/nread).toInt();val now=System.currentTimeMillis()
    if(rms>550)lastSound=now
    var mark=""
    if(eventAt==0L&&lastSound>0&&now-lastSound>10000){pre=snapshot();eventAt=now;eventPostUntil=now+120000;mark="SUSPECT_SOUND_GAP"}
    if(eventAt>0&&lastSound>eventAt)eventPostUntil=maxOf(eventPostUntil,lastSound+120000)
    if(eventAt>0&&now>=eventPostUntil){
     pre?.let{writeWav(File(dir,"events/pre_$eventAt.wav"),it,rate)}
     writeWav(File(dir,"events/post_$eventAt.wav"),snapshot(),rate)
     pre=null;eventAt=0L;lastSound=0L
    }
    if(now-lastNormal>=30000&&eventAt==0L){writeWav(File(dir,"normal/n_$now.wav"),snapshot().takeLast(rate).filterIndexed{idx,_->idx%2==0}.toShortArray(),8000);lastNormal=now}
    synchronized(this){csv?.append("$now,$rms,$mark\n");if(now%10000<1000)csv?.flush()}
   }
  }.apply{name="AnmianAudio";start()}
 }
 private fun snapshot():ShortArray=synchronized(ring){val n=count;ShortArray(n){i->ring[(wp-n+i+ring.size)%ring.size]}}
 private fun writeWav(f:File,d:ShortArray,sr:Int){try{DataOutputStream(BufferedOutputStream(FileOutputStream(f))).use{o->val bytes=d.size*2;o.writeBytes("RIFF");o.writeInt(Integer.reverseBytes(36+bytes));o.writeBytes("WAVEfmt ");o.writeInt(Integer.reverseBytes(16));o.writeShort(java.lang.Short.reverseBytes(1).toInt());o.writeShort(java.lang.Short.reverseBytes(1).toInt());o.writeInt(Integer.reverseBytes(sr));o.writeInt(Integer.reverseBytes(sr*2));o.writeShort(java.lang.Short.reverseBytes(2).toInt());o.writeShort(java.lang.Short.reverseBytes(16).toInt());o.writeBytes("data");o.writeInt(Integer.reverseBytes(bytes));d.forEach{o.writeShort(java.lang.Short.reverseBytes(it).toInt())}}}catch(_:Exception){}}
 override fun onDestroy(){running=false;try{recorder?.stop()}catch(_:Exception){};worker?.join(1500);recorder?.release();recorder=null;csv?.close();csv=null;lock?.let{if(it.isHeld)it.release()};stopForeground(STOP_FOREGROUND_REMOVE);super.onDestroy()}
}
