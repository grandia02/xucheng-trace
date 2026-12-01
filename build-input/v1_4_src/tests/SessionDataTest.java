package com.xucheng.anmian;

import java.io.File;
import java.io.FileWriter;
import java.util.Locale;

public final class SessionDataTest {
    public static void main(String[] args) throws Exception {
        Locale.setDefault(Locale.US);
        File root=new File(System.getProperty("java.io.tmpdir"),"night-1700000000000");
        delete(root);if(!root.mkdirs())throw new IllegalStateException("mkdir failed");
        long start=1700000000000L,end=start+2*60*60*1000L;
        write(new File(root,"session.properties"),
                "state=COMPLETE\nstart_epoch_ms="+start+"\nend_epoch_ms="+end+"\nvalid_seconds=7190\n");
        write(new File(root,"metrics.csv"),
                "epoch_ms,dbfs,peak_dbfs,zero_crossing_rate,low_band_ratio,clipped,signal_quality\n"+
                (start+1000)+",-48,-30,0.1,0.4,false,OK\n"+
                +(start+60*60*1000)+",-42,-25,0.1,0.4,false,OK\n"+
                +(start+90*60*1000)+",-44,-28,0.1,0.4,false,OK\n"+
                (end-1000)+",-51,-31,0.1,0.4,false,OK\n");
        write(new File(root,"events.csv"),
                "event_no,types,event_start_epoch_ms,trigger_epoch_ms,recovery_epoch_ms,event_duration_seconds,pre_roll_seconds,post_roll_seconds,clip_file,complete\n"+
                "1,\"鼾声样声响候选\","+ (start+60*1000)+","+(start+70*1000)+","+(start+100*1000)+",40,10,10,events/event-001.wav,true\n");
        write(new File(root,"gaps.csv"),
                "detected_at_epoch_ms,estimated_gap_ms,reason\n"+(start+90*60*1000)+",5000,\"test gap\"\n");

        SessionData data=SessionData.load(root);
        check(data.startMs==start,"session start");
        check(data.endMs==end,"session end");
        check(data.validSeconds==7190,"valid seconds");
        check(data.events.size()==1,"event parse");
        check(data.events.get(0).type.contains("鼾声样"),"event type");
        check(data.gaps.size()==1&&data.gaps.get(0).durationMs==5000,"gap parse");
        check(data.durationLabel().equals("2小时00分"),"duration label");
        SessionData.Bucket[] buckets=data.buckets(8);
        check(buckets[0]!=null,"first bucket");
        check(buckets[4]!=null,"middle bucket");
        check(buckets[7]!=null,"last bucket");
        check(buckets[2]==null,"missing interval remains empty");
        check(buckets[6]==null,"explicit capture gap masks an otherwise populated bucket");
        check(buckets.length==8,"bucket count");
        delete(root);
        System.out.println("SessionDataTest: PASS");
    }
    private static void write(File f,String s)throws Exception{
        File p=f.getParentFile();if(!p.exists())p.mkdirs();
        try(FileWriter w=new FileWriter(f)){w.write(s);}
    }
    private static void check(boolean ok,String message){if(!ok)throw new AssertionError(message);}
    private static void delete(File f){if(f.isDirectory()){File[] a=f.listFiles();if(a!=null)for(File c:a)delete(c);}f.delete();}
}
