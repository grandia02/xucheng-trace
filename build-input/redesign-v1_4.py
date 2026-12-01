from pathlib import Path
import shutil, re

ROOT=Path(".")
SRC=ROOT/"build-input/v1_4_src"
APP=ROOT/"app"

def copy_tree(source,target):
    if not source.exists(): raise SystemExit(f"missing V1.4 source: {source}")
    target.mkdir(parents=True,exist_ok=True)
    for item in source.rglob("*"):
        rel=item.relative_to(source);dest=target/rel
        if item.is_dir(): dest.mkdir(parents=True,exist_ok=True)
        else:
            dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(item,dest)

copy_tree(SRC/"app/src/main/java",APP/"src/main/java")
copy_tree(SRC/"app/src/main/cpp",APP/"src/main/cpp")
copy_tree(SRC/"tests",ROOT/"tests")

def replace_method(source,signature,next_signature,replacement):
    start=source.index(signature);end=source.index(next_signature,start)
    return source[:start]+replacement.rstrip()+"\n\n"+source[end:]

# Native encoder: pin NDK/CMake and build the LGPL LAME shared library.
gradle=APP/"build.gradle.kts"
g=gradle.read_text(encoding="utf-8")
g=g.replace('applicationId = "com.xucheng.anmian.v13"','applicationId = "com.xucheng.anmian.v14"')
g=g.replace('versionCode = 131','versionCode = 140').replace('versionName = "1.3.1"','versionName = "1.4.0"')
if 'ndkVersion = "27.0.12077973"' not in g:
    g=g.replace('    compileSdk = 35\n','    compileSdk = 35\n    ndkVersion = "27.0.12077973"\n',1)
if 'ndk { abiFilters' not in g:
    g=g.replace('versionName = "1.4.0"','versionName = "1.4.0"\n        ndk { abiFilters += listOf("arm64-v8a", "x86_64") }',1)
if 'externalNativeBuild' not in g:
    g=g.replace('''    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
''','''    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    externalNativeBuild {
        cmake {
            path = file("src/main/cpp/CMakeLists.txt")
            version = "3.22.1"
        }
    }
''',1)
gradle.write_text(g,encoding="utf-8")

manifest=APP/"src/main/AndroidManifest.xml"
m=manifest.read_text(encoding="utf-8")
if 'android:name=".NightMonitorActivity"' not in m:
    m=m.replace('''        <service
            android:name=".MonitorService"''','''        <activity
            android:name=".NightMonitorActivity"
            android:exported="false"
            android:label="@string/app_name" />
        <service
            android:name=".MonitorService"''',1)
m=m.replace('android:exported="true">','android:exported="true" android:windowSoftInputMode="adjustResize">',1)
manifest.write_text(m,encoding="utf-8")
strings=APP/"src/main/res/values/strings.xml"
ss=strings.read_text(encoding="utf-8")
ss=re.sub(r'(<string name="app_name">).*?(</string>)',r'\1序程·安眠 1.4\2',ss,count=1)
strings.write_text(ss,encoding="utf-8")

# MainActivity imports and state.
main=APP/"src/main/java/com/xucheng/anmian/MainActivity.java"
s=main.read_text(encoding="utf-8")
if 'import android.provider.DocumentsContract;' not in s:
    s=s.replace('import android.net.Uri;', 'import android.net.Uri;\nimport android.provider.DocumentsContract;',1)
s=s.replace('import android.widget.TextView;\n','import android.widget.TextView;\nimport android.widget.ProgressBar;\n',1)
s=s.replace('import java.util.Locale;\n','import java.util.Locale;\nimport java.util.concurrent.ExecutorService;\nimport java.util.concurrent.Executors;\nimport java.util.concurrent.atomic.AtomicBoolean;\nimport java.util.Calendar;\nimport java.util.TimeZone;\n',1)
s=s.replace('private static final int REQUEST_EXPORT = 120;','private static final int REQUEST_EXPORT = 120;\n    private static final int REQUEST_EXPORT_MP3 = 121;',1)
s=s.replace('''    private long lastHistoryRefresh;

    private final Runnable refreshLive''','''    private long lastHistoryRefresh;
    private NightPulseView livePulse;
    private Button startMonitorButton, stopMonitorButton, nightViewButton;
    private File pendingMp3Source;
    private final ExecutorService exportExecutor = Executors.newSingleThreadExecutor();
    private AtomicBoolean exportCancelled;
    private AlertDialog exportDialog;
    private TextView exportProgressText;
    private ProgressBar exportProgressBar;

    private final Runnable refreshLive''',1)

s=replace_method(s,'    private void buildTrendsPage() {','    private void buildSettingsPage() {', '''    private void buildTrendsPage() {
        root.addView(text("整夜报告",25,TEXT,true));
        root.addView(text("以同一条时间轴呈现声音变化、候选事件与采集缺口。",12,MUTED,false));
        addGap(12);
        File latest=latestSession();
        if(latest==null){
            LinearLayout empty=card(SURFACE,18);
            empty.addView(text("还没有夜间记录",18,TEXT,true));
            empty.addView(text("完成一次监测后，这里会出现整夜时间轴、声级曲线和可试听的声音片段。",12,MUTED,false));
            root.addView(empty);return;
        }
        final SessionData data;
        try{data=SessionData.load(latest);}
        catch(Exception e){
            LinearLayout error=card(SURFACE,18);
            error.addView(text("报告暂时无法读取",17,TEXT,true));
            error.addView(text(e.getMessage()==null?"记录文件可能不完整":e.getMessage(),12,GOLD,false));
            root.addView(error);return;
        }
        LinearLayout summary=card(SURFACE,18);
        summary.addView(text("本次监测",14,MUTED,true));
        summary.addView(text(data.startLabel()+" — "+data.endLabel(),22,TEXT,true));
        summary.addView(text(data.durationLabel()+" · "+data.validSeconds+" 秒有效采集",12,MUTED,false));
        LinearLayout stats=horizontal();stats.setPadding(0,dp(12),0,dp(4));
        stats.addView(reportStat("鼾声样候选",String.valueOf(data.snoreLikeCount())),new LinearLayout.LayoutParams(0,-2,1));
        stats.addView(reportStat("声音下降候选",String.valueOf(data.quietCandidateCount())),new LinearLayout.LayoutParams(0,-2,1));
        stats.addView(reportStat("采集缺口",String.valueOf(data.gaps.size())),new LinearLayout.LayoutParams(0,-2,1));
        summary.addView(stats);
        summary.addView(text("状态："+data.state+(data.timestampAnomaly?" · 检测到旧记录时间戳异常，曲线已跳过非递增数据":""),10,data.timestampAnomaly?GOLD:MUTED,false));
        root.addView(summary);addGap(12);

        LinearLayout overview=card(SURFACE,18);
        overview.addView(text("整夜总览",17,TEXT,true));
        overview.addView(text("事件位置与声音强度共用一条真实时间轴；红色区段表示采集缺口。",11,MUTED,false));
        overview.addView(new NightOverviewView(this,data),new LinearLayout.LayoutParams(-1,dp(310)));
        overview.addView(text("声级单位为 dBFS，仅代表手机麦克风收到的声音强度，不代表呼吸气流、血氧或睡眠深度。",10,MUTED,false));
        root.addView(overview);addGap(12);

        LinearLayout hourly=card(SURFACE,18);
        hourly.addView(text("每小时候选事件",17,TEXT,true));
        hourly.addView(text("按真实监测小时分桶；没有候选的小时也保留为零。",11,MUTED,false));
        Series hourSeries=loadHourlySeries(data);
        hourly.addView(new ChartView(this,hourSeries.values,hourSeries.labels,true,0,-1),new LinearLayout.LayoutParams(-1,dp(190)));
        root.addView(hourly);addGap(12);

        LinearLayout clips=card(SURFACE,18);
        clips.addView(text("声音片段",17,TEXT,true));
        clips.addView(text("试听直接读取本机无损 WAV；导出时才压缩为 MP3。",11,MUTED,false));
        if(data.events.isEmpty())clips.addView(text("本次没有形成声学候选片段。没有候选不代表排除睡眠呼吸暂停。",12,MUTED,false));
        for(SessionData.Event event:data.events){
            File clip=new File(event.clipPath);LinearLayout row=horizontal();
            LinearLayout detail=new LinearLayout(this);detail.setOrientation(LinearLayout.VERTICAL);
            detail.addView(text(event.type,12,TEXT,true));
            SimpleDateFormat eventFmt=new SimpleDateFormat("HH:mm:ss",Locale.getDefault());
            eventFmt.setTimeZone(TimeZone.getTimeZone(data.timeZoneId));
            String when=eventFmt.format(new Date(event.startMs));
            long seconds=Math.max(0,(event.endMs-event.startMs)/1000L);
            detail.addView(text(when+" · "+seconds+" 秒"+(event.complete?"":" · 片段不完整"),10,MUTED,false));
            row.addView(detail,new LinearLayout.LayoutParams(0,-2,1));
            Button listen=button("试听",false);listen.setEnabled(clip.isFile());
            listen.setOnClickListener(v->playClip(clip));row.addView(listen,new LinearLayout.LayoutParams(dp(82),dp(42)));
            LinearLayout.LayoutParams rp=new LinearLayout.LayoutParams(-1,-2);rp.topMargin=dp(7);clips.addView(row,rp);
        }
        root.addView(clips);addGap(12);
        LinearLayout note=card(SURFACE_ALT,16);
        note.addView(text("结果边界",15,TEXT,true));
        note.addView(text("本报告是手机麦克风的声学观察记录，不是医疗检测报告。鼾声样声响和声音活动下降均为未经临床验证的候选标记；本应用不测量气流、胸腹运动或血氧，不计算 AHI，也不能诊断或排除睡眠呼吸暂停。",11,MUTED,false));
        root.addView(note);
    }

    private View reportStat(String label,String value){
        LinearLayout box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);
        box.addView(text(value,19,TEXT,true));box.addView(text(label,10,MUTED,false));return box;
    }

    private Series loadHourlySeries(SessionData data){
        List<Float> values=new ArrayList<>();List<String> labels=new ArrayList<>();
        Calendar hourStart=Calendar.getInstance(TimeZone.getTimeZone(data.timeZoneId),Locale.getDefault());
        hourStart.setTimeInMillis(data.startMs);
        hourStart.set(Calendar.MINUTE,0);hourStart.set(Calendar.SECOND,0);hourStart.set(Calendar.MILLISECOND,0);
        long firstHour=hourStart.getTimeInMillis();
        int hours=Math.max(1,Math.min(16,(int)Math.ceil((data.endMs-firstHour)/3600000.0)));
        long[] counts=new long[hours];
        for(SessionData.Event e:data.events){int index=(int)((e.startMs-firstHour)/3600000L);if(index>=0&&index<hours)counts[index]++;}
        SimpleDateFormat fmt=new SimpleDateFormat("HH",Locale.getDefault());fmt.setTimeZone(TimeZone.getTimeZone(data.timeZoneId));
        for(int i=0;i<hours;i++){labels.add(fmt.format(new Date(firstHour+i*3600000L)));values.add((float)counts[i]);}
        return new Series(values,labels);
    }''')

s=replace_method(s,'    private void buildMonitorCard() {','    private View statCell(', '''    private void buildMonitorCard() {
        LinearLayout c=card(SURFACE,20);
        LinearLayout top=horizontal();
        top.addView(text("今晚的监测",16,TEXT,true),new LinearLayout.LayoutParams(0,-2,1));
        top.addView(pill(MonitorService.running?"正在监测":"尚未开始",MonitorService.running?GREEN:GOLD));
        c.addView(top);
        LinearLayout stateRow=horizontal();stateRow.setPadding(0,dp(12),0,dp(4));
        livePulse=new NightPulseView(this);
        livePulse.setActive(MonitorService.running);
        stateRow.addView(livePulse,new LinearLayout.LayoutParams(dp(68),dp(68)));
        LinearLayout copy=new LinearLayout(this);copy.setOrientation(LinearLayout.VERTICAL);
        liveStatus=text(MonitorService.running?"正在安静监测":"准备开始今晚的记录",20,TEXT,true);
        liveHint=text("主动开始后，锁屏期间也会继续采集；系统通知提供返回和结束操作。",11,MUTED,false);
        copy.addView(liveStatus);copy.addView(liveHint);
        LinearLayout.LayoutParams cp=new LinearLayout.LayoutParams(0,-2,1);cp.leftMargin=dp(12);stateRow.addView(copy,cp);
        c.addView(stateRow);
        LinearLayout stats=horizontal();stats.setPadding(0,dp(14),0,dp(12));
        stats.addView(statCell("监测时长","0 分钟","liveDuration"),new LinearLayout.LayoutParams(0,-2,1));
        stats.addView(statCell("声学候选","0","liveEvents"),new LinearLayout.LayoutParams(0,-2,1));
        stats.addView(statCell("当前声级","--","liveLevel"),new LinearLayout.LayoutParams(0,-2,1));
        c.addView(stats);
        liveDuration=findStatValue(stats,0);liveEvents=findStatValue(stats,1);liveLevel=findStatValue(stats,2);
        startMonitorButton=button("开始整夜监测",true);
        startMonitorButton.setOnClickListener(v->requestAndStart());c.addView(startMonitorButton);
        nightViewButton=button("打开夜间监测界面",false);
        nightViewButton.setOnClickListener(v->startActivity(new Intent(this,NightMonitorActivity.class)));c.addView(nightViewButton);
        stopMonitorButton=button("结束监测并保存",false);
        stopMonitorButton.setOnClickListener(v->{
            if(MonitorService.running){startService(new Intent(this,MonitorService.class).setAction(MonitorService.ACTION_STOP));Toast.makeText(this,"正在安全结束并保存数据",Toast.LENGTH_SHORT).show();}
            else Toast.makeText(this,"当前没有正在运行的监测任务",Toast.LENGTH_SHORT).show();
        });c.addView(stopMonitorButton);
        liveQuality=text("监测服务状态：等待启动",10,MUTED,false);liveQuality.setPadding(0,dp(7),0,0);c.addView(liveQuality);
        root.addView(c);updateLiveStatus();
    }''')

s=s.replace('序程 · 安眠  V1.3.1  ·  本地优先  ·  离线运行','序程 · 安眠  V1.4.0  ·  本地优先  ·  离线运行')
s=s.replace('序程 · 安眠  V1.3.0  ·  本地优先  ·  离线运行','序程 · 安眠  V1.4.0  ·  本地优先  ·  离线运行')
s=s.replace('版本 1.3.1\\n本地优先','版本 1.4.0\\n本地优先')
s=s.replace('版本 1.3.0\\n本地优先','版本 1.4.0\\n本地优先')

s=replace_method(s,'    private void addSessionCard(File dir) {','    private void editDiary(File dir) {', '''    private void addSessionCard(File dir) {
        LinearLayout c=card(SURFACE,16);SessionData data=null;
        try{data=SessionData.load(dir);}catch(Exception ignored){}
        long timestamp;
        try{timestamp=Long.parseLong(dir.getName().substring("night-".length()));}catch(Exception e){timestamp=dir.lastModified();}
        c.addView(text(new SimpleDateFormat("yyyy年MM月dd日  HH:mm",Locale.CHINA).format(new Date(timestamp)),15,TEXT,true));
        if(data!=null)c.addView(text(data.durationLabel()+" · "+data.events.size()+" 个声学候选 · "+data.gaps.size()+" 个采集缺口",11,MUTED,false));
        File summary=new File(dir,"summary.txt");
        if(summary.exists()){try{c.addView(text(extractSummaryLines(readText(summary)),11,MUTED,false));}catch(Exception e){c.addView(text("报告读取失败："+e.getMessage(),11,GOLD,false));}}
        else c.addView(text("本次记录尚未结束，或报告尚未生成。",11,MUTED,false));
        File diary=new File(dir,"diary.txt");
        Button diaryButton=button(diary.exists()?"编辑睡眠日记":"添加睡眠日记",false);
        diaryButton.setOnClickListener(v->editDiary(dir));c.addView(diaryButton);
        File eventDir=new File(dir,"events");
        File[] clips=eventDir.listFiles(f->f.isFile()&&f.getName().toLowerCase(Locale.ROOT).endsWith(".wav"));
        if(clips!=null&&clips.length>0){
            c.addView(text("原始声音片段 · "+clips.length+" 段",12,GREEN,true));
            Arrays.sort(clips,Comparator.comparing(File::getName));
            for(File clip:clips){Button play=button("试听波形 · "+clip.getName(),false);play.setOnClickListener(v->playClip(clip));c.addView(play);}
        }
        addExportButton(c,dir,"导出逐秒声学统计 CSV","metrics.csv","text/csv");
        addExportButton(c,dir,"导出事件索引 CSV","events.csv","text/csv");
        addExportButton(c,dir,"导出采集缺口 CSV","gaps.csv","text/csv");
        addExportButton(c,dir,"导出逐小时候选统计 CSV","hourly-summary.csv","text/csv");
        addExportButton(c,dir,"导出监测摘要","summary.txt","text/plain");
        Button delete=button("删除本次记录",false);delete.setTextColor(Color.rgb(230,158,145));
        delete.setOnClickListener(v->new AlertDialog.Builder(this).setMessage("永久删除本次监测的统计、参考音频、睡眠日记及原始片段？")
            .setNegativeButton("取消",null).setPositiveButton("删除",(d,w)->{deleteRecursive(dir);refreshHistory();}).show());
        c.addView(delete);
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.bottomMargin=dp(12);history.addView(c,lp);
    }''')

mp3_methods='''    private void requestMp3Export(File source){
        if(source==null||!source.isFile()){Toast.makeText(this,"原始音频不存在",Toast.LENGTH_SHORT).show();return;}
        pendingMp3Source=source;
        Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("audio/mpeg");
        String name=source.getName().replaceFirst("(?i)\\\\\\\\.wav$","")+".mp3";
        i.putExtra(Intent.EXTRA_TITLE,name);
        startActivityForResult(i,REQUEST_EXPORT_MP3);
    }

    private void startMp3Export(File source,Uri destination){
        if(source==null||destination==null)return;
        exportCancelled=new AtomicBoolean(false);
        LinearLayout panel=new LinearLayout(this);panel.setOrientation(LinearLayout.VERTICAL);panel.setPadding(dp(20),dp(14),dp(20),dp(8));
        exportProgressText=text("正在压缩为 MP3…",13,TEXT,false);
        exportProgressBar=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
        exportProgressBar.setMax(100);exportProgressBar.setProgress(0);
        panel.addView(exportProgressText);LinearLayout.LayoutParams bp=new LinearLayout.LayoutParams(-1,dp(8));bp.topMargin=dp(12);panel.addView(exportProgressBar,bp);
        exportDialog=new AlertDialog.Builder(this).setTitle("导出音频").setView(panel)
            .setNegativeButton("取消",(d,w)->{if(exportCancelled!=null)exportCancelled.set(true);}).create();
        exportDialog.setCancelable(false);exportDialog.show();
        File temp=new File(getCacheDir(),"anmian-mp3-"+System.currentTimeMillis()+".mp3");
        AtomicBoolean cancel=exportCancelled;
        exportExecutor.execute(()->{
            try{
                Mp3Exporter.exportWav(source,temp,percent->runOnUiThread(()->{
                    if(exportProgressBar!=null)exportProgressBar.setProgress(percent);
                    if(exportProgressText!=null)exportProgressText.setText("MP3 压缩中 · "+percent+"%");
                }),cancel);
                if(cancel.get())throw new java.io.IOException("EXPORT_CANCELLED");
                try(InputStream in=new FileInputStream(temp);OutputStream out=getContentResolver().openOutputStream(destination,"w")){
                    if(out==null)throw new java.io.IOException("无法打开目标文件");
                    byte[] buffer=new byte[16384];int n;
                    while((n=in.read(buffer))!=-1){if(cancel.get())throw new java.io.IOException("EXPORT_CANCELLED");out.write(buffer,0,n);}
                    out.flush();
                }
                runOnUiThread(()->{if(exportDialog!=null&&exportDialog.isShowing())exportDialog.dismiss();Toast.makeText(this,"MP3 已导出（64 kbps 单声道）",Toast.LENGTH_LONG).show();});
            }catch(Exception e){
                boolean cancelled=cancel.get()||"EXPORT_CANCELLED".equals(e.getMessage());
                if(cancelled){try{DocumentsContract.deleteDocument(getContentResolver(),destination);}catch(Exception ignored){}}
                runOnUiThread(()->{if(exportDialog!=null&&exportDialog.isShowing())exportDialog.dismiss();Toast.makeText(this,cancelled?"已取消导出":"MP3 导出失败："+e.getMessage(),Toast.LENGTH_LONG).show();});
            }finally{if(temp.exists())temp.delete();}
        });
    }

'''
s=s.replace('    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {',mp3_methods+'    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {',1)
s=s.replace('''        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_EXPORT''','''        super.onActivityResult(requestCode, resultCode, data);
        if(requestCode==REQUEST_EXPORT_MP3){
            if(resultCode==RESULT_OK&&data!=null&&pendingMp3Source!=null)startMp3Export(pendingMp3Source,data.getData());
            pendingMp3Source=null;return;
        }
        if (requestCode == REQUEST_EXPORT''',1)
s=replace_method(s,'    private void playClip(File f) {','    private void releasePlayer() {','''    private void playClip(File f) {
        ClipPlayerDialog.show(this,f,this::requestMp3Export);
    }''')

s=replace_method(s,'    private void updateLiveStatus() {','    private void requestAndStart() {','''    private void updateLiveStatus() {
        if(liveStatus==null)return;
        boolean active=MonitorService.running;
        liveStatus.setText(active?"正在安静监测":"准备开始今晚的记录");
        liveDuration.setText(formatDuration(MonitorService.elapsedSeconds));
        liveEvents.setText(String.valueOf(MonitorService.eventCount));
        liveLevel.setText(MonitorService.lastDbfs>-119?String.format(Locale.US,"%.1f",MonitorService.lastDbfs):"--");
        liveQuality.setText(active?"前台服务运行中 · 麦克风持续采集":"当前未采集 · 需要你主动开始");
        liveQuality.setTextColor(active?GREEN:MUTED);
        liveHint.setText(active?"屏幕关闭后监测仍会继续；锁屏通知可继续查看或一键结束。":"将手机放在床边稳定位置，确认电量和存储空间后开始。");
        if(livePulse!=null){livePulse.setVisibility(active?View.VISIBLE:View.INVISIBLE);livePulse.setActive(active);}
        if(startMonitorButton!=null)startMonitorButton.setVisibility(active?View.GONE:View.VISIBLE);
        if(nightViewButton!=null)nightViewButton.setVisibility(active?View.VISIBLE:View.GONE);
        if(stopMonitorButton!=null)stopMonitorButton.setVisibility(active?View.VISIBLE:View.GONE);
    }''')

s=s.replace('''    @Override protected void onDestroy() { handler.removeCallbacks(refreshLive); releasePlayer(); super.onDestroy(); }
''','''    @Override protected void onDestroy() {
        handler.removeCallbacks(refreshLive);
        if(exportCancelled!=null)exportCancelled.set(true);
        exportExecutor.shutdownNow();
        releasePlayer();
        super.onDestroy();
    }
''',1)
s=s.replace('''    @Override protected void onResume() { super.onResume(); if (currentPage == 2) refreshHistory(); if (currentPage == 0) updateLiveStatus(); }''','''    @Override protected void onResume() { super.onResume(); if (currentPage == 2) refreshHistory(); if (currentPage == 0) updateLiveStatus(); handler.removeCallbacks(refreshLive); handler.post(refreshLive); }
    @Override protected void onPause() { handler.removeCallbacks(refreshLive); if(livePulse!=null)livePulse.setActive(false); super.onPause(); }''',1)
main.write_text(s,encoding="utf-8")

# Extend the pure-Java regression suite with session timeline and timestamp checks.
test_core=ROOT/"test-core.sh"
tc=test_core.read_text(encoding="utf-8")
tc=tc.replace('''  "$ROOT/app/src/main/java/com/xucheng/anmian/WaveFileWriter.java" \\
  "$ROOT/tests/CoreLogicTest.java"''','''  "$ROOT/app/src/main/java/com/xucheng/anmian/WaveFileWriter.java" \\
  "$ROOT/app/src/main/java/com/xucheng/anmian/SessionData.java" \\
  "$ROOT/tests/CoreLogicTest.java" \\
  "$ROOT/tests/SessionDataTest.java"''')
tc=tc.replace('java -cp "$OUT" com.xucheng.anmian.CoreLogicTest','java -cp "$OUT" com.xucheng.anmian.CoreLogicTest\njava -cp "$OUT" com.xucheng.anmian.SessionDataTest')
test_core.write_text(tc,encoding="utf-8")

# MonitorService: one monotonic clock drives all sample/event times and persisted session bounds.
service=APP/"src/main/java/com/xucheng/anmian/MonitorService.java"
q=service.read_text(encoding="utf-8")
q=q.replace('private long sessionStartMs;','private long sessionStartMs;\n    private long sessionStartElapsedMs;\n    private long sessionEndMs;',1)
q=q.replace('''            sessionStartMs = System.currentTimeMillis();
            resetCounters();''','''            sessionStartMs = System.currentTimeMillis();
            sessionStartElapsedMs = SystemClock.elapsedRealtime();
            sessionEndMs = 0;
            resetCounters();''',1)
q=q.replace('''            recorder.startRecording();
            status = "监测运行中 · 16 kHz 实时分析";''','''            recorder.startRecording();
            sessionStartMs = System.currentTimeMillis();
            sessionStartElapsedMs = SystemClock.elapsedRealtime();
            writeSessionInfo("RUNNING", "");
            status = "监测运行中 · 16 kHz 实时分析";''',1)
q=q.replace('long windowStart = System.currentTimeMillis() - 1000;','long windowStart = sessionStartMs + (readElapsed - sessionStartElapsedMs) - 1000L;',1)
q=q.replace('long now = System.currentTimeMillis();','long now = sessionStartMs + (SystemClock.elapsedRealtime() - sessionStartElapsedMs);',1)
q=q.replace("System.currentTimeMillis(), missingMs","sessionStartMs + (readElapsed - sessionStartElapsedMs), missingMs",1)
q=q.replace("elapsedSeconds = validSeconds;","elapsedSeconds = Math.max(0, (readElapsed - sessionStartElapsedMs) / 1000L);",1)
q=q.replace('''                    long missingMs = readElapsed - previousReadElapsed - 1000;
                    gapCount++;
                    gapsWriter.write(String.format(Locale.US, "%d,%d,\\\\"capture_thread_delay_or_audio_gap\\\\"%n", System.currentTimeMillis(), missingMs));''','''                    long missingMs = readElapsed - previousReadElapsed - 1000;
                    gapCount++;
                    long gapAtEpoch = sessionStartMs + (readElapsed - sessionStartElapsedMs);
                    gapsWriter.write(String.format(Locale.US, "%d,%d,\\\\"capture_thread_delay_or_audio_gap\\\\"%n", gapAtEpoch, missingMs));''',1)
q=q.replace('''            if (sessionDir != null) {
                try {
                    writeSessionInfo(completed ? "COMPLETE" : (failure.isEmpty() ? "STOPPED" : "INTERRUPTED"), failure);''','''            if (sessionDir != null) {
                sessionEndMs = sessionStartMs + Math.max(0, SystemClock.elapsedRealtime() - sessionStartElapsedMs);
                try {
                    writeSessionInfo(completed ? "COMPLETE" : (failure.isEmpty() ? "STOPPED" : "INTERRUPTED"), failure);''',1)
q=q.replace('''            p.println("app_version=1.2.0");
            p.println("state=" + state);
            p.println("start_epoch_ms=" + sessionStartMs);''','''            p.println("app_version=1.4.0");
            p.println("schema_version=2");
            p.println("state=" + state);
            p.println("start_epoch_ms=" + sessionStartMs);
            long end = sessionEndMs > 0 ? sessionEndMs : sessionStartMs + Math.max(0, SystemClock.elapsedRealtime() - sessionStartElapsedMs);
            p.println("end_epoch_ms=" + ("RUNNING".equals(state) ? 0 : end));
            p.println("duration_elapsed_ms=" + Math.max(0, end - sessionStartMs));
            p.println("valid_seconds=" + validSeconds);
            p.println("timezone_id=" + java.util.TimeZone.getDefault().getID());''',1)
q=q.replace('序程·安眠 V1.2.0 睡眠声音监测报告','序程·安眠 V1.4.0 睡眠声音监测报告')
q=q.replace('''new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.CHINA).format(new Date()));''','''new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.CHINA).format(new Date(sessionEndMs > 0 ? sessionEndMs : System.currentTimeMillis())));''',1)
q=q.replace('疑似事件片段使用 16 kHz PCM WAV 无损保存；正常参考音频采用 8 kHz、每 30 秒 1 秒的稀疏采样策略。','疑似事件片段在本机使用 16 kHz PCM WAV 无损保存；用户导出时可另生成 64 kbps 单声道 MP3 压缩副本。正常参考音频采用 8 kHz 稀疏采样策略。')
q=q.replace('''            channel.setShowBadge(false);
            nm.createNotificationChannel(channel);''','''            channel.setShowBadge(false);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(channel);''',1)
q=q.replace('''        Intent open = new Intent(this, MainActivity.class);
        PendingIntent content = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);''','''        Intent open = new Intent(this, NightMonitorActivity.class);
        PendingIntent content = PendingIntent.getActivity(this, 2, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);''',1)
q=q.replace('''        b.setSmallIcon(R.drawable.ic_notification_mic)
                .setContentTitle("序程·安眠正在监测")
                .setContentText(message)
                .setContentIntent(content)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .addAction(android.R.drawable.ic_media_pause, "结束监测", stopPi);''','''        b.setSmallIcon(R.drawable.ic_notification_mic)
                .setContentTitle("序程·安眠 · 正在监测")
                .setContentText("监测继续运行 · 可返回查看或结束")
                .setSubText("本地睡眠声音记录")
                .setCategory(Notification.CATEGORY_SERVICE)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setShowWhen(true)
                .setContentIntent(content)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .addAction(android.R.drawable.ic_menu_view, "继续查看", content)
                .addAction(android.R.drawable.ic_media_pause, "结束监测", stopPi);''',1)
service.write_text(q,encoding="utf-8")

print("Anmian V1.4.0 product redesign patch applied")
