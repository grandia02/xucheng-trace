package com.xucheng.anmian;

import android.app.Activity;
import android.app.Dialog;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.graphics.drawable.GradientDrawable;
import java.io.File;
import java.io.RandomAccessFile;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Immediate local preview: waveform is loaded asynchronously, playback starts as soon as MediaPlayer is ready. */
public final class ClipPlayerDialog {
    public interface ExportListener { void onExport(File wav); }
    private ClipPlayerDialog(){}

    public static void show(Activity activity,File file,ExportListener exportListener){
        final Dialog dialog=new Dialog(activity);
        final Handler handler=new Handler(Looper.getMainLooper());
        final ExecutorService worker=Executors.newSingleThreadExecutor();
        final MediaPlayer player=new MediaPlayer();
        final boolean[] prepared={false},playing={false},released={false};
        final int[] duration={0};
        LinearLayout root=new LinearLayout(activity);root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(activity,20),dp(activity,18),dp(activity,20),dp(activity,18));
        root.setBackground(background(0xFF14271F,dp(activity,22)));
        TextView title=new TextView(activity);title.setText("声音片段");title.setTextColor(0xFFE8EFE9);title.setTextSize(18);title.setTypeface(null,1);root.addView(title);
        TextView fileName=new TextView(activity);fileName.setText(file.getName());fileName.setTextColor(0xFF9EAEA3);fileName.setTextSize(11);fileName.setPadding(0,dp(activity,4),0,dp(activity,10));root.addView(fileName);
        TextView status=new TextView(activity);status.setText("正在准备试听…");status.setTextColor(0xFF9EAEA3);status.setTextSize(12);root.addView(status);
        ProgressBar loading=new ProgressBar(activity);loading.setIndeterminate(true);root.addView(loading,new LinearLayout.LayoutParams(dp(activity,28),dp(activity,28)));
        WaveformView waveform=new WaveformView(activity);LinearLayout.LayoutParams waveLp=new LinearLayout.LayoutParams(-1,dp(activity,82));waveLp.topMargin=dp(activity,6);root.addView(waveform,waveLp);
        LinearLayout timeRow=new LinearLayout(activity);timeRow.setGravity(Gravity.CENTER_VERTICAL);
        TextView elapsed=new TextView(activity);elapsed.setText("00:00");elapsed.setTextColor(0xFFE8EFE9);elapsed.setTextSize(12);
        TextView total=new TextView(activity);total.setText("--:--");total.setTextColor(0xFF9EAEA3);total.setTextSize(12);
        timeRow.addView(elapsed,new LinearLayout.LayoutParams(0,-2,1));timeRow.addView(total);root.addView(timeRow);
        LinearLayout controls=new LinearLayout(activity);controls.setGravity(Gravity.CENTER);controls.setPadding(0,dp(activity,12),0,dp(activity,4));
        Button back=button(activity,"−10 秒");Button play=button(activity,"暂停");Button forward=button(activity,"+10 秒");
        controls.addView(back,new LinearLayout.LayoutParams(0,dp(activity,44),1));controls.addView(play,new LinearLayout.LayoutParams(0,dp(activity,44),1));controls.addView(forward,new LinearLayout.LayoutParams(0,dp(activity,44),1));root.addView(controls);
        Button export=button(activity,"导出 MP3 · 64 kbps");LinearLayout.LayoutParams expLp=new LinearLayout.LayoutParams(-1,dp(activity,48));expLp.topMargin=dp(activity,8);root.addView(export,expLp);
        TextView hint=new TextView(activity);hint.setText("试听直接播放本机无损源文件；只有导出时才进行 MP3 压缩。");hint.setTextColor(0xFF9EAEA3);hint.setTextSize(10);hint.setPadding(0,dp(activity,8),0,0);root.addView(hint);
        dialog.setContentView(root);dialog.setCancelable(true);
        if(dialog.getWindow()!=null){dialog.getWindow().setBackgroundDrawableResource(android.R.color.transparent);dialog.getWindow().setLayout(-1,-2);}
        Runnable update=new Runnable(){@Override public void run(){
            if(released[0])return;
            if(prepared[0]&&playing[0]){
                int pos=player.getCurrentPosition();elapsed.setText(format(pos));waveform.setProgress(duration[0]>0?pos/(float)duration[0]:0);
                handler.postDelayed(this,100);
            }
        }};
        Runnable release=()->{if(released[0])return;released[0]=true;handler.removeCallbacks(update);try{if(player.isPlaying())player.stop();}catch(Exception ignored){}player.release();worker.shutdownNow();};
        dialog.setOnDismissListener(d->release.run());
        waveform.setOnSeekListener(fraction->{if(prepared[0]){int pos=(int)(duration[0]*fraction);player.seekTo(pos);elapsed.setText(format(pos));waveform.setProgress(fraction);}});
        back.setOnClickListener(v->{if(prepared[0])player.seekTo(Math.max(0,player.getCurrentPosition()-10000));});
        forward.setOnClickListener(v->{if(prepared[0])player.seekTo(Math.min(duration[0],player.getCurrentPosition()+10000));});
        play.setEnabled(false);
        play.setOnClickListener(v->{if(!prepared[0])return;if(player.isPlaying()){player.pause();playing[0]=false;play.setText("播放");}else{player.start();playing[0]=true;play.setText("暂停");handler.removeCallbacks(update);handler.post(update);}});
        export.setOnClickListener(v->{if(exportListener!=null)exportListener.onExport(file);dialog.dismiss();});
        try{
            player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            player.setDataSource(file.getAbsolutePath());
            player.setOnPreparedListener(mp->{
                if(released[0])return;prepared[0]=true;duration[0]=mp.getDuration();total.setText(format(duration[0]));loading.setVisibility(View.GONE);status.setText("正在播放 · 可拖动波形定位");play.setEnabled(true);
                mp.start();playing[0]=true;handler.post(update);
            });
            player.setOnCompletionListener(mp->{playing[0]=false;play.setText("重播");waveform.setProgress(1);elapsed.setText(format(duration[0]));});
            player.setOnErrorListener((mp,what,extra)->{status.setText("音频无法播放，请检查片段文件");loading.setVisibility(View.GONE);return true;});
            dialog.show();
            if(dialog.getWindow()!=null)dialog.getWindow().setLayout(-1,-2);
            player.prepareAsync();
            worker.execute(()->{try{float[] peaks=readPeaks(file,220);activity.runOnUiThread(()->{if(!released[0])waveform.setPeaks(peaks);});}catch(Exception ignored){}});
        }catch(Exception e){status.setText("无法打开音频："+e.getMessage());loading.setVisibility(View.GONE);dialog.show();}
    }
    private static float[] readPeaks(File f,int count)throws Exception{
        try(RandomAccessFile r=new RandomAccessFile(f,"r")){
            if(r.length()<44)throw new IllegalArgumentException("WAV too short");
            r.seek(40);long bytes=readIntLE(r);long samples=Math.max(0,Math.min((r.length()-44)/2,bytes/2));
            float[] peaks=new float[count];if(samples==0)return peaks;long bucket=Math.max(1,(samples+count-1)/count);r.seek(44);
            for(int i=0;i<count&&i*bucket<samples;i++){long max=0;long end=Math.min(samples,(i+1)*bucket);
                for(long j=i*bucket;j<end;j++){int lo=r.read(),hi=r.read();if(hi<0)break;short v=(short)(lo|(hi<<8));max=Math.max(max,Math.abs((long)v));}
                peaks[i]=max/32768f;
            }return peaks;
        }
    }
    private static long readIntLE(RandomAccessFile r)throws Exception{long a=r.read(),b=r.read(),c=r.read(),d=r.read();return a|(b<<8)|(c<<16)|(d<<24);}
    private static Button button(Activity a,String label){Button b=new Button(a);b.setText(label);b.setTextColor(0xFFE8EFE9);b.setTextSize(12);b.setAllCaps(false);b.setMinHeight(dp(a,44));b.setBackground(background(0xFF294438,dp(a,12)));return b;}
    private static GradientDrawable background(int color,int radius){GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(radius);return d;}
    private static int dp(Activity a,int v){return (int)(v*a.getResources().getDisplayMetrics().density+0.5f);}
    private static String format(int ms){int sec=Math.max(0,ms/1000);return String.format(java.util.Locale.getDefault(),"%02d:%02d",sec/60,sec%60);}
}
