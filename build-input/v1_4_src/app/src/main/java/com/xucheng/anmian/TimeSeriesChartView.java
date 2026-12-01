package com.xucheng.anmian;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.view.View;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/** Full-session sound curve. X positions are proportional to real session timestamps, not sample indexes. */
public final class TimeSeriesChartView extends View {
    private final SessionData session;
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final float density;
    public TimeSeriesChartView(Context c,SessionData data){super(c);session=data;density=getResources().getDisplayMetrics().density;setContentDescription("整夜声级曲线，横轴从"+data.startLabel()+"到"+data.endLabel()+"，空白表示没有采集数据。");}
    private float d(float v){return v*density;}
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);float w=getWidth(),h=getHeight();
        float left=d(43),right=w-d(12),top=d(16),bottom=h-d(38);
        p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(d(1));p.setColor(0x334B6558);
        for(int i=0;i<4;i++){float y=top+(bottom-top)*i/3f;c.drawLine(left,y,right,y,p);}
        p.setStyle(Paint.Style.FILL);p.setTextSize(d(10));p.setColor(0xFF9EAEA3);
        String[] yLabels={"0","-30","-60","-90"};
        for(int i=0;i<4;i++){float y=top+(bottom-top)*i/3f;c.drawText(yLabels[i],d(7),y+d(3),p);}
        if(session.metrics.isEmpty()){p.setTextSize(d(12));c.drawText("暂无可绘制的声级数据",left,top+(bottom-top)/2,p);return;}
        SessionData.Bucket[] buckets=session.buckets(Math.min(480,Math.max(120,getWidth()/2)));
        Path average=new Path();boolean open=false;
        for(int i=0;i<buckets.length;i++){
            SessionData.Bucket b=buckets[i];float x=left+(right-left)*(i/(float)Math.max(1,buckets.length-1));
            if(b==null){open=false;continue;}
            float yMin=map(b.maximum,top,bottom),yMax=map(b.minimum,top,bottom),yAvg=map(b.average,top,bottom);
            p.setColor(0x887FB293);p.setStrokeWidth(d(1.3f));c.drawLine(x,yMin,x,yMax,p);
            if(!open){average.moveTo(x,yAvg);open=true;}else average.lineTo(x,yAvg);
        }
        p.setColor(0xFF9CC5A7);p.setStrokeWidth(d(2));p.setStyle(Paint.Style.STROKE);c.drawPath(average,p);p.setStyle(Paint.Style.FILL);
        p.setTextSize(d(10));p.setColor(0xFF9EAEA3);
        SimpleDateFormat fmt=new SimpleDateFormat("HH:mm",Locale.getDefault());fmt.setTimeZone(TimeZone.getTimeZone(session.timeZoneId));
        long span=Math.max(1,session.endMs-session.startMs);
        for(int i=0;i<5;i++){
            long t=session.startMs+(span*i/4);String label=fmt.format(new Date(t));
            float x=left+(right-left)*(i/4f);float tw=p.measureText(label);
            float drawX=Math.max(left,Math.min(right-tw,x-tw/2));
            c.drawText(label,drawX,bottom+d(23),p);
        }
        p.setTextSize(d(9));p.setColor(0xFF7FB293);c.drawText("dBFS",d(7),top-d(5),p);
    }
    private float map(float value,float top,float bottom){float v=Math.max(-90,Math.min(0,value));return bottom-((v+90)/90f)*(bottom-top);}
}
