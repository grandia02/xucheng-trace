package com.xucheng.anmian;

import io.github.rubahness.audioextractor.LameEncoder;
import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.RandomAccessFile;

/** Converts an existing PCM16 WAV evidence clip to a compact MP3 export copy. */
public final class Mp3Exporter {
    public interface ProgressListener { void onProgress(int percent); }
    private Mp3Exporter(){}

    public static void exportWav(File source,File target,ProgressListener listener,
                                 java.util.concurrent.atomic.AtomicBoolean cancelled)throws IOException{
        if(source==null||!source.isFile()||source.length()<44)throw new IOException("原始 WAV 文件不存在或不完整");
        try(RandomAccessFile in=new RandomAccessFile(source,"r")){
            WaveInfo info=readWaveInfo(in);
            if(info.format!=1||info.bits!=16||info.channels!=1)throw new IOException("当前仅支持 16-bit 单声道 PCM WAV");
            if(info.sampleRate<8000||info.sampleRate>48000)throw new IOException("不支持的采样率："+info.sampleRate);
            in.seek(info.dataOffset);
            long remaining=info.dataBytes;
            byte[] bytes=new byte[8192*2];
            short[] pcm=new short[8192];
            try(BufferedOutputStream out=new BufferedOutputStream(new FileOutputStream(target))){
                try(LameEncoder encoder=new LameEncoder(info.sampleRate,info.channels,64)){
                    long processed=0;
                    while(remaining>0){
                        if(cancelled!=null&&cancelled.get())throw new IOException("EXPORT_CANCELLED");
                        int wanted=(int)Math.min(bytes.length,remaining);
                        int read=in.read(bytes,0,wanted);
                        if(read<0)throw new IOException("WAV 数据提前结束");
                        if(read==0)continue;
                        int even=read-(read%2),samples=even/2;
                        for(int i=0;i<samples;i++)pcm[i]=(short)((bytes[i*2]&255)|((bytes[i*2+1]&255)<<8));
                        encoder.encode(pcm,samples,out);
                        processed+=even;remaining-=even;
                        if(listener!=null)listener.onProgress((int)Math.min(99,(processed*100L)/Math.max(1,info.dataBytes)));
                    }
                    encoder.finish(out);
                }
                out.flush();
            }
        }catch(IllegalStateException e){throw new IOException("MP3 编码器不可用："+e.getMessage(),e);}
        catch(UnsatisfiedLinkError e){throw new IOException("MP3 编码库未能加载",e);}
        if(listener!=null)listener.onProgress(100);
    }

    private static final class WaveInfo{
        int format,channels,sampleRate,bits;long dataOffset,dataBytes;
    }
    private static WaveInfo readWaveInfo(RandomAccessFile f)throws IOException{
        byte[] id=new byte[4];f.readFully(id);if(!"RIFF".equals(new String(id,"US-ASCII")))throw new IOException("不是 RIFF/WAV 文件");
        f.skipBytes(4);f.readFully(id);if(!"WAVE".equals(new String(id,"US-ASCII")))throw new IOException("WAV 头无效");
        WaveInfo info=new WaveInfo();boolean fmt=false,data=false;
        while(f.getFilePointer()+8<=f.length()){
            f.readFully(id);long size=readUIntLE(f);long start=f.getFilePointer();String chunk=new String(id,"US-ASCII");
            if("fmt ".equals(chunk)){
                if(size<16)throw new IOException("WAV fmt 块不完整");
                info.format=readUShortLE(f);info.channels=readUShortLE(f);info.sampleRate=(int)readUIntLE(f);
                f.skipBytes(6);info.bits=readUShortLE(f);fmt=true;
            }else if("data".equals(chunk)){info.dataOffset=start;info.dataBytes=Math.min(size,f.length()-start);data=true;break;}
            long next=start+size+(size&1L);if(next>f.length())break;f.seek(next);
        }
        if(!fmt||!data)throw new IOException("WAV 缺少 fmt 或 data 数据块");
        return info;
    }
    private static long readUIntLE(RandomAccessFile f)throws IOException{
        long a=f.read(),b=f.read(),c=f.read(),d=f.read();if(d<0)throw new IOException("WAV 头意外结束");
        return a|(b<<8)|(c<<16)|(d<<24);
    }
    private static int readUShortLE(RandomAccessFile f)throws IOException{
        int a=f.read(),b=f.read();if(b<0)throw new IOException("WAV 头意外结束");return a|(b<<8);
    }
}
