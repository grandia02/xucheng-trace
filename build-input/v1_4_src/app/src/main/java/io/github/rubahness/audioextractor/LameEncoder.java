package io.github.rubahness.audioextractor;

import java.io.IOException;
import java.io.OutputStream;

/** Small Java/JNI facade for the LGPL LAME shared library. */
public final class LameEncoder implements AutoCloseable {
    static { System.loadLibrary("mp3lame"); }
    private long handle;
    private final byte[] output = new byte[65536];

    public LameEncoder(int sampleRate,int channels,int bitrateKbps) {
        handle=nativeInit(sampleRate,channels,bitrateKbps,null,null,null,null,null,null,null);
        if(handle==0L)throw new IllegalStateException("LAME 初始化失败");
    }
    public void encode(short[] pcm,int samples,OutputStream out)throws IOException{
        if(handle==0L)throw new IOException("编码器已关闭");
        int n=nativeEncode(handle,pcm,samples,output);
        if(n<0)throw new IOException("MP3 编码失败，错误码 "+n);
        if(n>0)out.write(output,0,n);
    }
    public void finish(OutputStream out)throws IOException{
        if(handle==0L)return;
        int n=nativeFlush(handle,output);
        if(n<0)throw new IOException("MP3 封装失败");
        if(n>0)out.write(output,0,n);
    }
    @Override public void close(){if(handle!=0L){nativeClose(handle);handle=0L;}}
    private native long nativeInit(int sampleRate,int channels,int bitrateKbps,String title,String artist,String album,String year,String track,String genre,byte[] albumArt);
    private native int nativeEncode(long handle,short[] pcm,int sampleCount,byte[] out);
    private native int nativeFlush(long handle,byte[] out);
    private native void nativeClose(long handle);
}
