package com.xucheng.anmian;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.MotionEvent;
import android.view.View;

/** Cached amplitude envelope with direct seek interaction. */
public final class WaveformView extends View {
    public interface OnSeekListener{void onSeek(float fraction);}
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private float[] peaks=new float[0];
    private float progress;
    private OnSeekListener listener;
    private final float density;
    public WaveformView(Context c){super(c);density=getResources().getDisplayMetrics().density;setMinimumHeight(dp(74));setContentDescription("音频波形，可拖动调整播放位置");}
    private int dp(int v){return (int)(v*density+0.5f);}
    public void setPeaks(float[] values){peaks=values==null?new float[0]:values;invalidate();}
    public void setProgress(float value){progress=Math.max(0,Math.min(1,value));invalidate();}
    public void setOnSeekListener(OnSeekListener l){listener=l;}
    private float fraction(float x){return Math.max(0,Math.min(1,x/Math.max(1,getWidth())));}
    @Override public boolean onTouchEvent(MotionEvent e){
        if(e.getAction()==MotionEvent.ACTION_DOWN||e.getAction()==MotionEvent.ACTION_MOVE){if(listener!=null)listener.onSeek(fraction(e.getX()));return true;}
        if(e.getAction()==MotionEvent.ACTION_UP){if(listener!=null)listener.onSeek(fraction(e.getX()));performClick();return true;}
        return true;
    }
    @Override public boolean performClick(){super.performClick();return true;}
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);float w=getWidth(),h=getHeight(),mid=h/2f;
        if(peaks.length==0){p.setColor(0xFF40584B);p.setStrokeWidth(dp(2));c.drawLine(0,mid,w,mid,p);return;}
        float slot=w/peaks.length,bar=Math.max(dp(1),slot*0.52f);
        for(int i=0;i<peaks.length;i++){
            float amp=Math.max(0.06f,Math.min(1,peaks[i]));float bh=Math.max(dp(3),amp*(h-dp(12))*0.88f);
            float x=i*slot+slot/2f;p.setColor(i/(float)peaks.length<=progress?0xFF9CC5A7:0xFF496557);
            c.drawRoundRect(x-bar/2,mid-bh/2,x+bar/2,mid+bh/2,bar/2,bar/2,p);
        }
        p.setColor(0xFFE6EFE7);p.setStrokeWidth(1.5f*density);float px=w*progress;c.drawLine(px,dp(3),px,h-dp(3),p);
    }
}
