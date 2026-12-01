package com.xucheng.anmian;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.view.View;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/** One integrated night overview: event markers and acoustic curve share the exact same time axis. */
public final class NightOverviewView extends View {
    private final SessionData session;
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final float density;
    public NightOverviewView(Context c,SessionData data){
        super(c);session=data;density=getResources().getDisplayMetrics().density;
        setContentDescription("整夜总览。事件标记与声音强度曲线共用从"+data.startLabel()+"到"+data.endLabel()+"的时间轴，红色区段代表采集缺口。");
    }
    private float d(float v){return v*density;}
    private float x(long t,float left,float right){
        long span=Math.max(1,session.endMs-session.startMs);
        return left+(right-left)*Math.max(0,Math.min(1,(t-session.startMs)/(float)span));
    }
    private float y(float value,float top,float bottom){
        float v=Math.max(-90,Math.min(0,value));
        return bottom-((v+90)/90f)*(bottom-top);
    }
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);
        float w=getWidth(),h=getHeight(),left=d(43),right=w-d(12);
        float eventY=d(43),chartTop=d(88),chartBottom=h-d(43);
        p.setTextSize(d(10));p.setColor(0xFF9EAEA3);p.setStyle(Paint.Style.FILL);
        c.drawText("事件",d(7),eventY+d(3),p);
        c.drawText("声级",d(7),chartTop+d(4),p);
        p.setColor(0xFF40584B);p.setStrokeWidth(d(2));c.drawLine(left,eventY,right,eventY,p);

        for(SessionData.Event e:session.events){
            float x1=x(e.startMs,left,right),x2=Math.max(x1+d(3),x(e.endMs,left,right));
            p.setColor(e.type.contains("鼾声样")?0xFF8FBE9A:0xFFD7B985);
            c.drawRoundRect(new RectF(x1,eventY-d(7),Math.min(right,x2),eventY+d(7)),d(4),d(4),p);
        }
        p.setColor(0xFFE18B78);
        for(SessionData.Gap g:session.gaps){
            float x1=x(g.detectedAtMs-g.durationMs,left,right),x2=x(g.detectedAtMs,left,right);
            if(x2-x1<d(3))x2=x1+d(3);
            c.drawRoundRect(new RectF(x1,eventY-d(12),Math.min(right,x2),eventY+d(12)),d(2),d(2),p);
        }

        p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(d(1));p.setColor(0x334B6558);
        for(int i=0;i<4;i++){float gy=chartTop+(chartBottom-chartTop)*i/3f;c.drawLine(left,gy,right,gy,p);}
        p.setStyle(Paint.Style.FILL);p.setTextSize(d(9));p.setColor(0xFF9EAEA3);
        String[] yl={"0","-30","-60","-90"};
        for(int i=0;i<4;i++){float gy=chartTop+(chartBottom-chartTop)*i/3f;c.drawText(yl[i],d(9),gy+d(3),p);}
        if(session.metrics.isEmpty()){
            p.setTextSize(d(11));c.drawText("暂无可绘制的声音强度数据",left+d(4),chartTop+(chartBottom-chartTop)/2,p);
        }else{
            SessionData.Bucket[] buckets=session.buckets(Math.min(480,Math.max(120,getWidth()/2)));
            Path line=new Path();boolean open=false;
            for(int i=0;i<buckets.length;i++){
                SessionData.Bucket b=buckets[i];float px=left+(right-left)*i/(float)Math.max(1,buckets.length-1);
                if(b==null){open=false;continue;}
                float y1=y(b.maximum,chartTop,chartBottom),y2=y(b.minimum,chartTop,chartBottom),ym=y(b.average,chartTop,chartBottom);
                p.setColor(0x887FB293);p.setStrokeWidth(d(1.2f));c.drawLine(px,y1,px,y2,p);
                if(!open){line.moveTo(px,ym);open=true;}else line.lineTo(px,ym);
            }
            p.setColor(0xFF9CC5A7);p.setStrokeWidth(d(2));p.setStyle(Paint.Style.STROKE);c.drawPath(line,p);p.setStyle(Paint.Style.FILL);
        }

        p.setTextSize(d(9));p.setColor(0xFF9EAEA3);
        SimpleDateFormat fmt=new SimpleDateFormat("HH:mm",Locale.getDefault());fmt.setTimeZone(TimeZone.getTimeZone(session.timeZoneId));
        long span=Math.max(1,session.endMs-session.startMs);
        for(int i=0;i<5;i++){
            long time=session.startMs+span*i/4;String label=fmt.format(new Date(time));
            float px=left+(right-left)*i/4f,tw=p.measureText(label);
            c.drawText(label,Math.max(left,Math.min(right-tw,px-tw/2)),h-d(17),p);
        }
        float legendY=h-d(2);
        p.setColor(0xFF8FBE9A);c.drawCircle(left+d(2),legendY-d(2),d(3),p);p.setTextSize(d(9));c.drawText("鼾声样",left+d(10),legendY+ d(1),p);
        p.setColor(0xFFD7B985);c.drawCircle(left+d(84),legendY-d(2),d(3),p);c.drawText("声音下降",left+d(92),legendY+d(1),p);
        p.setColor(0xFFE18B78);c.drawCircle(left+d(174),legendY-d(2),d(3),p);c.drawText("采集缺口",left+d(182),legendY+d(1),p);
    }
}
