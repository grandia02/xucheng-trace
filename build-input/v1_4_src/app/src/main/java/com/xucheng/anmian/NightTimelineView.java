package com.xucheng.anmian;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.view.View;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/** One shared night axis for acoustic candidates and capture gaps. */
public final class NightTimelineView extends View {
    private final SessionData session;
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final float density;
    public NightTimelineView(Context c,SessionData data){super(c);session=data;density=getResources().getDisplayMetrics().density;
        setContentDescription("整夜事件时间轴，从"+data.startLabel()+"到"+data.endLabel()+"；绿色为鼾声样声响候选，金色为声音活动下降候选，红色为采集缺口。");}
    private float d(float v){return v*density;}
    private float x(long t,float left,float right){long span=Math.max(1,session.endMs-session.startMs);return left+(right-left)*Math.max(0,Math.min(1,(t-session.startMs)/(float)span));}
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);float w=getWidth(),h=getHeight(),left=d(14),right=w-d(14),trackY=d(35);
        p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(d(2));p.setColor(0xFF40584B);c.drawLine(left,trackY,right,trackY,p);
        p.setStyle(Paint.Style.FILL);
        for(SessionData.Event e:session.events){
            float x1=x(e.startMs,left,right),x2=Math.max(x1+d(3),x(e.endMs,left,right));
            p.setColor(e.type.contains("鼾声样")?0xFF8FBE9A:0xFFD7B985);
            c.drawRoundRect(new RectF(x1,trackY-d(7),Math.min(right,x2),trackY+d(7)),d(4),d(4),p);
        }
        p.setColor(0xFFE18B78);
        for(SessionData.Gap g:session.gaps){
            float gx1=x(g.detectedAtMs-g.durationMs,left,right),gx2=x(g.detectedAtMs,left,right);
            if(gx2-gx1<d(3))gx2=gx1+d(3);
            c.drawRoundRect(new RectF(gx1,trackY-d(13),Math.min(right,gx2),trackY+d(13)),d(2),d(2),p);
        }
        p.setTextSize(d(10));p.setColor(0xFF9EAEA3);
        SimpleDateFormat fmt=new SimpleDateFormat("HH:mm",Locale.getDefault());fmt.setTimeZone(TimeZone.getTimeZone(session.timeZoneId));long span=Math.max(1,session.endMs-session.startMs);
        for(int i=0;i<5;i++){float px=left+(right-left)*i/4f;String label=fmt.format(new Date(session.startMs+span*i/4));
            float tw=p.measureText(label);c.drawText(label,Math.max(left,Math.min(right-tw,px-tw/2)),h-d(7),p);}
        p.setTextSize(d(9));p.setColor(0xFF8FBE9A);c.drawCircle(left,d(67),d(3),p);c.drawText("鼾声样",left+d(9),d(70),p);
        p.setColor(0xFFD7B985);c.drawCircle(left+d(84),d(67),d(3),p);c.drawText("声音下降",left+d(93),d(70),p);
        p.setColor(0xFFE18B78);c.drawCircle(left+d(184),d(67),d(3),p);c.drawText("采集缺口",left+d(193),d(70),p);
    }
}
