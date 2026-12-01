package com.xucheng.anmian;

import java.io.DataOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.RandomAccessFile;
import java.util.concurrent.atomic.AtomicBoolean;

/** Host-JVM smoke test that exercises the real JNI bridge and verifies a compact MPEG Layer III file. */
public final class Mp3ExportSmokeTest {
    public static void main(String[] args) throws Exception {
        File dir=new File(System.getProperty("java.io.tmpdir"),"anmian-mp3-smoke");
        dir.mkdirs();
        File wav=new File(dir,"tone.wav"),mp3=new File(dir,"tone.mp3");
        writeTone(wav,16000,2);
        Mp3Exporter.exportWav(wav,mp3,p->{},new AtomicBoolean(false));
        check(mp3.isFile()&&mp3.length()>1000,"MP3 output exists");
        check(mp3.length()<wav.length()/2,"MP3 is materially smaller than WAV");
        check(hasMpegFrameHeader(mp3),"MPEG audio frame sync");
        System.out.println("Mp3ExportSmokeTest: PASS · WAV="+wav.length()+" bytes · MP3="+mp3.length()+" bytes");
        wav.delete();mp3.delete();dir.delete();
    }
    private static void writeTone(File f,int sampleRate,int seconds)throws Exception{
        int samples=sampleRate*seconds,dataBytes=samples*2;
        try(DataOutputStream o=new DataOutputStream(new FileOutputStream(f))){
            ascii(o,"RIFF");le32(o,36+dataBytes);ascii(o,"WAVE");
            ascii(o,"fmt ");le32(o,16);le16(o,1);le16(o,1);le32(o,sampleRate);
            le32(o,sampleRate*2);le16(o,2);le16(o,16);ascii(o,"data");le32(o,dataBytes);
            for(int i=0;i<samples;i++){
                short v=(short)(Math.sin(2*Math.PI*440*i/sampleRate)*9000);
                le16(o,v&0xffff);
            }
        }
    }
    private static boolean hasMpegFrameHeader(File f)throws Exception{
        try(RandomAccessFile r=new RandomAccessFile(f,"r")){
            byte[] b=new byte[(int)Math.min(128,r.length())];r.readFully(b);
            for(int i=0;i<b.length-1;i++)if((b[i]&255)==255&&(b[i+1]&0xE0)==0xE0)return true;
        }return false;
    }
    private static void ascii(DataOutputStream o,String s)throws Exception{o.write(s.getBytes("US-ASCII"));}
    private static void le16(DataOutputStream o,int v)throws Exception{o.write(v&255);o.write((v>>>8)&255);}
    private static void le32(DataOutputStream o,int v)throws Exception{o.write(v&255);o.write((v>>>8)&255);o.write((v>>>16)&255);o.write((v>>>24)&255);}
    private static void check(boolean ok,String message){if(!ok)throw new AssertionError(message);}
}
