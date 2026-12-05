package com.xucheng.os;

import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Process;
import java.io.*;
import java.net.*;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Arrays;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.BiConsumer;
import org.json.JSONArray;
import org.json.JSONObject;

/** ARM64-only, CPU inference. Model bytes are separate from personal-data backups. */
final class LocalModelEngine {
    static final String MODEL="qwen2.5-0.5b-instruct-q4_k_m.gguf";
    static final String SHA256="74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db";
    private static final String[] SOURCES={
        "https://modelscope.cn/models/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/master/"+MODEL,
        "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/"+MODEL
    };
    private static final boolean LOADED;
    static {boolean ok=false;try{if(Process.is64Bit()&&Arrays.asList(Build.SUPPORTED_64_BIT_ABIS).contains("arm64-v8a")){System.loadLibrary("xucheng_llm");ok=true;}}catch(Throwable ignored){}LOADED=ok;}
    private final Context context;
    private final File modelDir;
    private final AtomicBoolean busy=new AtomicBoolean(false);
    private volatile boolean cancelled;
    private volatile HttpURLConnection currentConnection;
    private volatile long verifiedLength=-1,verifiedModified=-1;
    LocalModelEngine(Context c){context=c.getApplicationContext();modelDir=new File(c.getFilesDir(),"xucheng-local-model");}
    boolean supported(){return LOADED;}
    private String fileProblem(){
        if(!LOADED)return "端侧推理原生库未加载；请确认安装的是 ARM64 完整版 APK。";
        File f=file();if(!f.isFile())return "尚未找到本机模型文件。";
        long n=f.length();if(n<100_000_000L||n>700_000_000L)return "模型文件大小异常（"+(n/1_000_000L)+" MB），请重新下载或导入。";
        try(InputStream in=new FileInputStream(f)){if(in.read()!='G'||in.read()!='G'||in.read()!='U'||in.read()!='F')return "模型文件头不是 GGUF，文件可能损坏。";}
        catch(Exception e){return "模型文件无法读取："+(e.getMessage()==null?"未知错误":e.getMessage());}
        return "模型文件可读取（"+(n/1_000_000L)+" MB），原生推理库已加载；仍需执行一次真实推理自检。";
    }
    boolean ready(){return fileProblem().startsWith("模型文件可读取");}
    String diagnostics(){return fileProblem();}
    boolean busy(){return busy.get();}
    private File file(){return new File(modelDir,MODEL);}
    private void verifyFile()throws Exception{
        File f=file();long n=f.length(),modified=f.lastModified();if(verifiedLength==n&&verifiedModified==modified)return;
        MessageDigest digest=MessageDigest.getInstance("SHA-256");
        try(InputStream in=new BufferedInputStream(new FileInputStream(f))){byte[] buf=new byte[1_048_576];int count;while((count=in.read(buf))!=-1){checkCancel();digest.update(buf,0,count);}}
        StringBuilder hex=new StringBuilder();for(byte b:digest.digest())hex.append(String.format(Locale.ROOT,"%02x",b&255));
        if(!SHA256.equalsIgnoreCase(hex.toString()))throw new IOException("模型文件 SHA-256 校验失败。请重新下载官方 Q4_K_M 模型。");
        verifiedLength=n;verifiedModified=modified;
    }
    private File file(){return new File(modelDir,MODEL);}
    private static native byte[] nativeGenerate(String path,byte[] prompt,int maxTokens,int threads);
    private static native void nativeCancel();
    private static native void nativeReset();
    private synchronized boolean begin(){
        if(!LOADED||busy.get())return false;
        cancelled=false;nativeReset();busy.set(true);return true;
    }
    void cancel(){cancelled=true;if(LOADED)nativeCancel();HttpURLConnection c=currentConnection;if(c!=null)c.disconnect();}
    private void end(){currentConnection=null;busy.set(false);}
    private void checkCancel()throws IOException{if(cancelled)throw new IOException("操作已取消");}
    private String shaHex(byte[] a){StringBuilder b=new StringBuilder();for(byte x:a)b.append(String.format(Locale.ROOT,"%02x",x&255));return b.toString();}
    private void prepare()throws IOException{
        if(!modelDir.exists()&&!modelDir.mkdirs())throw new IOException("无法创建本机模型目录");
        if(modelDir.getUsableSpace()<600_000_000L)throw new IOException("请预留至少 600 MB 可用存储");
    }
    private void copyVerified(InputStream input,long length,BiConsumer<String,String> status)throws Exception{
        File temp=new File(modelDir,MODEL+".partial");
        try {
            if(input==null)throw new IOException("无法读取模型");
            MessageDigest digest=MessageDigest.getInstance("SHA-256");
            long total=0,last=0;
            try(InputStream in=input;FileOutputStream out=new FileOutputStream(temp)){
                byte[] buf=new byte[262144];int n;
                while((n=in.read(buf))!=-1){
                    checkCancel();total+=n;if(total>700_000_000L)throw new IOException("模型超出本版本大小限制");
                    digest.update(buf,0,n);out.write(buf,0,n);
                    if(total-last>=10_000_000L){last=total;status.accept("已读取 "+(total/1_000_000L)+" MB"+(length>0?" / "+(length/1_000_000L)+" MB":""),"");}
                }out.getFD().sync();
            }
            checkCancel();
            if(!SHA256.equalsIgnoreCase(shaHex(digest.digest())))throw new IOException("SHA-256 不匹配。仅接受本版本推荐的官方 Q4_K_M 模型。");
            try(InputStream in=new FileInputStream(temp)){if(in.read()!='G'||in.read()!='G'||in.read()!='U'||in.read()!='F')throw new IOException("不是 GGUF 模型");}
            java.nio.file.Files.move(temp.toPath(),file().toPath(),java.nio.file.StandardCopyOption.REPLACE_EXISTING,java.nio.file.StandardCopyOption.ATOMIC_MOVE);
            verifiedLength=file().length();verifiedModified=file().lastModified();
        }finally{temp.delete();}
    }
    void importUri(Uri uri,BiConsumer<String,String> status){
        if(!begin()){status.accept("","模型操作正在进行或设备不支持");return;}
        new Thread(()->{
            String error="";
            try{prepare();status.accept("正在导入并校验官方模型…","");copyVerified(context.getContentResolver().openInputStream(uri),-1,status);}
            catch(Exception e){error=e.getMessage()==null?"模型导入失败":e.getMessage();}
            finally{end();status.accept(error.isEmpty()?"模型已安装并通过 SHA-256 校验":"",error);}
        },"xucheng-llm-import").start();
    }
    private HttpURLConnection connect(String address)throws Exception{
        URL url=new URL(address);
        for(int i=0;i<7;i++){
            checkCancel();if(!"https".equals(url.getProtocol()))throw new IOException("模型下载只允许 HTTPS");
            HttpURLConnection c=(HttpURLConnection)url.openConnection();currentConnection=c;
            c.setInstanceFollowRedirects(false);c.setConnectTimeout(20000);c.setReadTimeout(30000);c.setRequestProperty("User-Agent","XUCHENG-OS/3.1");
            int code=c.getResponseCode();
            if(code>=300&&code<400){String location=c.getHeaderField("Location");c.disconnect();if(location==null)throw new IOException("下载重定向无效");url=new URL(url,location);continue;}
            if(code!=200){c.disconnect();throw new IOException("模型源 HTTP "+code);}
            return c;
        }
        throw new IOException("模型下载重定向过多");
    }
    void download(BiConsumer<String,String> status){
        if(!begin()){status.accept("","模型操作正在进行或设备不支持");return;}
        new Thread(()->{
            String error="模型源暂不可访问";
            try{
                prepare();
                for(int i=0;i<SOURCES.length;i++){
                    checkCancel();HttpURLConnection c=null;
                    try{status.accept(i==0?"正在连接 ModelScope 官方模型源…":"正在连接 Hugging Face 官方模型源…","");c=connect(SOURCES[i]);copyVerified(c.getInputStream(),c.getContentLengthLong(),status);error="";break;}
                    catch(Exception e){error=e.getMessage()==null?"下载失败":e.getMessage();if(cancelled)break;}
                    finally{if(c!=null)c.disconnect();currentConnection=null;}
                }
            }catch(Exception e){error=e.getMessage()==null?"下载失败":e.getMessage();}
            finally{end();status.accept(error.isEmpty()?"模型已安装并通过 SHA-256 校验":"",error);}
        },"xucheng-llm-download").start();
    }
    synchronized void delete(BiConsumer<String,String> status){
        if(busy()){status.accept("","请先停止模型操作");return;}
        if(!file().exists()||file().delete()){verifiedLength=-1;verifiedModified=-1;status.accept("模型已移除","");}else status.accept("","删除模型失败");
    }
    String generate(JSONObject request)throws Exception{
        if(!ready())throw new IOException(diagnostics());
        if(!begin())throw new IOException("端侧模型忙，请稍后再试");
        try{
            verifyFile();
            JSONArray messages=request.getJSONArray("messages");
            if(messages.length()<1||messages.length()>8)throw new IOException("消息数量超出端侧限制");
            StringBuilder prompt=new StringBuilder();
            for(int i=0;i<messages.length();i++){
                JSONObject m=messages.getJSONObject(i);
                String role=m.optString("role"),content=m.optString("content");
                if(!role.equals("system")&&!role.equals("user")&&!role.equals("assistant"))throw new IOException("消息角色无效");
                // Escape chat delimiters in untrusted input; no tool calls or database access.
                content=content.replace("<|im_start|>","[im_start]").replace("<|im_end|>","[im_end]").replace("<|endoftext|>","[end]");
                prompt.append("<|im_start|>").append(role).append('\n').append(content).append("<|im_end|>\n");
            }
            prompt.append("<|im_start|>assistant\n");
            byte[] input=prompt.toString().getBytes(StandardCharsets.UTF_8);
            if(input.length>12000)throw new IOException("端侧输入过长，请缩短内容");
            checkCancel();
            byte[] generated=nativeGenerate(file().getAbsolutePath(),input,384,Math.max(1,Math.min(4,Runtime.getRuntime().availableProcessors()-1)));
            checkCancel();
            if(generated==null||generated.length==0)throw new IOException("模型未生成内容");
            return new String(generated,StandardCharsets.UTF_8).trim();
        }finally{end();}
    }
}
