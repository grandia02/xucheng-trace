from pathlib import Path
p = Path('app/src/main/java/com/xucheng/anmian/MainActivity.java')
s = p.read_text(encoding='utf-8')

for anchor, addition in [
    ('import android.graphics.Color;\n', 'import android.graphics.Color;\nimport android.graphics.Insets;\n'),
    ('import android.os.Looper;\n', 'import android.os.Looper;\nimport android.text.Layout;\nimport android.text.TextUtils;\n'),
    ('import android.view.View;\n', 'import android.view.View;\nimport android.view.WindowInsets;\n'),
]:
    if addition.strip() not in s:
        assert anchor in s, f'missing import anchor: {anchor!r}'
        s = s.replace(anchor, addition, 1)

old = '''        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        if (Build.VERSION.SDK_INT >= 29) getWindow().setNavigationBarContrastEnforced(false);
'''
new = '''        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        if (Build.VERSION.SDK_INT >= 29) {
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
        }
'''
assert old in s
s = s.replace(old, new, 1)

start = s.index('    private void buildUi() {')
end = s.index('\n    private void renderPage(int page) {', start)
new_method = '''    private void buildUi() {
        LinearLayout shell = new LinearLayout(this);
        shell.setOrientation(LinearLayout.VERTICAL);
        shell.setBackgroundColor(BG);
        shell.setClipChildren(false);
        shell.setClipToPadding(false);
        shell.setOnApplyWindowInsetsListener((v, insets) -> {
            int left, top, right, bottom;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                left = bars.left; top = bars.top; right = bars.right; bottom = bars.bottom;
            } else {
                left = insets.getSystemWindowInsetLeft(); top = insets.getSystemWindowInsetTop();
                right = insets.getSystemWindowInsetRight(); bottom = insets.getSystemWindowInsetBottom();
            }
            v.setPadding(left, top, right, bottom);
            return insets;
        });

        pageHost = new FrameLayout(this);
        pageHost.setClipToPadding(false);
        shell.addView(pageHost, new LinearLayout.LayoutParams(-1, 0, 1));

        View divider = new View(this);
        divider.setBackgroundColor(Color.rgb(42, 63, 53));
        shell.addView(divider, new LinearLayout.LayoutParams(-1, dp(1)));

        bottomNav = new LinearLayout(this);
        bottomNav.setOrientation(LinearLayout.HORIZONTAL);
        bottomNav.setGravity(Gravity.CENTER);
        bottomNav.setBackgroundColor(Color.rgb(16, 35, 29));
        bottomNav.setPadding(dp(7), dp(5), dp(7), dp(5));
        bottomNav.setClipChildren(false);
        bottomNav.setClipToPadding(false);
        shell.addView(bottomNav, new LinearLayout.LayoutParams(-1, dp(70)));

        setContentView(shell);
        shell.requestApplyInsets();
        renderPage(0);
    }
'''
s = s[:start] + new_method + s[end:]

start = s.index('    private void updateBottomNav() {')
end = s.index('\n    private void buildTrendsPage() {', start)
new_nav = '''    private void updateBottomNav() {
        bottomNav.removeAllViews();
        String[] labels = {"今晚", "分析", "记录", "设置"};
        for (int i = 0; i < labels.length; i++) {
            final int target = i;
            boolean selected = currentPage == i;
            LinearLayout item = new LinearLayout(this);
            item.setOrientation(LinearLayout.VERTICAL);
            item.setGravity(Gravity.CENTER);
            item.setPadding(dp(2), dp(3), dp(2), dp(3));
            item.setMinimumHeight(dp(58));
            item.setClickable(true);
            item.setFocusable(true);
            item.setContentDescription(labels[i]);
            if (selected) {
                GradientDrawable active = new GradientDrawable();
                active.setColor(Color.rgb(31, 58, 46));
                active.setCornerRadius(dp(13));
                item.setBackground(active);
            } else {
                item.setBackgroundResource(android.R.color.transparent);
            }

            NavIconView icon = new NavIconView(i, selected);
            item.addView(icon, new LinearLayout.LayoutParams(-1, dp(24)));

            TextView label = new TextView(this);
            label.setText(labels[i]);
            label.setTextSize(11);
            label.setTextColor(selected ? GREEN : MUTED);
            label.setTypeface(Typeface.DEFAULT, selected ? Typeface.BOLD : Typeface.NORMAL);
            label.setGravity(Gravity.CENTER);
            label.setIncludeFontPadding(false);
            label.setSingleLine(true);
            label.setMaxLines(1);
            label.setEllipsize(TextUtils.TruncateAt.END);
            label.setPadding(0, dp(3), 0, 0);
            item.addView(label, new LinearLayout.LayoutParams(-1, -2));

            item.setOnClickListener(v -> renderPage(target));
            LinearLayout.LayoutParams itemLp = new LinearLayout.LayoutParams(0, -1, 1f);
            itemLp.leftMargin = dp(2);
            itemLp.rightMargin = dp(2);
            bottomNav.addView(item, itemLp);
        }
    }

    private final class NavIconView extends View {
        private final int kind;
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final int color;

        NavIconView(int kind, boolean selected) {
            super(MainActivity.this);
            this.kind = kind;
            this.color = selected ? GREEN : MUTED;
            setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        }

        @Override protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            float cx = getWidth() / 2f, cy = getHeight() / 2f;
            float u = getResources().getDisplayMetrics().density;
            paint.setColor(color);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(1.8f * u);
            paint.setStrokeCap(Paint.Cap.ROUND);
            paint.setStrokeJoin(Paint.Join.ROUND);
            Path path = new Path();
            switch (kind) {
                case 0:
                    path.moveTo(cx - 8*u, cy); path.lineTo(cx, cy - 7*u); path.lineTo(cx + 8*u, cy);
                    path.moveTo(cx - 6*u, cy - 1*u); path.lineTo(cx - 6*u, cy + 8*u);
                    path.lineTo(cx + 6*u, cy + 8*u); path.lineTo(cx + 6*u, cy - 1*u);
                    canvas.drawPath(path, paint);
                    canvas.drawLine(cx - 1.5f*u, cy + 8*u, cx - 1.5f*u, cy + 2*u, paint);
                    canvas.drawLine(cx + 1.5f*u, cy + 8*u, cx + 1.5f*u, cy + 2*u, paint);
                    break;
                case 1:
                    path.moveTo(cx - 9*u, cy + 1*u);
                    path.cubicTo(cx - 6*u, cy - 7*u, cx - 3*u, cy + 8*u, cx, cy);
                    path.cubicTo(cx + 3*u, cy - 8*u, cx + 6*u, cy + 7*u, cx + 9*u, cy - 1*u);
                    canvas.drawPath(path, paint);
                    break;
                case 2:
                    canvas.drawRoundRect(cx - 7*u, cy - 9*u, cx + 7*u, cy + 9*u, 2.5f*u, 2.5f*u, paint);
                    canvas.drawLine(cx - 3*u, cy - 4*u, cx + 3*u, cy - 4*u, paint);
                    canvas.drawLine(cx - 3*u, cy, cx + 3*u, cy, paint);
                    canvas.drawLine(cx - 3*u, cy + 4*u, cx + 3*u, cy + 4*u, paint);
                    break;
                default:
                    canvas.drawCircle(cx, cy, 6.5f*u, paint);
                    canvas.drawCircle(cx, cy, 2.4f*u, paint);
                    for (int a = 0; a < 8; a++) {
                        double angle = Math.PI * a / 4.0;
                        float x1 = cx + (float)Math.cos(angle) * 8*u;
                        float y1 = cy + (float)Math.sin(angle) * 8*u;
                        float x2 = cx + (float)Math.cos(angle) * 9.5f*u;
                        float y2 = cy + (float)Math.sin(angle) * 9.5f*u;
                        canvas.drawLine(x1, y1, x2, y2, paint);
                    }
                    break;
            }
        }
    }
'''
s = s[:start] + new_nav + s[end:]

old = '''    private TextView text(String s, float size, int color, boolean bold) {
        TextView t = new TextView(this); t.setText(s); t.setTextSize(size); t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        t.setLineSpacing(dp(2), 1.0f);
        t.setPadding(0, dp(3), 0, dp(5));
        return t;
    }
'''
new = '''    private TextView text(String s, float size, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(size);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        t.setIncludeFontPadding(false);
        if (Build.VERSION.SDK_INT >= 23) {
            t.setBreakStrategy(Layout.BREAK_STRATEGY_HIGH_QUALITY);
            t.setHyphenationFrequency(Layout.HYPHENATION_FREQUENCY_NONE);
        }
        t.setLineSpacing(dp(3), 1.06f);
        t.setGravity(Gravity.START);
        t.setPadding(0, dp(4), 0, dp(6));
        t.setLayoutParams(new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT));
        return t;
    }
'''
assert old in s
s = s.replace(old, new, 1)

s = s.replace('''        TextView t = text(label, 10, color, true);
        t.setPadding(dp(10), dp(6), dp(10), dp(6));
''', '''        TextView t = text(label, 10, color, true);
        t.setLayoutParams(new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT));
        t.setSingleLine(true);
        t.setIncludeFontPadding(false);
        t.setPadding(dp(10), dp(7), dp(10), dp(7));
''', 1)

old = '''        Button b = new Button(this); b.setText(label); b.setAllCaps(false); b.setTextSize(14);
        b.setTextColor(primary ? Color.rgb(10, 31, 23) : TEXT);
        b.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        GradientDrawable d = new GradientDrawable();
        d.setColor(primary ? GREEN : Color.rgb(43, 69, 57)); d.setCornerRadius(dp(12));
        b.setBackground(d); b.setPadding(dp(14), dp(8), dp(14), dp(8));
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, dp(48));
        p.topMargin = dp(5); p.bottomMargin = dp(5); b.setLayoutParams(p);
        return b;
'''
new = '''        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(14);
        b.setTextColor(primary ? Color.rgb(10, 31, 23) : TEXT);
        b.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        b.setGravity(Gravity.CENTER);
        b.setIncludeFontPadding(false);
        b.setMaxLines(2);
        b.setEllipsize(TextUtils.TruncateAt.END);
        GradientDrawable d = new GradientDrawable();
        d.setColor(primary ? GREEN : Color.rgb(43, 69, 57));
        d.setCornerRadius(dp(12));
        b.setBackground(d);
        b.setPadding(dp(14), dp(11), dp(14), dp(11));
        b.setMinHeight(dp(48));
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
        p.topMargin = dp(5);
        p.bottomMargin = dp(5);
        b.setLayoutParams(p);
        return b;
'''
assert old in s
s = s.replace(old, new, 1)

s = s.replace('''        TextView name = text("序程 · 安眠", 24, TEXT, true);
        name.setPadding(0, 0, 0, 0);
''', '''        TextView name = text("序程 · 安眠", 24, TEXT, true);
        name.setSingleLine(true);
        name.setEllipsize(TextUtils.TruncateAt.END);
        name.setPadding(0, 0, 0, 0);
''', 1)

p.write_text(s, encoding='utf-8')

# Release identity for this layout correction.
g = Path('app/build.gradle.kts')
gs = g.read_text(encoding='utf-8')
gs = gs.replace('applicationId = "com.xucheng.anmian"', 'applicationId = "com.xucheng.anmian.v13"')
gs = gs.replace('versionCode = 120', 'versionCode = 131')
gs = gs.replace('versionName = "1.2.0"', 'versionName = "1.3.1"')
g.write_text(gs, encoding='utf-8')
strings = Path('app/src/main/res/values/strings.xml')
ss = strings.read_text(encoding='utf-8').replace('序程·安眠</string>', '序程·安眠 1.3</string>')
strings.write_text(ss, encoding='utf-8')
s = p.read_text(encoding='utf-8')
s = s.replace('V1.2.0', 'V1.3.1').replace('版本 1.2.0', '版本 1.3.1')
p.write_text(s, encoding='utf-8')
print('UI polish V1.3.1 side-by-side build applied')
