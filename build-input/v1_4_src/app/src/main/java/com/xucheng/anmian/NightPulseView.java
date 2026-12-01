package com.xucheng.anmian;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.View;
import android.view.animation.AccelerateDecelerateInterpolator;

/** Low-amplitude breathing pulse used only on the optional in-app night screen. */
public final class NightPulseView extends View {
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private ValueAnimator animator;
    private float phase;
    private boolean active=true;
    public NightPulseView(Context c){super(c);setContentDescription("夜间监测状态动画");}
    public void setActive(boolean value){active=value;if(!active)stopPulse();else if(isAttachedToWindow())startPulse();invalidate();}
    private void startPulse(){if(animator!=null||!active)return;animator=ValueAnimator.ofFloat(0f,1f);animator.setDuration(3600);animator.setRepeatCount(ValueAnimator.INFINITE);animator.setInterpolator(new AccelerateDecelerateInterpolator());animator.addUpdateListener(a->{phase=(float)a.getAnimatedValue();invalidate();});animator.start();}
    private void stopPulse(){if(animator!=null){animator.cancel();animator=null;}phase=0f;}
    @Override protected void onAttachedToWindow(){super.onAttachedToWindow();startPulse();}
    @Override protected void onDetachedFromWindow(){stopPulse();super.onDetachedFromWindow();}
    @Override protected void onDraw(Canvas c){super.onDraw(c);float cx=getWidth()/2f,cy=getHeight()/2f;float base=Math.min(getWidth(),getHeight())*.22f;
        for(int i=2;i>=0;i--){float r=base*(1+i*.72f)+phase*base*.16f;int alpha= i==0?190:(int)(42*(1-phase));p.setColor((alpha<<24)|0x79B58F);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(Math.max(1,base*.025f));c.drawCircle(cx,cy,r,p);}
        p.setStyle(Paint.Style.FILL);p.setColor(0xFF9CC5A7);c.drawCircle(cx,cy,base*.72f,p);
        p.setColor(0xFF173126);p.setTextAlign(Paint.Align.CENTER);p.setTextSize(base*.43f);c.drawText("安",cx,cy+base*.15f,p);
    }
}
