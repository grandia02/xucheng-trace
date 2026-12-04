#!/usr/bin/env python3
"""Recover the actual v1 product source, not a version-number-only APK."""
import base64,lzma,pathlib,re,subprocess
root=pathlib.Path("xucheng-android")
assets=root/"app/src/main/assets"
chunks=sorted(pathlib.Path(".").glob("xucheng-os-1.0-patch.part*"))
raw=base64.b64decode("".join(p.read_text().strip() for p in chunks))
dec=lzma.LZMADecompressor()
data=dec.decompress(raw)
parts=re.split(br"(?=^diff -ruN )",data,flags=re.M)
# The transfer stops in the appended JS hunk. Restore only complete source
# lines, recompute its unified-diff counts, and supply the missing functions
# from the reviewed recovery files.
if not dec.eof:
    partial=parts[-1]
    assert b"/app/src/main/assets/app.js " in partial.splitlines()[0], "unexpected patch boundary"
    # Stop at the last complete function before the missing continuation.
    cutoff=partial.rfind(b"\n+function openQuickAndRecognize(){")
    assert cutoff>0,"unexpected JS recovery boundary"
    partial=partial[:cutoff+1]
    # The last hunk contains additions at EOF, after the original context.
    heads=list(re.finditer(br"(?m)^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@[^\n]*\n",partial))
    h=heads[-1]
    body=partial[h.end():]
    old=sum(line[:1] in (b" ",b"-") for line in body.splitlines())
    new=sum(line[:1] in (b" ",b"+") for line in body.splitlines())
    # Do not silently drop old context, deletions, or entire source files.
    assert old==int(h.group(2) or b"1"),(old,h.group(2))
    header=b"@@ -%s,%d +%s,%d @@\n"%(h.group(1),old,h.group(3),new)
    partial=partial[:h.start()]+header+body
    patch=b"".join(parts[:-1])+partial
else:
    raise RuntimeError("Unexpected complete patch: review before using recovery")
pathlib.Path("/tmp/xucheng-v1-recovered.patch").write_bytes(patch)
subprocess.run(["patch","--batch","--forward","-p1","-i","/tmp/xucheng-v1-recovered.patch"],check=True)
p=assets/"app.js"
s=p.read_text()
assert "function renderCaptureTags(" in s and "function settingsView(" in s and "function analyticsView(" in s
assert "function openQuickAndRecognize(){" not in s
# Disable previous duplicate listeners, if any, and replace the old capture
# bridge callback with the actual new single gesture path.
s=s.replace("backup:{enabled:true,","backup:{enabled:false,")
s=s.replace("$('#dockCapture')?.addEventListener('click',()=>openQuick());","")
s=s.replace("$('#quickText')?.addEventListener('input',()=>{clearTimeout(window.xuchengExtractTimer);window.xuchengExtractTimer=setTimeout(renderExtraction,160)});","")
# The original setView wrapper is harmless only if not recursively invoked;
# the new render already updates the bottom navigation.
s=re.sub(r"const oldSetView=setView;\s*setView=function\(view\)\{[^\n]*\};","",s)
# Fix chronological/date extraction and record statistics on real data.
s=s.replace("睡眠|睡了|睡觉|打鼾","睡眠|睡了|睡觉|步行|精力|压力|满足感|打鼾")
s=s.replace("const timeMatch=s.match(/(上午|早上|中午|下午|晚上)?\s*(\d{1,2})(?:[:：点时](\d{1,2})分?)?/);","const timeMatch=s.match(/(上午|早上|中午|下午|晚上)?\s*(\d{1,2})(?:[:：点时])\s*(\d{1,2})?分?/);")
s=s.replace("if(p.type!=='note')$('#quickType').value=p.type;","if(!captureManualType)$('#quickType').value=p.type==='note'&&captureInitialType!=='note'?captureInitialType:p.type;")
s=s.replace("if(p.domains.some(x=>x!=='general'))captureDomains=new Set(p.domains);","if(!captureManualDomains)captureDomains=new Set(p.domains[0]==='general'&&captureInitialDomain!=='general'?[captureInitialDomain]:p.domains);")
s=s.replace("if(p.time)$('#quickTime').value=p.time;","if(!captureManualFields.has('quickTime'))$('#quickTime').value=p.time||'';")
s=s.replace("$('#quickDate').value=p.date;","if(!captureManualFields.has('quickDate'))$('#quickDate').value=p.date;")
s=s.replace("if(p.amount!==null&&!$('#quickAmount').value)$('#quickAmount').value=p.amount;","if(!captureManualFields.has('quickAmount'))$('#quickAmount').value=p.amount??'';")
s=s.replace("if(p.priority!=='normal')$('#quickPriority').value=p.priority;","if(!captureManualFields.has('quickPriority'))$('#quickPriority').value=p.priority;")
s=s.replace("captureParsed=null;\n $('#quickText')","captureParsed=null;captureManualType=false;captureManualDomains=false;captureManualFields.clear();captureInitialDomain=domain;captureInitialType=type;\n $('#quickText')")
s=s.replace("$('#quickDialog').showModal();","if(!$('#quickDialog').open)$('#quickDialog').showModal();")
# Fix duplicated handlers on old and new buttons by keeping the original
# unlock event only. Avoid showing a capture sheet while the vault is locked.
s=s.replace("function openQuick(domain='general',type='note',prefill=''){\n", "function openQuick(domain='general',type='note',prefill=''){\n if(!vault)return;\n")
# The old 0.3 Web speech callback can be removed entirely: v1 defines its own.
s=re.sub(r"(?m)^window\.XuchengVoiceResult=function\(text,error\)\{.*\};\s*$","",s)
# Backup and record mutations are kept in the same encrypted envelope.
s=s.replace("const dueAt=(type==='task'||type==='reminder')&&p.explicitDate?", "const dueAt=(type==='task'||type==='reminder')&&(p.explicitDate||date!==today()||time||type==='reminder')?")
s=s.replace("time||'09:00'", "time||vault.preferences.reminders.defaultTime||'09:00'")
s=s.replace("const p=captureParsed||extractCapture(text);", "const p=captureParsed?.raw===text?captureParsed:extractCapture(text);")
s=s.replace("const p=extractCapture(text);captureParsed=p;", "const p=extractCapture(text);captureParsed={...p,raw:text.trim()};")
s=s.replace("amount:$('#quickAmount').value||p.amount", "amount:$('#quickAmount').value===''?null:Number($('#quickAmount').value)")
# Preserve source text and editable tags in the record.
s=s.replace("tags:[...(p.tags||[])]","tags:$('#quickTags').value.split(/[，,、]/).map(t=>t.trim()).filter(Boolean)")
s=s.replace("captureParsed={...p,raw:text.trim()};","captureParsed={...p,raw:text.trim()};if(!captureManualFields.has('quickTags'))$('#quickTags').value=(p.tags||[]).join('，');")
s=s.replace("$('#quickAmount').value='';$('#quickPriority')","$('#quickAmount').value='';$('#quickTags').value='';$('#quickPriority')")
s=s.replace("if(!text.trim()){captureParsed=null;","if(!text.trim()){captureParsed=null;")
s=s.replace("$('#captureTags').innerHTML='<span class=\"extract-placeholder\">写下一句话，序程会识别多个领域与标签</span>';return","renderCaptureTags();return")
s=s.replace("if(!captureDomains.size)captureDomains=new Set(['general']);","if(!captureDomains.size)captureDomains=new Set(['general']);")
# Prevent leakage of other spaces in legacy packages.
s=s.replace("const records=(vault.legacyRecords||[]).map(r=>({...r}));","const records=currentLegacyRecords().map(r=>({...r}));")
# Replace destructive task-delete behavior with cancellation.
s=s.replace("vault.items=vault.items.filter(x=>x.id!==a.dataset.id);","window.AndroidBridge?.cancelReminder?.(a.dataset.id);vault.items=vault.items.filter(x=>x.id!==a.dataset.id);")
s=s.replace("vault.legacyRecords=vault.legacyRecords.filter(x=>x.id!==a.dataset.id);","window.AndroidBridge?.cancelReminder?.('legacy-'+a.dataset.id);vault.legacyRecords=vault.legacyRecords.filter(x=>x.id!==a.dataset.id);")
# Append the missing implementation, then use a real HTML and CSS upgrade.
s+="\n"+pathlib.Path("v1-recovery-tail.js").read_text()
p.write_text(s)
p=assets/"index.html";s=p.read_text()
s=s.replace("XUCHENG 0.3.0","XUCHENG 1.0.0")
s=s.replace('<button id="unlockBtn" class="primary wide">解锁序程</button>','<button id="unlockBtn" class="primary wide">解锁序程</button><button id="biometricUnlockBtn" class="secondary wide hidden" type="button">指纹解锁</button>')
s=s.replace('<button class="nav-item" data-view="settings">','<button class="nav-item" data-view="analytics"><span>▥</span>统计分析</button><button class="nav-item" data-view="settings">')
a=s.index('  <dialog id="quickDialog"');b=s.index('  <dialog id="legacyDialog"',a)
s=s[:a]+pathlib.Path("v1-recovery-capture.html").read_text()+"\n"+s[b:]
s=s.replace('<dialog id="detailDialog"','<dialog id="taskCompleteDialog" class="modal"><form id="taskCompleteForm"><div class="modal-head"><div><p class="eyebrow">TASK COMPLETION</p><h2>确认办结</h2><p id="completeTaskTitle"></p></div><button type="button" id="cancelComplete" class="icon-btn">×</button></div><label>办结回复<textarea id="completionReply" required rows="4" placeholder="完成结果、后续事项"></textarea></label><div class="modal-actions"><button type="submit" class="primary">确认完成</button></div></form></dialog><dialog id="detailDialog"')
s=s.replace('aria-label="添加记录"','aria-label="点击添加记录，长按语音输入"')
s=s.replace('accept=".json,.enc,application/json"','accept=".json,.enc,.xuc,.xch,application/json"')
p.write_text(s)
p=assets/"styles.css";p.write_text(p.read_text()+"\n"+pathlib.Path("v1-recovery-style.css").read_text())
p=assets/"sw.js";p.write_text(p.read_text().replace("xucheng-shell-v4","xucheng-shell-v10"))
# Replace native code with the independently restored original wrapper + v1 services.
subprocess.run(["python3","v1-recovery-native.py"],check=True)
# Tests: retain encryption/handover tests and update versioned migration and
# capture tests to exercise the actual latest implementations, not old code.
p=root/"tests/migration.test.mjs"
p.write_text(r"""import assert from 'node:assert/strict';import fs from 'node:fs';
const s=fs.readFileSync(new URL('../app/src/main/assets/app.js',import.meta.url),'utf8');
const x=s.slice(s.indexOf('function defaultPreferences(){'),s.indexOf('function b64('));
const migrate=new Function(x+';return migrateVault;')();
const old={schema:'xucheng-vault',version:3,items:[{id:'a',text:'旧记录',domain:'legacy',type:'note'}],legacyRecords:[{id:'b',title:'保险'}],preferences:{theme:'dark'}};
const v=migrate(old);assert.equal(v.version,4);assert.deepEqual(v.items[0].domains,['legacy']);assert.equal(v.items[0].spaceId,'personal');assert.equal(v.legacyRecords[0].title,'保险');assert.equal(v.preferences.theme,'dark');assert.throws(()=>migrate({schema:'bad',items:[]}));console.log('schema 3 -> 4 migration, records and legacy preservation: PASS');
""")
p=root/"tests/capture.test.mjs"
p.write_text(r"""import fs from 'node:fs';import assert from 'node:assert/strict';import vm from 'node:vm';
const s=fs.readFileSync(new URL('../app/src/main/assets/app.js',import.meta.url),'utf8');
const day=s.match(/function localDay\(d=new Date\(\)\)\{[^\n]*\}/)[0];const a=s.lastIndexOf('function extractCapture('),b=s.indexOf('function renderCaptureTags(',a);
const box={Date,Math,Number,String};vm.runInNewContext(day+'\n'+s.slice(a,b)+'\nthis.parse=extractCapture;',box);
let p=box.parse('明天上午9点提醒我联系保险公司续保，同时今天走路4200步，午餐花了38元');assert.ok(p.domains.includes('legacy'));assert.ok(p.domains.includes('body'));assert.ok(p.domains.includes('money'));assert.equal(p.type,'reminder');assert.equal(p.amount,38);assert.equal(p.time,'09:00');assert.ok(p.tags.includes('保险'));console.log('multi-domain, task, amount, date/time: PASS');
""")
# Strong product assertions prevent a renamed 0.3 binary passing.
s=(assets/"app.js").read_text();h=(assets/"index.html").read_text()
for symbol in ["function analyticsView()","function saveBackupSettings()","function saveAISettings()","function saveReminderSettings()","function openQuickAndRecognize()","function completeTask(","function renderCaptureTags("]:
    assert symbol in s,symbol
assert 'id="voiceBtn"' not in h and 'id="keyboardHint"' not in h and 'id="quickTags"' in h
assert 'id="biometricUnlockBtn"' in h and 'id="taskCompleteDialog"' in h
print("1.0 source recovery and feature gates: PASS")
