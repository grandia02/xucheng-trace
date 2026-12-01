package com.xucheng.anmian;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStreamReader;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;

/** Immutable, validated view of one persisted night. Epoch timestamps are the single chart/event time basis. */
public final class SessionData {
    public static final class Metric {
        public final long epochMs;
        public final float dbfs;
        public final String quality;
        Metric(long t, float d, String q) { epochMs=t; dbfs=d; quality=q; }
    }
    public static final class Event {
        public final long startMs, endMs;
        public final String type, clipPath;
        public final boolean complete;
        Event(long s,long e,String t,String p,boolean c){startMs=s;endMs=e;type=t;clipPath=p;complete=c;}
    }
    public static final class Gap {
        public final long detectedAtMs, durationMs;
        public final String reason;
        Gap(long t,long d,String r){detectedAtMs=t;durationMs=d;reason=r;}
    }
    public static final class Bucket {
        public final float average, minimum, maximum;
        public final int count;
        Bucket(float a,float min,float max,int n){average=a;minimum=min;maximum=max;count=n;}
    }

    public final File directory;
    public final long startMs, endMs;
    public final String state;
    public final String timeZoneId;
    public final boolean timestampAnomaly;
    public final List<Metric> metrics;
    public final List<Event> events;
    public final List<Gap> gaps;
    public final long validSeconds;

    private SessionData(File dir,long start,long end,String st,String zone,boolean anomaly,
                        List<Metric> m,List<Event> e,List<Gap> g,long valid){
        directory=dir;startMs=start;endMs=Math.max(start+1000,end);state=st;
        timeZoneId=zone;timestampAnomaly=anomaly;metrics=m;events=e;gaps=g;validSeconds=valid;
    }

    public static SessionData load(File dir) throws IOException {
        Map<String,String> props=readProperties(new File(dir,"session.properties"));
        long start=parseLong(props.get("start_epoch_ms"),parseFolderStart(dir));
        List<Metric> metrics=readMetrics(new File(dir,"metrics.csv"));
        List<Event> events=readEvents(new File(dir,"events.csv"),dir);
        List<Gap> gaps=readGaps(new File(dir,"gaps.csv"));
        long last=start;
        for(Metric metric:metrics)last=Math.max(last,metric.epochMs+1000L);
        long end=parseLong(props.get("end_epoch_ms"),last);
        if(end<=start)end=last;
        long valid=parseLong(props.get("valid_seconds"),metrics.size());
        String zone=props.getOrDefault("timezone_id",TimeZone.getDefault().getID());
        return new SessionData(dir,start,end,props.getOrDefault("state","UNKNOWN"),zone,
                hasTimestampAnomaly(metrics),metrics,events,gaps,valid);
    }

    private static boolean hasTimestampAnomaly(List<Metric> list){
        long previous=Long.MIN_VALUE;
        for(Metric m:list){if(m.epochMs<=previous)return true;previous=m.epochMs;}
        return false;
    }
    private static long parseFolderStart(File dir){
        String n=dir.getName();
        try{return Long.parseLong(n.substring("night-".length()));}
        catch(Exception e){return dir.lastModified();}
    }
    private static long parseLong(String s,long fallback){
        try{return Long.parseLong(s.trim());}catch(Exception e){return fallback;}
    }
    private static Map<String,String> readProperties(File file)throws IOException{
        Map<String,String> out=new HashMap<>();
        if(!file.exists())return out;
        try(BufferedReader r=new BufferedReader(new InputStreamReader(new FileInputStream(file),StandardCharsets.UTF_8))){
            String line;while((line=r.readLine())!=null){int p=line.indexOf('=');if(p>0)out.put(line.substring(0,p).trim(),line.substring(p+1).trim());}
        }
        return out;
    }
    private static List<Metric> readMetrics(File file)throws IOException{
        List<Metric> out=new ArrayList<>();if(!file.exists())return out;
        long previous=Long.MIN_VALUE;
        try(BufferedReader r=new BufferedReader(new InputStreamReader(new FileInputStream(file),StandardCharsets.UTF_8))){
            String line;boolean header=true;
            while((line=r.readLine())!=null){
                if(header){header=false;continue;}
                String[] p=line.split(",",-1);if(p.length<2)continue;
                try{
                    long ts=Long.parseLong(p[0].trim());float db=Float.parseFloat(p[1].trim());
                    if(!Float.isFinite(db))continue;
                    previous=ts;String quality=p.length>6?p[6].trim():"UNKNOWN";
                    out.add(new Metric(ts,db,quality));
                }catch(Exception ignored){}
            }
        }
        return out;
    }
    private static List<Event> readEvents(File file,File sessionDir)throws IOException{
        List<Event> out=new ArrayList<>();if(!file.exists())return out;
        try(BufferedReader r=new BufferedReader(new InputStreamReader(new FileInputStream(file),StandardCharsets.UTF_8))){
            String line;boolean header=true;
            while((line=r.readLine())!=null){
                if(header){header=false;continue;}
                String[] p=splitCsv(line);if(p.length<9)continue;
                try{
                    long start=Long.parseLong(p[2]);long recovery=Long.parseLong(p[4]);
                    long duration=Long.parseLong(p[5]);long end=recovery>start?recovery:start+Math.max(1000,duration*1000L);
                    String relative=p[8].replace("\\","/");
                    File clip=new File(sessionDir,relative);
                    boolean complete=p.length>9&&"true".equalsIgnoreCase(p[9]);
                    out.add(new Event(start,end,p[1],clip.getAbsolutePath(),complete));
                }catch(Exception ignored){}
            }
        }
        return out;
    }
    private static List<Gap> readGaps(File file)throws IOException{
        List<Gap> out=new ArrayList<>();if(!file.exists())return out;
        try(BufferedReader r=new BufferedReader(new InputStreamReader(new FileInputStream(file),StandardCharsets.UTF_8))){
            String line;boolean header=true;
            while((line=r.readLine())!=null){
                if(header){header=false;continue;}
                String[] p=splitCsv(line);if(p.length<2)continue;
                try{out.add(new Gap(Long.parseLong(p[0]),Math.max(0,Long.parseLong(p[1])),p.length>2?p[2]:""));}catch(Exception ignored){}
            }
        }
        return out;
    }
    private static String[] splitCsv(String line){
        List<String> fields=new ArrayList<>();StringBuilder b=new StringBuilder();boolean quoted=false;
        for(int i=0;i<line.length();i++){char c=line.charAt(i);
            if(c=='"'){if(quoted&&i+1<line.length()&&line.charAt(i+1)=='"'){b.append('"');i++;}else quoted=!quoted;}
            else if(c==','&&!quoted){fields.add(b.toString());b.setLength(0);}else b.append(c);
        }
        fields.add(b.toString());return fields.toArray(new String[0]);
    }

    /** Time-proportional buckets. Empty buckets stay null so capture gaps are never drawn as normal data. */
    public Bucket[] buckets(int requested){
        int n=Math.max(2,Math.min(720,requested));Bucket[] out=new Bucket[n];
        if(metrics.isEmpty()||endMs<=startMs)return out;
        double[] sum=new double[n];float[] min=new float[n],max=new float[n];int[] count=new int[n];
        for(int i=0;i<n;i++){min[i]=Float.POSITIVE_INFINITY;max[i]=Float.NEGATIVE_INFINITY;}
        long duration=endMs-startMs;
        for(Metric m:metrics){
            if(m.epochMs<startMs||m.epochMs>endMs)continue;
            int index=(int)Math.floor(((double)(m.epochMs-startMs)/duration)*n);
            index=Math.max(0,Math.min(n-1,index));
            sum[index]+=m.dbfs;min[index]=Math.min(min[index],m.dbfs);max[index]=Math.max(max[index],m.dbfs);count[index]++;
        }
        for(int i=0;i<n;i++)if(count[i]>0)out[i]=new Bucket((float)(sum[i]/count[i]),min[i],max[i],count[i]);
        // Explicit capture gaps mask the affected time buckets even if samples exist on both sides.
        for(Gap gap:gaps){
            long gapStart=gap.detectedAtMs-gap.durationMs;
            long gapEnd=gap.detectedAtMs;
            int first=(int)Math.floor(((double)(gapStart-startMs)/duration)*n);
            int last=(int)Math.floor(((double)(gapEnd-startMs)/duration)*n);
            first=Math.max(0,Math.min(n-1,first));last=Math.max(0,Math.min(n-1,last));
            if(gapEnd>=startMs&&gapStart<=endMs)for(int i=first;i<=last;i++)out[i]=null;
        }
        return out;
    }
    public String startLabel(){SimpleDateFormat f=new SimpleDateFormat("HH:mm",Locale.getDefault());f.setTimeZone(TimeZone.getTimeZone(timeZoneId));return f.format(new Date(startMs));}
    public String endLabel(){SimpleDateFormat f=new SimpleDateFormat("HH:mm",Locale.getDefault());f.setTimeZone(TimeZone.getTimeZone(timeZoneId));return f.format(new Date(endMs));}
    public String durationLabel(){
        long seconds=Math.max(0,(endMs-startMs)/1000L);
        return String.format(Locale.getDefault(),"%d小时%02d分",seconds/3600,(seconds%3600)/60);
    }
    public int snoreLikeCount(){int n=0;for(Event e:events)if(e.type.contains("鼾声样"))n++;return n;}
    public int quietCandidateCount(){int n=0;for(Event e:events)if(e.type.contains("下降"))n++;return n;}
}
