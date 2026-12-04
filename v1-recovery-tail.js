
let captureManualType=false,captureManualDomains=false,captureManualFields=new Set(),captureInitialDomain='general',captureInitialType='note';
let pressTimer=null,pressedLong=false,suppressClickUntil=0,hiddenAt=0;
function openQuickAndRecognize(){
 if(!vault)return;
 if(window.AndroidBridge?.startVoiceInput){window.AndroidBridge.startVoiceInput();return}
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SR){openQuick();toast('系统语音服务不可用，可使用输入法听写');return}
 const rec=new SR();rec.lang='zh-CN';rec.interimResults=false;
 rec.onresult=e=>window.XuchengVoiceResult(e.results[0][0].transcript,'');
 rec.onerror=()=>{openQuick();toast('语音识别未成功')};rec.start()
}
window.XuchengVoiceResult=(text,error)=>{if(!vault)return;if(text)openQuick('general','note',text);else toast(error||'没有识别到语音')};
const recordButton=$('#dockCapture');
recordButton?.addEventListener('pointerdown',e=>{if(!vault||e.button!==0)return;pressedLong=false;pressTimer=setTimeout(()=>{pressedLong=true;suppressClickUntil=Date.now()+1500;openQuickAndRecognize()},420)});
for(const ev of ['pointerup','pointercancel','pointerleave'])recordButton?.addEventListener(ev,()=>{clearTimeout(pressTimer);pressTimer=null});
recordButton?.addEventListener('contextmenu',e=>e.preventDefault());
recordButton?.addEventListener('click',e=>{if(!vault||pressedLong||Date.now()<suppressClickUntil){pressedLong=false;e.preventDefault();return}openQuick()});
$('#captureTags')?.addEventListener('click',e=>{
 const b=e.target.closest('[data-capture-domain]');if(!b)return;
 captureManualDomains=true;const k=b.dataset.captureDomain;
 if(captureDomains.has(k))captureDomains.delete(k);else captureDomains.add(k);
 if(captureDomains.size>1)captureDomains.delete('general');
 if(!captureDomains.size)captureDomains.add('general');
 $('#quickDomain').value=[...captureDomains][0];renderCaptureTags()
});
$('#captureType')?.addEventListener('click',e=>{
 const b=e.target.closest('[data-capture-type]');if(!b)return;captureManualType=true;
 $('#quickType').value=b.dataset.captureType;
 document.querySelectorAll('[data-capture-type]').forEach(x=>x.classList.toggle('active',x===b))
});
for(const id of ['quickDate','quickTime','quickAmount','quickPriority','quickTags'])$('#'+id)?.addEventListener('input',()=>captureManualFields.add(id));
$('#quickText')?.addEventListener('input',()=>{clearTimeout(window.xuchengExtractTimer);window.xuchengExtractTimer=setTimeout(renderExtraction,100)});
$('#quickForm')?.addEventListener('submit',e=>{if(e.submitter?.id==='saveQuick'&&captureParsed?.raw!==$('#quickText').value.trim())renderExtraction()},{capture:true});
$('#taskCompleteForm')?.addEventListener('submit',async e=>{e.preventDefault();if(!vault||!completionTaskId)return;await completeTask(completionTaskId,$('#completionReply').value);$('#taskCompleteDialog').close();completionTaskId=null});
$('#cancelComplete')?.addEventListener('click',()=>{$('#taskCompleteDialog').close();completionTaskId=null});
function prefs(){return vault.preferences}
async function saveSecuritySettings(){prefs().security.autoLockMinutes=Number($('#autoLockMinutes')?.value??5);await persist();toast('安全策略已保存')}
async function saveBackupSettings(){
 const b=prefs().backup;b.enabled=$('#backupEnabled').checked;b.intervalDays=Number($('#backupInterval').value);b.retention=Number($('#backupRetention').value);
 window.AndroidBridge?.configureAutoBackup?.(b.enabled,b.intervalDays,b.retention);await persist();render();toast('加密备份策略已保存')
}
async function saveReminderSettings(){
 const r=prefs().reminders;r.enabled=$('#remindersEnabled').checked;r.leadMinutes=Number($('#reminderLead').value);r.defaultTime=$('#reminderTime').value||'09:00';r.importantOnly=$('#importantOnly').checked;r.quietStart=$('#quietStart')?.value||'22:00';r.quietEnd=$('#quietEnd')?.value||'07:00';await persist();render();toast('提醒规则已保存')
}
function getAIConfig(){
 const a={mode:$('#aiMode').value,baseUrl:$('#aiBaseUrl').value.trim().replace(/\/+$/,''),model:$('#aiModel').value.trim(),apiKey:$('#aiApiKey').value.trim(),allowCloud:$('#aiCloudConsent').checked};
 if(a.mode==='off')return a;
 if(!a.model||!a.baseUrl)throw Error('请填写地址与模型');
 const u=new URL(a.baseUrl);if(u.username||u.password||u.search||u.hash)throw Error('API 地址不能包含凭据、查询参数或片段');
 if(!['http:','https:'].includes(u.protocol))throw Error('仅支持 HTTP/HTTPS');
 if(a.mode==='cloud'&&(!a.allowCloud||u.protocol!=='https:'))throw Error('云端 AI 必须 HTTPS 且明确授权');
 return a
}
async function saveAISettings(){try{const a=getAIConfig();prefs().ai={...prefs().ai,...a};await persist();render();toast('AI 网关配置已加密保存');return true}catch(e){toast(e.message);return false}}
let aiPending=new Map(),aiSeq=0;
function nativeAIRequest(messages,cfg=prefs().ai){
 return new Promise((resolve,reject)=>{
  if(!window.AndroidBridge?.aiChat){reject(Error('当前环境没有原生 AI 网关'));return}
  const id='ai'+(++aiSeq);aiPending.set(id,{resolve,reject});try{window.AndroidBridge.aiChat(JSON.stringify({id,mode:cfg.mode,baseUrl:cfg.baseUrl,model:cfg.model,apiKey:cfg.apiKey,allowCloud:cfg.allowCloud,messages}))}catch(e){aiPending.delete(id);reject(e)}
  setTimeout(()=>{if(aiPending.has(id)){aiPending.delete(id);reject(Error('AI 请求超时'))}},75000)
 })
}
window.XuchengAIResult=(id,content,error)=>{const p=aiPending.get(id);if(!p)return;aiPending.delete(id);error?p.reject(Error(error)):p.resolve(content||'')};
async function testAIGateway(){try{const cfg=getAIConfig();if(cfg.mode==='off')throw Error('请启用一个 AI 服务');const a=await nativeAIRequest([{role:'user',content:'Reply with OK only.'}],cfg);alert('AI 网关返回：'+a.slice(0,200))}catch(e){alert('连接失败：'+e.message)}}
async function aiOrganizeCapture(){
 if(!vault)return;const text=$('#quickText').value.trim(),cfg=prefs().ai;if(!text)return;
 if(cfg.mode==='off'){toast('请先配置 AI 网关');return}
 if(/密码|私钥|助记词|验证码|恢复码/.test(text)){toast('含凭据线索，不向 AI 发送');return}
 if(!confirm('将当前文本发送至你配置的 AI 服务：'+cfg.baseUrl+'。确认继续？'))return;
 const initial=text;
 try{
 $('#extractState').textContent='AI 正在整理…';
 const raw=await nativeAIRequest([{role:'system',content:'你是生活记录整理助手。只输出 JSON，禁止编造。字段：domains（body,money,legacy,homeflow,skill,mind,relation 数组），tags 字符串数组，type（note/task/reminder/event），date YYYY-MM-DD，time HH:mm，amount 数字或null，priority normal/high/urgent。不要输出隐私凭据。'},{role:'user',content:text}]);
 if(!vault||!$('#quickDialog').open||$('#quickText').value.trim()!==initial)return;
 const r=JSON.parse(raw.replace(/^\x60{3}(?:json)?\s*/,'').replace(/\s*\x60{3}$/,'').trim()),p=extractCapture(text);
 const ds=Array.isArray(r.domains)?r.domains.filter(k=>Object.hasOwn(domains,k)):[];if(ds.length){captureDomains=new Set(ds);captureManualDomains=true}
 if(['note','task','reminder','event'].includes(r.type)){$('#quickType').value=r.type;captureManualType=true}
 if(typeof r.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.date))$('#quickDate').value=r.date;
 if(typeof r.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time))$('#quickTime').value=r.time;
 if(Number.isFinite(r.amount)&&r.amount>=0)$('#quickAmount').value=r.amount;
 if(['normal','high','urgent'].includes(r.priority))$('#quickPriority').value=r.priority;
 if(Array.isArray(r.tags))$('#quickTags').value=r.tags.filter(t=>typeof t==='string').slice(0,20).map(t=>t.slice(0,40)).join('，');
 captureParsed={...p,raw:text};$('#extractState').textContent='AI 建议已生成 · 请核对';document.querySelectorAll('[data-capture-type]').forEach(x=>x.classList.toggle('active',x.dataset.captureType===$('#quickType').value));renderCaptureTags()
 }catch(e){$('#extractState').textContent='保留本地识别结果';toast('AI 整理失败：'+e.message)}
}
$('#aiOrganizeBtn')?.addEventListener('click',aiOrganizeCapture);
function syncNativeReminders(){
 if(!vault||!window.AndroidBridge?.scheduleReminder)return;const cfg=prefs().reminders,rows=[];
 const schedule=(id,at,important)=>{if(!cfg.enabled||!at||cfg.importantOnly&&!important){window.AndroidBridge.cancelReminder(id);return}
 let t=Date.parse(at)-Number(cfg.leadMinutes||0)*60000;if(!Number.isFinite(t)){window.AndroidBridge.cancelReminder(id);return}
 const d=new Date(t),h=d.toTimeString().slice(0,5),start=cfg.quietStart,end=cfg.quietEnd;
 if(start&&end&&start!==end&&(start>end?(h>=start||h<end):(h>=start&&h<end))){const [hh,mm]=end.split(':').map(Number);d.setHours(hh,mm,0,0);if(d.getTime()<t)d.setDate(d.getDate()+1);t=d.getTime()}
 if(t>Date.now()){window.AndroidBridge.scheduleReminder(id,'有一项重要事务待处理',t);rows.push(id)}else window.AndroidBridge.cancelReminder(id)
 };
 for(const x of vault.items){if(x.done){window.AndroidBridge.cancelReminder(x.id);continue}schedule(x.id,x.dueAt,x.type==='reminder'||['high','urgent'].includes(x.priority))}
 for(const x of vault.legacyRecords||[])schedule('legacy-'+x.id,x.dueDate&&!x.archived?x.dueDate+'T'+(cfg.defaultTime||'09:00')+':00':null,true)
 window.AndroidBridge.reconcileReminders?.(JSON.stringify(rows))
}
window.XuchengBackupFolderResult=(uri,name)=>{if(!vault)return;prefs().backup.folderUri=uri||'';prefs().backup.folderName=name||'已选择目录';persist().then(()=>{render();toast('备份目录已更新')})};
window.XuchengBiometricEnabled=(ok,error)=>{if(!vault)return;if(ok){prefs().security.biometric=true;persist().then(()=>{render();toast('生物识别已启用')})}else toast(error||'生物识别启用失败')};
window.XuchengBiometricResult=async(pass,error)=>{if(pass)await unlockWithPass(pass);else $('#lockError').textContent=error||'请使用主密码'};
$('#biometricUnlockBtn')?.addEventListener('click',()=>window.AndroidBridge?.authenticateBiometric?.());
if(window.AndroidBridge?.hasBiometricUnlock?.())$('#biometricUnlockBtn')?.classList.remove('hidden');
$('#content')?.addEventListener('click',async e=>{
 if(!vault)return;
 const range=e.target.closest('[data-analytics-range]');if(range){analyticsRangeDays=Number(range.dataset.analyticsRange);render();return}
 const mod=e.target.closest('[data-module]');if(mod){prefs().modules[mod.dataset.module]=mod.checked;await persist();render();return}
 const a=e.target.closest('[data-action]');if(!a)return;const act=a.dataset.action;
 if(act==='complete')openComplete(a.dataset.id);
 else if(act==='reopen')await reopenTask(a.dataset.id);
 else if(act==='enable-biometric'){if(window.AndroidBridge?.enableBiometric)window.AndroidBridge.enableBiometric(sessionPass);else toast('当前环境不支持生物识别')}
 else if(act==='disable-biometric'){window.AndroidBridge?.disableBiometric?.();prefs().security.biometric=false;await persist();render()}
 else if(act==='lock-now')lock();
 else if(act==='save-security')await saveSecuritySettings();
 else if(act==='save-backup')await saveBackupSettings();
 else if(act==='select-backup-folder')window.AndroidBridge?.selectBackupFolder?.();
 else if(act==='backup-now'){window.AndroidBridge?.runBackupNow?.();toast('已提交加密备份任务，完成状态见系统设置')}
 else if(act==='save-ai')await saveAISettings();
 else if(act==='test-ai')await testAIGateway();
 else if(act==='save-reminders')await saveReminderSettings();
 else if(act==='request-notifications')window.AndroidBridge?.requestNotificationPermission?.();
 else if(act==='switch-space'&&vault.spaces.some(s=>s.id===a.dataset.space)){activeSpaceId=a.dataset.space;prefs().activeSpaceId=activeSpaceId;await persist();render();toast('生活空间已切换')}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden){hiddenAt=Date.now();return}if(vault&&hiddenAt){const mins=Number(prefs().security.autoLockMinutes??5);if(mins>0&&Date.now()-hiddenAt>=mins*60000){for(const d of document.querySelectorAll('dialog[open]'))d.close();lock()}hiddenAt=0}});
