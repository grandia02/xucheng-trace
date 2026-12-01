package com.xucheng.anmian;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.Locale;

/** Optional dim in-app monitor surface. Android's real lock screen remains system-owned. */
public final class NightMonitorActivity extends Activity {
    private final Handler handler=new Handler(Looper.getMainLooper());
    private TextView status,duration,events,level;
    private NightPulseView pulse;
    private final Runnable refresh=new Runnable(){@Override public void run(){
        if(isFinishing())return;
        boolean active=MonitorService.running;
        if(pulse!=null)pulse.setActive(active);
        status.setText(active?"正在安静监测":"监测已停止");
        duration.setText(format(MonitorService.elapsedSeconds));
        events.setText(String.valueOf(MonitorService.eventCount));
        level.setText(MonitorService.lastDbfs>-119?String.format(Locale.getDefault(),"%.1f dBFS",MonitorService.lastDbfs):"信号准备中");
        handler.postDelayed(this,1000);
    }};
    @Override protected void onCreate(Bundle state){super.onCreate(state);
        getWindow().setStatusBarColor(0xFF07120E);getWindow().setNavigationBarColor(0xFF07120E);
        LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setGravity(Gravity.CENTER_HORIZONTAL);root.setPadding(dp(28),dp(34),dp(28),dp(28));root.setBackgroundColor(0xFF07120E);
        TextView brand=new TextView(this);brand.setText("序程 · 安眠");brand.setTextColor(0xFF9EAEA3);brand.setTextSize(13);root.addView(brand);
        pulse=new NightPulseView(this);LinearLayout.LayoutParams pulseLp=new LinearLayout.LayoutParams(dp(190),dp(190));pulseLp.topMargin=dp(34);root.addView(pulse,pulseLp);
        status=new TextView(this);status.setTextColor(0xFFE8EFE9);status.setTextSize(22);status.setTypeface(null,1);status.setGravity(Gravity.CENTER);LinearLayout.LayoutParams st=new LinearLayout.LayoutParams(-1,-2);st.topMargin=dp(18);root.addView(status,st);
        duration=new TextView(this);duration.setTextColor(0xFF9CC5A7);duration.setTextSize(34);duration.setGravity(Gravity.CENTER);LinearLayout.LayoutParams du=new LinearLayout.LayoutParams(-1,-2);du.topMargin=dp(12);root.addView(duration,du);
        LinearLayout stats=new LinearLayout(this);stats.setGravity(Gravity.CENTER);stats.setPadding(0,dp(20),0,dp(24));
        events=stat("候选事件",stats);level=stat("当前声级",stats);root.addView(stats);
        TextView hint=new TextView(this);hint.setText("屏幕关闭后，后台监测仍会继续。系统通知可随时结束监测。");hint.setTextColor(0xFF84978B);hint.setTextSize(11);hint.setGravity(Gravity.CENTER);root.addView(hint);
        View spacer=new View(this);root.addView(spacer,new LinearLayout.LayoutParams(1,0,1));
        Button back=button("继续查看监测",false);root.addView(back,new LinearLayout.LayoutParams(-1,dp(48)));back.setOnClickListener(v->{startActivity(new Intent(this,MainActivity.class));finish();});
        Button stop=button("结束监测并保存",true);LinearLayout.LayoutParams stopLp=new LinearLayout.LayoutParams(-1,dp(50));stopLp.topMargin=dp(10);root.addView(stop,stopLp);
        stop.setOnClickListener(v->{startService(new Intent(this,MonitorService.class).setAction(MonitorService.ACTION_STOP));status.setText("正在安全结束并保存…");stop.setEnabled(false);});
        setContentView(root);
    }
    private TextView stat(String label,LinearLayout parent){LinearLayout box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);box.setGravity(Gravity.CENTER);TextView value=new TextView(this);value.setText("--");value.setTextColor(0xFFE8EFE9);value.setTextSize(18);box.addView(value);TextView caption=new TextView(this);caption.setText(label);caption.setTextColor(0xFF84978B);caption.setTextSize(10);box.addView(caption);LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1);parent.addView(box,lp);return value;}
    private Button button(String text,boolean primary){Button b=new Button(this);b.setText(text);b.setAllCaps(false);b.setTextColor(primary?0xFF0D2018:0xFFE8EFE9);b.setTextSize(14);b.setBackground(bg(primary?0xFF9CC5A7:0xFF233A2F));return b;}
    private GradientDrawable bg(int color){GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(14));return d;}
    private int dp(int v){return (int)(v*getResources().getDisplayMetrics().density+0.5f);}
    private String format(long s){return String.format(Locale.getDefault(),"%d:%02d:%02d",s/3600,(s%3600)/60,s%60);}
    @Override protected void onResume(){super.onResume();if(pulse!=null)pulse.setActive(MonitorService.running);handler.post(refresh);}
    @Override protected void onPause(){handler.removeCallbacks(refresh);if(pulse!=null)pulse.setActive(false);super.onPause();}
}
