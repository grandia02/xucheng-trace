'use strict';
const STORE='xucheng_v02_vault';
const domains={body:{name:'BodyFix',cn:'身体修复与增强',icon:'✳',desc:'了解身体变化，逐步改善睡眠、活动与生活质量。',color:'sage'},money:{name:'MoneyFlow',cn:'经济收支与资产',icon:'◈',desc:'掌握收入、支出、资产、负债、保险与持续费用。'},legacy:{name:'Legacy',cn:'人生交接与连续性保障',icon:'⌑',desc:'让重要账户、资产、保险和未完成事务有序交接。'},homeflow:{name:'HomeFlow',cn:'家庭与行政事务',icon:'⌂',desc:'整理家庭资料、日历、设备、合同和共同事务。'},skill:{name:'SkillGarden',cn:'兴趣与技能培养',icon:'✦',desc:'持续练习、积累作品，记录能力成长的真实证据。'},mind:{name:'MindForge',cn:'认知与知识体系',icon:'⌘',desc:'组织阅读、研究、概念、资料与个人思考。'},relation:{name:'Relation',cn:'社会关系维护',icon:'♡',desc:'维护联系人、重要事件、互动记录与承诺。'}};
const $=s=>document.querySelector(s);let vault=null,cryptoKey=null,currentView='home',activeFilter='all',activeSpaceId='personal',captureDomains=new Set(),captureParsed=null,completionTaskId=null,analyticsRangeDays=30;
const today=()=>localDay();const fmtDate=d=>{if(!d)return '';const x=new Date(d+'T00:00:00');return `${x.getMonth()+1}月${x.getDate()}日`};
function defaultPreferences(){return {theme:'system',activeSpaceId:'personal',security:{biometric:false,autoLockMinutes:5},backup:{enabled:false,intervalDays:1,retention:14,folderUri:'',lastBackupAt:null},ai:{mode:'off',baseUrl:'',model:'',apiKey:'',allowCloud:false,allowHealthData:false,allowFinancialData:false},reminders:{enabled:true,importantOnly:true,leadMinutes:15,defaultTime:'09:00',quietStart:'22:00',quietEnd:'07:00',dailyDigest:false},modules:{body:true,money:true,legacy:true,homeflow:true,skill:true,mind:true,relation:true}}}
function blankVault(){return {schema:'xucheng-vault',version:4,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),items:[],legacyRecords:[],spaces:[{id:'personal',name:'个人空间',kind:'personal',role:'owner'},{id:'family',name:'家庭空间',kind:'family',role:'owner'}],preferences:defaultPreferences(),profile:{name:'我的生活空间'}}}
function migrateVault(data){
  if(data.schema!=='xucheng-vault'||!Array.isArray(data.items))throw Error('备份内容结构不正确');
  const pref=defaultPreferences(),old=data.preferences||{};
  const migrated={...data,version:4,legacyRecords:Array.isArray(data.legacyRecords)?data.legacyRecords:[],spaces:Array.isArray(data.spaces)&&data.spaces.length?data.spaces:[{id:'personal',name:'个人空间',kind:'personal',role:'owner'},{id:'family',name:'家庭空间',kind:'family',role:'owner'}],preferences:{...pref,...old,security:{...pref.security,...(old.security||{})},backup:{...pref.backup,...(old.backup||{})},ai:{...pref.ai,...(old.ai||{})},reminders:{...pref.reminders,...(old.reminders||{})},modules:{...pref.modules,...(old.modules||{})}},profile:{name:'我的生活空间',...(data.profile||{})}};
  migrated.items=migrated.items.map(x=>{const ds=Array.isArray(x.domains)&&x.domains.length?x.domains:(x.domain?[x.domain]:['general']);return {...x,spaceId:x.spaceId||'personal',domains:[...new Set(ds)],tags:Array.isArray(x.tags)?x.tags:[],read:!!x.read,done:!!x.done,doneAt:x.doneAt||null,completionReply:x.completionReply||'',completionHistory:Array.isArray(x.completionHistory)?x.completionHistory:[]}});
  migrated.legacyRecords=migrated.legacyRecords.map(x=>({...x,spaceId:x.spaceId||'personal'}));
  return migrated;
}
function currentItems(){return (vault?.items||[]).filter(x=>(x.spaceId||'personal')===activeSpaceId)}
function currentLegacyRecords(){return (vault?.legacyRecords||[]).filter(x=>(x.spaceId||'personal')===activeSpaceId)}
function itemDomains(it){return Array.isArray(it.domains)&&it.domains.length?it.domains:(it.domain?[it.domain]:['general'])}
function b64(buf){const bytes=new Uint8Array(buf);let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(binary)}function unb64(s){return Uint8Array.from(atob(s),c=>c.charCodeAt(0))}
async function derive(pass,salt){const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function encryptVault(data,pass){const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),key=await derive(pass,salt),plain=new TextEncoder().encode(JSON.stringify(data)),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,plain);return {format:'XUCHENG-ENCRYPTED-BACKUP',formatVersion:2,kdf:'PBKDF2-SHA256-600000',cipher:'AES-256-GCM',salt:b64(salt),iv:b64(iv),payload:b64(cipher),createdAt:new Date().toISOString()}}
async function decryptVault(env,pass){if(env.format!=='XUCHENG-ENCRYPTED-BACKUP'||env.formatVersion!==2)throw Error('不支持的备份格式');const key=await derive(pass,unb64(env.salt));const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(env.iv)},key,unb64(env.payload));const data=JSON.parse(new TextDecoder().decode(plain));return migrateVault(data)}
let persistTail=Promise.resolve();
function queueVaultWrite(write) {
 const job=persistTail.catch(()=>{}).then(write);
 persistTail=job;
 return job;
}
async function writeVault(data, pass) {
 const envelope=await encryptVault({...data,updatedAt:new Date().toISOString()},pass);
 const serialized=JSON.stringify(envelope);
 localStorage.setItem(STORE,serialized);
 if(localStorage.getItem(STORE)!==serialized)throw Error('本地加密数据写入校验失败');
 try{window.AndroidBridge?.updateBackupSnapshot?.(serialized)}catch(e){}
}
async function persist(){
 if(!vault)throw Error('保险库已锁定');
 const owner=vault,pass=sessionPass;
 if(!pass)throw Error('加密凭据不可用，请重新解锁');
 return queueVaultWrite(async()=>{
  if(vault!==owner)throw Error('资料库已切换，请重试');
  // Capture the latest state inside the serialized write queue.
  await writeVault(owner,pass);
  if(vault===owner){try{syncNativeReminders()}catch(e){}}
 });
}
let sessionPass='';
async function unlockWithPass(pass){
 await persistTail.catch(()=>{});
 const raw=localStorage.getItem(STORE);
 try{
  sessionPass=pass;
  if(raw){vault=await decryptVault(JSON.parse(raw),pass);await persist()}else{vault=blankVault();await persist()}
  activeSpaceId=vault.preferences?.activeSpaceId||'personal';
  $('#lockScreen').classList.add('hidden');$('#app').classList.remove('hidden');
  applyTheme();render();
  if(window.AndroidBridge?.configureAutoBackup){const b=vault.preferences.backup||{};window.AndroidBridge.configureAutoBackup(!!b.enabled,Number(b.intervalDays||1),Number(b.retention||14))}
  if(window.AndroidBridge?.hasBiometricUnlock)$('#biometricUnlockBtn').classList.toggle('hidden',!window.AndroidBridge.hasBiometricUnlock());
 }catch(e){sessionPass='';$('#lockError').textContent=raw?'密码错误或本地数据无法解密。':e.message}
}
async function unlock(){const pass=$('#masterPassword').value;if(pass.length<10){$('#lockError').textContent='请使用至少 10 位的主密码。';return}await unlockWithPass(pass)}
function lock(){for(const d of document.querySelectorAll('dialog[open]'))d.close();$('#content').innerHTML='';vault=null;cryptoKey=null;sessionPass='';$('#app').classList.add('hidden');$('#lockScreen').classList.remove('hidden');$('#masterPassword').value='';$('#lockError').textContent='';if($('#biometricUnlockBtn'))$('#biometricUnlockBtn').classList.toggle('hidden',!(window.AndroidBridge?.hasBiometricUnlock?.()||false))}
let toastTimer;
function toast(message) {
  const status = document.querySelector('#appStatus');
  if (!status) return;
  clearTimeout(toastTimer);
  status.textContent = String(message);
  toastTimer = setTimeout(() => { status.textContent = ''; }, 3500);
}
function createCaptureItem(text) {
 const date=$('#quickDate').value||today();
 const time=$('#quickTime').value||'';
 const type=captureManualType?$('#quickType').value:captureInitialType;
 const domains=[...captureDomains];
 return {
  id:crypto.randomUUID(),spaceId:activeSpaceId,text,domain:domains[0]||'general',
  domains:domains.length?domains:['general'],tags:$('#quickTags').value.split(/[，,、]/).map(t=>t.trim()).filter(Boolean),
  type,date,time,dueAt:(type==='reminder'||type==='task')&&time?`${date}T${time}:00`:null,
  amount:$('#quickAmount').value===''?null:Number($('#quickAmount').value),
  metadata:{source:'manual-or-voice'},priority:$('#quickPriority').value||'normal',
  createdAt:new Date().toISOString(),done:false,read:false,triageStatus:'pending'
 };
}
let captureSaving=false;
async function saveQuickCapture(event) {
 if(captureSaving){event.preventDefault();return}
 if(event.submitter?.id!=='saveQuick')return;
 event.preventDefault();
 const input=$('#quickText'),status=$('#quickSaveStatus'),button=$('#saveQuick');
 if(!input.value.trim()){status.textContent='先写下一句话';input.focus();return}
 if(!vault||!sessionPass)return;
 const owner=vault,pass=sessionPass,item=createCaptureItem(input.value);
 const options={manualType:captureManualType,manualDomains:captureManualDomains,
  initialDomain:captureInitialDomain,initialType:captureInitialType,fields:new Set(captureManualFields)};
 captureSaving=true;
 input.readOnly=true;
 button.disabled=true;
 status.textContent='正在保存';
 try{
  await queueVaultWrite(async()=>{
   if(vault!==owner)throw Error('资料库已切换');
   await writeVault({...owner,items:[item,...owner.items]},pass);
   owner.items.unshift(item);
   if(vault===owner){try{syncNativeReminders()}catch(e){}}
  });
 }catch(error){
  if(vault===owner){status.textContent='保存失败，原文已保留。请重试。';input.focus()}
  return;
 }finally{
  captureSaving=false;
  input.readOnly=false;
  button.disabled=false;
 }
 if(vault!==owner)return;
 status.textContent='';
 $('#quickDialog').close();
 render();
 toast('已存本机');
 setTimeout(()=>organizeSavedCapture(owner,pass,item,options),0);
}
async function organizeSavedCapture(owner,pass,item,options){
 try{
  const parsed=extractCapture(item.text);
  await queueVaultWrite(async()=>{
   if(vault!==owner||!owner.items.includes(item))return;
   if(item.updatedAt||item.done)return;
   const refined={...item};
   if(!options.manualDomains&&options.initialDomain==='general'){
    refined.domains=parsed.domains;
    refined.domain=parsed.domain;
   }
   if(!options.manualType&&options.initialType==='note')refined.type=parsed.type;
   if(!options.fields.has('quickTags'))refined.tags=parsed.tags||[];
   if(!options.fields.has('quickDate'))refined.date=parsed.date;
   if(!options.fields.has('quickTime'))refined.time=parsed.time||'';
   if(!options.fields.has('quickPriority'))refined.priority=parsed.priority;
   if(!options.fields.has('quickAmount'))refined.amount=parsed.amount;
   if((refined.type==='task'||refined.type==='reminder')&&(refined.time||refined.type==='reminder')){
    const time=refined.time||owner.preferences.reminders.defaultTime||'09:00';
    refined.dueAt=`${refined.date}T${time}:00`;
   }else refined.dueAt=null;
   refined.metadata={...parsed.metadata,...item.metadata,confidence:parsed.confidence};
   refined.triageStatus=refined.domain==='general'||/低置信/.test(parsed.confidence||'')?'pending':'filed';
   await writeVault({...owner,items:owner.items.map(record=>record===item?refined:record)},pass);
   Object.assign(item,refined);
   if(vault===owner){try{syncNativeReminders()}catch(e){}}
  });
  if(vault===owner)render();
 }catch(error){
  if(vault===owner)toast('原文已存本机，自动整理可稍后重试');
 }
}
function setView(view){currentView=view;document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===view));$('#crumbTitle').textContent=view==='home'?'生活驾驶舱':(domains[view]?.name||({timeline:'人生时间轴',inbox:'通知与待办',analytics:'统计分析',calendar:'生活日历',assets:'家庭资产',settings:'系统设置'}[view]||view));$('#sidebar').classList.remove('open');render()}
function navTo(view){setView(view)}
function cardDomain(k){const d=domains[k];const count=currentItems().filter(x=>itemDomains(x).includes(k)).length+(k==='legacy'?currentLegacyRecords().length:0);return `<article class="domain-card" data-domain="${k}"><div class="domain-top"><div class="domain-icon">${d.icon}</div><span class="domain-count">${count?count+' 条记录':'尚未建立'}</span></div><h3>${d.name}</h3><p>${d.cn}</p></article>`}
function timelineMarkup(items){if(!items.length)return `<div class="empty-state"><div class="empty-symbol">◷</div><h3>生活正在等待第一笔记录</h3><p>从一件小事开始。记录会自动进入时间轴，并可从不同生活领域回看。</p><button class="primary" data-action="quick">＋ 添加第一条记录</button></div>`;return `<div class="timeline-list">${items.slice(0,8).map(it=>`<div class="timeline-item"><div class="timeline-time">${fmtDate(it.date)}</div><div class="timeline-line"></div><div class="timeline-copy"><b>${escapeHtml(itemLabel(it))}</b><small>${domainName(it.domain)} · ${({note:'随手记录',task:it.done?'已完成':'待办事项',event:'人生事件',reminder:it.done?'已处理':'提醒',legacy:'交接资料'}[it.type]||'记录')}</small></div></div>`).join('')}</div>`}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function homeView(){const tasks=vault.items.filter(x=>(x.type==='task'||x.type==='reminder')&&!x.done);const recent=[...vault.items,...(vault.legacyRecords||[]).map(x=>({id:x.id,text:x.title,domain:'legacy',type:'legacy',date:x.dueDate||String(x.createdAt||'').slice(0,10),createdAt:x.createdAt||''}))].sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));const notes=vault.items.filter(x=>x.type==='note').length;const events=vault.items.filter(x=>x.type==='event').length;const body=vault.items.filter(x=>x.domain==='body').length;return `<div class="welcome"><div><p class="eyebrow">YOUR LIFE, IN ORDER</p><h1>生活有序，从容开始。</h1><p>不必一次做好所有事。先看见，再整理，然后一步一步来。</p></div><div class="date-label"><b>${new Date().toLocaleDateString('zh-CN',{weekday:'long',year:'numeric',month:'long',day:'numeric'})}</b>个人生活驾驶舱</div></div>
<div class="grid hero-grid"><section class="panel ai-panel"><p class="eyebrow">XUCHENG DAILY BRIEFING</p><h2>今日简报 · 本地生活摘要</h2><p>${vault.items.length?`目前已保存 ${vault.items.length} 条生活记录。${tasks.length?`有 ${tasks.length} 项待处理事项，建议先挑选一件最重要的完成。`:'当前没有未完成的待办。'} 序程会基于本地记录整理生活线索。`:'这里将汇总你的重要事项、近期变化和待关注风险。先添加一条记录，序程就能开始组织你的生活。'}</p><div class="ai-foot"><span></span> 本地规则摘要 · 尚未连接在线或离线 AI 模型</div></section><section class="panel focus-panel"><div class="panel-head"><h3>今天值得留意</h3><small>来自本地记录</small></div><div class="focus-list">${tasks.slice(0,3).map(t=>`<div class="focus-row"><div class="focus-icon">${iconFor(t.domain)}</div><div><b>${escapeHtml(itemLabel(t))}</b><small>${domainName(t.domain)} · ${fmtDate(t.date)}</small></div></div>`).join('')||`<div class="focus-row"><div class="focus-icon">✧</div><div><b>给今天留一点余地</b><small>没有待处理事项，保持从容即可</small></div></div>`}</div></section></div>
<div class="grid stats-grid"><div class="panel stat-card"><div class="stat-label">生活记录</div><div class="stat-value">${vault.items.length}</div><div class="stat-note">已加密保存在本设备</div></div><div class="panel stat-card"><div class="stat-label">待办与提醒</div><div class="stat-value">${tasks.length}</div><div class="stat-note">需要你确认或处理</div></div><div class="panel stat-card"><div class="stat-label">随手记录</div><div class="stat-value">${notes}</div><div class="stat-note">想法、观察与日常</div></div><div class="panel stat-card"><div class="stat-label">人生事件</div><div class="stat-value">${events}</div><div class="stat-note">值得留存的经历</div></div></div>
${analyticsPanel()}<div class="section-title"><div><h2>生活领域</h2><p>七个领域，共同构成你的个人生活系统</p></div><button class="text-link" data-view="settings">自定义与设置 →</button></div><div class="grid domains-grid">${Object.keys(domains).map(cardDomain).join('')}</div>
<div class="grid lower-grid"><section class="panel activity-panel"><div class="panel-head"><h3>最近发生</h3><button class="text-link" data-view="timeline">完整时间轴 →</button></div>${timelineMarkup(recent)}</section><section class="panel chart-panel"><div class="panel-head"><h3>生活记录分布</h3><small>按领域统计</small></div>${domainChart()}</section></div>`}
function domainChart(){const keys=Object.keys(domains),total=vault.items.length||0;if(!total)return '<p class="empty-hint">开始记录后，这里会呈现各生活领域的真实数据分布，不使用虚构指标。</p>';return `<div class="domain-bars">${keys.map(k=>{const n=vault.items.filter(i=>i.domain===k).length,p=Math.round(n/total*100);return `<div class="domain-bar-row"><span>${domains[k].icon} ${domains[k].name}</span><div class="domain-bar-track"><i style="width:${p}%"></i></div><b>${n}</b></div>`}).join('')}</div><p class="empty-hint">统计口径：当前全部生活记录，共 ${total} 条；不包含未结构化的交接资料。</p>`}

const legacyKinds={bank:'银行与支付账户',insurance:'保险保单',digital:'数字账户',subscription:'订阅与周期费用',asset:'资产',liability:'债务与负担',contract:'合同与重要文件',contact:'紧急联系人',task:'待交接事项'};
function legacyView(){
 const records=[...(vault.legacyRecords||[])].sort((a,b)=>(a.dueDate||'9999').localeCompare(b.dueDate||'9999'));
 const relatedItems=vault.items.filter(x=>x.domain==='legacy').sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
 const recurring=records.filter(x=>x.kind==='subscription');
 const annual=recurring.reduce((s,x)=>s+(Number(x.amount)||0)*(x.cadence==='monthly'?12:x.cadence==='quarterly'?4:x.cadence==='weekly'?52:1),0);
 const upcoming=records.filter(x=>x.dueDate).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)).slice(0,4);
 return `<div class="view-header"><div><p class="eyebrow">LEGACY & LIFE CONTINUITY</p><h1>人生交接与连续性保障</h1><p>让重要账户、资产、保险、持续费用和未完成事务有序交接。</p></div><button class="primary" data-action="legacy-add">＋ 添加交接资料</button></div>
 <div class="grid stats-grid"><div class="panel stat-card"><div class="stat-label">交接资料</div><div class="stat-value">${records.length}</div><div class="stat-note">加密保存在本设备</div></div><div class="panel stat-card"><div class="stat-label">持续性订阅</div><div class="stat-value">${recurring.length}</div><div class="stat-note">需要定期检查的服务</div></div><div class="panel stat-card"><div class="stat-label">预计年度费用</div><div class="stat-value">${moneyFmt(annual)}</div><div class="stat-note">仅按已录入订阅估算</div></div><div class="panel stat-card"><div class="stat-label">临近日期</div><div class="stat-value">${upcoming.length}</div><div class="stat-note">当前展示最近四项</div></div></div>
 <section class="panel legacy-notice"><div class="legacy-notice-icon">盾</div><div><b>交接资料安全提醒</b><p>这里只保存账户标识、办理线索和交接说明。不要录入明文密码、银行卡完整卡号、私钥或短信验证码。密码应保存在独立的密码管理器中，并在此记录安全的取用指引。</p></div></section>
 <section class="panel domain-insight"><h3>交接相关提醒与记录</h3>${relatedItems.length?`<div class="data-list">${relatedItems.slice(0,8).map(itemRow).join('')}</div>`:'<p class="empty-hint">例如“明天提醒我续保险”会自动归入这里的交接相关记录，同时进入待办中心。</p>'}</section>
 <div class="legacy-layout"><section><div class="section-title"><div><h2>我的交接清单</h2><p>按类别整理，定期核对有效性</p></div><span class="pill">${records.length} 项</span></div>
 ${records.length?`<div class="legacy-records">${records.map(legacyCard).join('')}</div>`:`<div class="panel empty-state"><div class="empty-symbol">⌑</div><h3>还没有交接资料</h3><p>先从银行账户、保险、手机号和持续订阅开始。逐步建立家人能够理解的交接地图。</p><button class="primary" data-action="legacy-add">添加第一项资料</button></div>`}
 </section><aside class="panel legacy-side"><h3>近期需要关注</h3>${upcoming.length?upcoming.map(x=>`<div class="legacy-upcoming"><b>${escapeHtml(x.title)}</b><small>${fmtDate(x.dueDate)} · ${legacyKinds[x.kind]}</small></div>`).join(''):'<p class="empty-hint">为保单、订阅或合同填写日期后，这里会汇总近期事项。</p>'}
 <hr><h3>交接准备进度</h3><p class="empty-hint">建议逐步完成：金融账户、保险、手机号与邮箱、订阅、重要资产、联系人、未完成事务。</p><div class="legacy-checkline"><span>已有资料</span><b>${records.length} 项</b></div><div class="legacy-checkline"><span>已标记核对</span><b>${records.filter(x=>x.verified).length} 项</b></div><button class="secondary wide" data-action="legacy-guide">查看交接准备指南</button><button class="primary wide" data-action="legacy-export">生成独立加密交接包</button></aside></div>`;
}
function moneyFmt(n){return new Intl.NumberFormat('zh-CN',{style:'currency',currency:'CNY',maximumFractionDigits:0}).format(n||0)}
function legacyCard(x){const amount=x.amount?` · ${moneyFmt(Number(x.amount))}/${x.cadence==='monthly'?'月':x.cadence==='quarterly'?'季':x.cadence==='weekly'?'周':'年'}`:'';return `<article class="legacy-card"><div class="legacy-card-head"><span class="legacy-kind">${legacyKinds[x.kind]||'交接资料'}</span><span class="pill">${x.verified?'已核对':'待核对'}</span></div><h3>${escapeHtml(x.title)}</h3><p>${escapeHtml(x.provider||'未填写服务机构')}${x.identifier?` · ${escapeHtml(x.identifier)}`:''}${amount}</p>${x.dueDate?`<small>重要日期：${fmtDate(x.dueDate)}</small>`:''}${x.contact?`<small>联系渠道：${escapeHtml(x.contact)}</small>`:''}${x.notes?`<div class="legacy-notes">${escapeHtml(x.notes)}</div>`:''}<div class="legacy-card-actions"><button class="secondary" data-action="legacy-toggle" data-id="${x.id}">${x.verified?'取消核对':'标记已核对'}</button><button class="secondary" data-action="legacy-prepare" data-id="${x.id}">准备办理</button><button class="secondary danger" data-action="legacy-delete" data-id="${x.id}">删除</button></div></article>`}
function openLegacyDialog(){const dlg=$('#legacyDialog');$('#legacyForm').reset();$('#legacyDate').value='';$('#legacyAmount').value='';dlg.showModal()}
function saveLegacy(e){e.preventDefault();const title=$('#legacyTitle').value.trim();if(!title)return;const kind=$('#legacyKind').value;if(kind==='subscription'){const identifier=$('#legacyIdentifier').value.trim();const duplicate=currentLegacyRecords().find(x=>x.kind==='subscription'&&((identifier&&x.identifier===identifier)||((x.title||'').trim()===title&&((x.provider||'').trim()===$('#legacyProvider').value.trim()))));if(duplicate&&!confirm(`发现可能重复的订阅记录“${duplicate.title}”，仍然新增吗？`))return}const record={id:crypto.randomUUID(),spaceId:activeSpaceId,kind,title,provider:$('#legacyProvider').value.trim(),identifier:$('#legacyIdentifier').value.trim(),amount:$('#legacyAmount').value?Number($('#legacyAmount').value):null,cadence:$('#legacyCadence').value,dueDate:$('#legacyDate').value,contact:$('#legacyContact').value.trim(),notes:$('#legacyNotes').value.trim(),verified:false,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};vault.legacyRecords=vault.legacyRecords||[];vault.legacyRecords.unshift(record);persist().then(()=>{ $('#legacyDialog').close();render();toast('交接资料已加密保存')})}
function moduleView(k){if(k==='legacy')return legacyView();const d=domains[k],items=vault.items.filter(i=>i.domain===k);const insight=domainWorkspace(k,items);return `<div class="view-header"><div><p class="eyebrow">PERSONAL DOMAIN / ${d.name.toUpperCase()}</p><h1>${d.icon} ${d.name}</h1><p>${d.desc}</p></div><button class="primary" data-action="quick" data-domain="${k}">＋ 记录</button></div>${insight}<div class="section-title"><div><h2>最近记录</h2><p>自动提炼的字段会保留在记录中，可持续形成趋势分析</p></div><span class="pill">${items.length} 条</span></div>${items.length?`<div class="data-list">${items.slice().sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).map(itemRow).join('')}</div>`:`<div class="panel empty-state"><div class="empty-symbol">${d.icon}</div><h3>还没有${d.cn}记录</h3><p>${domainPrompt(k)}</p><button class="primary" data-action="quick" data-domain="${k}">开始记录</button></div>`}`}

function itemRow(it){const extra=it.amount!=null?` · ${moneyFmt(Number(it.amount))}${it.metadata?.direction==='income'?'收入':it.metadata?.direction==='expense'?'支出':''}`:'';return `<div class="data-row"><div><b>${escapeHtml(itemLabel(it))}</b><small>${fmtDate(it.date)} · ${({note:'随手记录',task:it.done?'已完成':'待办事项',event:'人生事件',reminder:it.done?'已处理':'提醒',legacy:'交接资料'}[it.type]||'记录')}${extra}</small></div><div style="display:flex;gap:7px;align-items:center"><span class="pill">${domainName(it.domain)}</span>${it.type==='task'||it.type==='reminder'?`<button class="secondary" data-action="toggle" data-id="${it.id}">${it.done?'恢复':'完成'}</button>`:''}<button class="icon-btn" data-action="delete" data-id="${it.id}" title="删除">×</button></div></div>`}
function timelineView(){let items=[...vault.items,...(vault.legacyRecords||[]).map(x=>({id:x.id,text:x.title,domain:'legacy',type:'legacy',date:x.dueDate||String(x.createdAt||'').slice(0,10),createdAt:x.createdAt||''}))].sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt.localeCompare(a.createdAt));if(activeFilter!=='all')items=items.filter(i=>i.domain===activeFilter);return `<div class="view-header"><div><p class="eyebrow">LIFE TIMELINE</p><h1>人生时间轴</h1><p>从真实记录回看生活，不遗漏重要的经历与变化。</p></div><button class="primary" data-action="quick">＋ 记录事件</button></div><div class="timeline-filters"><button class="filter-chip ${activeFilter==='all'?'active':''}" data-filter="all">全部领域</button>${Object.keys(domains).map(k=>`<button class="filter-chip ${activeFilter===k?'active':''}" data-filter="${k}">${domains[k].name}</button>`).join('')}</div><section class="panel">${timelineMarkup(items)}</section>`}
function inboxView(){const items=vault.items.filter(i=>(i.type==='task'||i.type==='reminder'));return `<div class="view-header"><div><p class="eyebrow">INBOX & ACTIONS</p><h1>通知与待办</h1><p>由你创建并授权的事项。当前没有后台自动监控或推送服务。</p></div><button class="primary" data-action="quick" data-type="task">＋ 新建待办</button></div>${items.length?`<div class="data-list">${items.map(itemRow).join('')}</div>`:`<div class="panel empty-state"><div class="empty-symbol">♧</div><h3>暂时没有待办事项</h3><p>把需要记住的事情交给序程，完成后可以标记处理。</p><button class="primary" data-action="quick" data-type="task">添加待办</button></div>`}`}
function settingsView(){return `<div class="view-header"><div><p class="eyebrow">CONTROL & PRIVACY</p><h1>设置与数据</h1><p>你的数据属于你。备份、迁移和删除都由你控制。</p></div></div><div class="grid settings-grid"><section class="panel setting-card"><h3>加密备份</h3><p>将全部本地数据导出为 AES-256-GCM 加密文件。备份密码独立于应用主密码，建议使用不同密码并离线保存。</p><div class="setting-buttons"><button class="primary" data-action="export">导出加密备份</button><button class="secondary" data-action="import">恢复备份</button></div></section><section class="panel setting-card"><h3>显示主题</h3><p>选择适合自己的阅读环境。主题偏好随加密数据保存。</p><div class="setting-buttons"><button class="secondary" data-theme="light">浅色</button><button class="secondary" data-theme="dark">深色</button><button class="secondary" data-theme="system">跟随系统（预留）</button></div></section><section class="panel setting-card"><h3>数据与隐私</h3><p>当前版本所有业务记录保存在本机浏览器存储中，写入前使用密码派生密钥加密。清除浏览器数据前请先导出备份。</p><div class="setting-buttons"><button class="secondary" data-action="summary">查看数据摘要</button><button class="secondary danger" data-action="wipe">清空本地数据</button></div></section><section class="panel setting-card"><h3>AI 与自动采集</h3><p>当前自动提炼使用本地规则引擎；语音识别调用手机系统服务。尚未接入本地大模型或云端 AI。未来将由你分别授权模型、数据范围及是否允许云端传输。</p><div class="pill">本地优先 · AI 接口待接入</div></section></div><p class="tiny muted" style="margin-top:20px">XUCHENG OS 0.3.0 · 本地优先体验版 · 加密格式 v2 · 不等同于经专业安全审计的正式密码管理器。</p>`}
function render(){if(!vault)return;$('#navBadge').textContent=vault.items.filter(i=>(i.type==='task'||i.type==='reminder')&&!i.done).length;$('#navBadge').classList.toggle('hidden',!Number($('#navBadge').textContent));const views={home:homeView,body:()=>moduleView('body'),money:()=>moduleView('money'),legacy:()=>moduleView('legacy'),homeflow:()=>moduleView('homeflow'),skill:()=>moduleView('skill'),mind:()=>moduleView('mind'),relation:()=>moduleView('relation'),timeline:timelineView,inbox:inboxView,calendar:window.calendarView||homeView,assets:window.assetsView||homeView,settings:settingsView};$('#content').innerHTML=(views[currentView]||homeView)();}
function openQuick(domain='general',type='note'){ $('#quickText').value='';$('#quickDomain').value=domain;$('#quickType').value=type;$('#quickDate').value=today();$('#quickAmount').value='';$('#extractState').textContent='等待输入';$('#extractChips').innerHTML='<span class="extract-placeholder">输入或说出内容后，自动识别领域、类型、日期和金额</span>';if(!$('#quickDialog').open)$('#quickDialog').showModal();setTimeout(()=>$('#quickText').focus(),180)}
async function download(name,blob){if(window.AndroidBridge&&typeof window.AndroidBridge.saveFile==='function'){try{const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=0x6000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x6000));window.AndroidBridge.saveFile(name,btoa(binary),blob.type||'application/octet-stream');toast('已准备保存文件，请选择保存位置');return}catch(e){toast('调用系统保存失败：'+e.message);return}}const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
async function exportLegacyHandover(){
 const records=currentLegacyRecords().map(r=>({...r}));
 if(!records.length&&!confirm('当前没有交接资料。仍然生成空白交接包和家人使用指南吗？'))return;
 const pass=prompt('\u001fXUCHENG_SECRET\u001f为独立交接包设置一次性强密码（至少 14 位）。请通过安全渠道交给受托人；不要与交接包放在同一位置。');
 if(!pass)return;
 if(pass.length<14){toast('交接包密码至少 14 位');return}
 const confirmPass=prompt('\u001fXUCHENG_SECRET\u001f请再次输入交接包密码');
 if(pass!==confirmPass){toast('两次密码不一致，未生成交接包');return}
 const handover={format:'XUCHENG-LEGACY-HANDOVER',version:1,createdAt:new Date().toISOString(),owner:vault.profile?.name||'资料所有人',notice:'本资料仅用于辅助交接，不构成遗嘱、继承证明、死亡证明或法定授权。受托人应依法联系相关机构办理。',records,guide:[
 '先确认当地法律要求及相关机构的正式办理流程。',
 '优先处理人身安全、医疗、丧葬及法定通知事项。',
 '联系保险公司核实保单、受益人和理赔材料。',
 '联系银行及金融机构，按其法定程序查询和办理；不要尝试冒用账户登录。',
 '检查手机号、邮箱与数字账户的服务商规则，先保护号码和账户安全，再依法办理转移或注销。',
 '逐项核对订阅、自动扣费、合同、债务和持续性费用，联系服务商办理。',
 '保存办理凭证、机构回执和联系人信息；不要销毁原始合同及证件。',
 '本交接包可能不是最新版本。请核对创建日期，并与其他可信资料交叉验证。'
 ]};
 try{
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt']);
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(handover)));
  const pack={format:'XUCHENG-ENCRYPTED-LEGACY-PACK',version:1,kdf:'PBKDF2-SHA256-600000',cipher:'AES-256-GCM',salt:b64(salt),iv:b64(iv),payload:b64(cipher),createdAt:handover.createdAt};
  download(`XUCHENG-Legacy-Handover-${today()}.xch`,new Blob([JSON.stringify(pack,null,2)],{type:'application/json'}));
  toast('独立加密交接包已生成；请单独安全传递密码');
 }catch(e){toast('交接包生成失败：'+e.message)}
}
async function exportBackup(){const pass=prompt('\u001fXUCHENG_SECRET\u001f为这份备份设置独立密码（至少 10 位）。请离线保存，遗失后无法恢复。');if(!pass)return;if(pass.length<10){toast('备份密码至少 10 位');return}const env=await encryptVault(vault,pass);download(`XUCHENG-backup-${today()}.xuc`,new Blob([JSON.stringify(env,null,2)],{type:'application/json'}));toast('加密备份已生成')}
function importBackup(){
 const input=$('#fileInput');
 input.value='';
 input.onchange=async()=>{
  const file=input.files[0],owner=vault,key=sessionPass;
  if(!file||!owner||!key)return;
  try{
   const envelope=JSON.parse(await file.text());
   const password=prompt('\u001fXUCHENG_SECRET\u001f请输入备份密码');
   if(!password)return;
   const candidate=await decryptVault(envelope,password);
   const ids=new Set();
   for(const item of candidate.items){
    if(typeof item.id!=='string'||!item.id||ids.has(item.id))throw Error('记录标识异常');
    ids.add(item.id);
   }
   if(vault!==owner||!confirm(`恢复将替换当前资料库。备份包含 ${candidate.items.length} 条记录，继续？`))return;
   await queueVaultWrite(async()=>{
    if(vault!==owner)throw Error('资料库已切换');
    const previous=localStorage.getItem(STORE);
    if(previous)localStorage.setItem(STORE+'.previous',previous);
    await writeVault(candidate,key);
    if(vault===owner){
     vault=candidate;
     activeSpaceId=candidate.preferences.activeSpaceId||'personal';
     try{syncNativeReminders()}catch(e){}
    }
   });
   if(vault===candidate){render();toast('备份恢复成功')}
  }catch(error){if(vault===owner)toast('恢复失败，原资料库已保留')}
 };
 input.click();
}
$('#legacyForm').addEventListener('submit',saveLegacy);$('#unlockBtn').addEventListener('click',unlock);$('#masterPassword').addEventListener('keydown',e=>{if(e.key==='Enter')unlock()});$('#lockBtn').addEventListener('click',lock);$('#themeBtn').addEventListener('click',async()=>{vault.preferences.theme=vault.preferences.theme==='dark'?'light':'dark';applyTheme();await persist()});$('#mobileMenu').addEventListener('click',()=>$('#sidebar').classList.toggle('open'));$('#quickTop').addEventListener('click',()=>openQuick());$('#quickForm').addEventListener('submit',saveQuickCapture);
$('#quickDialog').addEventListener('cancel',e=>{if(captureSaving)e.preventDefault()});
$('#captureVoice').addEventListener('click',()=>openQuickAndRecognize(true));
$('#mainNav').addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(b)setView(b.dataset.view)});$('#content').addEventListener('click',async e=>{const v=e.target.closest('[data-view]');if(v){setView(v.dataset.view);return}const d=e.target.closest('[data-domain]');if(d){setView(d.dataset.domain);return}const f=e.target.closest('[data-filter]');if(f){activeFilter=f.dataset.filter;render();return}const a=e.target.closest('[data-action]');if(!a)return;const act=a.dataset.action;if(act==='quick')openQuick(a.dataset.domain||'general',a.dataset.type||'note');if(act==='toggle'){const it=vault.items.find(x=>x.id===a.dataset.id);if(it)it.done=!it.done;await persist();render()}if(act==='delete'){if(confirm('确定删除这条记录？')){window.AndroidBridge?.cancelReminder?.(a.dataset.id);window.AndroidBridge?.cancelReminder?.(a.dataset.id);vault.items=vault.items.filter(x=>x.id!==a.dataset.id);await persist();render()}}if(act==='legacy-add')openLegacyDialog();if(act==='legacy-close')$('#legacyDialog').close();if(act==='legacy-toggle'){const r=vault.legacyRecords.find(x=>x.id===a.dataset.id);if(r)r.verified=!r.verified;await persist();render()}if(act==='legacy-delete'){if(confirm('确定删除这项交接资料？')){window.AndroidBridge?.cancelReminder?.('legacy-'+a.dataset.id);window.AndroidBridge?.cancelReminder?.('legacy-'+a.dataset.id);vault.legacyRecords=vault.legacyRecords.filter(x=>x.id!==a.dataset.id);await persist();render()}}if(act==='legacy-export')exportLegacyHandover();if(act==='legacy-guide')alert('交接准备建议：\\n1. 列出银行及支付账户，记录官方查询渠道，不保存明文密码。\\n2. 汇总保单、被保险人、受益人和理赔入口。\\n3. 列出手机号、邮箱、云盘和重要数字账户。\\n4. 盘点订阅、自动扣费、贷款及合同。\\n5. 指定可信联系人，明确资料开放条件和法律手续。\\n6. 定期导出加密备份，并实际演练恢复。');if(act==='export')exportBackup();if(act==='import')importBackup();if(act==='summary')alert(`当前记录：${vault.items.length} 条\n加密格式：v2\n数据位置：本设备浏览器存储`);if(act==='wipe'&&confirm('此操作不可撤销。请确认已经导出备份。确定清空本地全部数据？')){localStorage.removeItem(STORE);lock()}});
$('#content').addEventListener('click',async e=>{const t=e.target.closest('[data-theme]');if(t){vault.preferences.theme=t.dataset.theme;applyTheme();await persist();toast('主题已更新')}});
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));window.addEventListener('beforeunload',()=>{vault=null;sessionPass=''});
$('#lockIntro').innerHTML=localStorage.getItem(STORE)?'<p class="tiny muted">请输入主密码，解锁本设备上的加密生活空间。</p>':'<p class="tiny muted">首次使用请设置主密码。密码遗失将无法解密本地数据，请先妥善保管。</p>';


// ---- XUCHENG 0.3 capture intelligence and visual analytics ----
function localDay(d=new Date()){const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,'0'),day=String(d.getDate()).padStart(2,'0');return `${y}-${m}-${day}`}
function extractCapture(raw){
 const s=String(raw||'').trim(),low=s.toLowerCase();let domain='general',type='note',amount=null,date=localDay(),confidence='一般';
 const rules=[
  ['body',/(睡眠|睡了|睡觉|步行|精力|压力|满足感|打鼾|呼吸暂停|步数|走路|跑步|骑行|运动|体重|血压|心率|饮食|喝水|疼痛|疲劳)/],
  ['money',/(支出|花了|消费|付款|买了|收入|工资|到账|报销|转账|存款|还款|账单|预算|元钱|块钱)/],
  ['legacy',/(保险|保单|续保|银行卡|银行账户|手机号|手机卡|订阅|会员|自动扣费|遗嘱|交接|受益人|数字资产)/],
  ['homeflow',/(家里|家庭|孩子|学校|物业|水电|维修|缴费|证件|办事|家务|快递)/],
  ['skill',/(练习|学习|训练|课程|练字|绘画|吉他|钢琴|编程|作品|阅读|分钟)/],
  ['mind',/(研究|概念|理论|读书|论文|知识|思考|观点|灵感|认知)/],
  ['relation',/(联系|拜访|朋友|同事|家人|生日|聚会|沟通|回访|感谢)/]
 ];
 for(const [k,re] of rules){if(re.test(s)){domain=k;confidence='较高';break}}
 if(/提醒|记得|别忘|到期|截止|之前|之前要|需要办理|待办|明天要|下周要|必须/.test(s))type=/提醒|到期|截止|别忘/.test(s)?'reminder':'task';
 if(/今天发生|昨天|刚刚|完成了|去了|经历|发生|第一次|纪念/.test(s))type='event';
 const amountMatch=s.match(/(?:￥|¥|人民币)?\s*(\d+(?:\.\d{1,2})?)\s*(元|块|人民币)/);
 if(amountMatch)amount=Number(amountMatch[1]);
 if(/明天/.test(s)){const d=new Date();d.setDate(d.getDate()+1);date=localDay(d)}
 else if(/后天/.test(s)){const d=new Date();d.setDate(d.getDate()+2);date=localDay(d)}
 else if(/昨天/.test(s)){const d=new Date();d.setDate(d.getDate()-1);date=localDay(d)}
 else {const m=s.match(/(20\d{2})[年./-](\d{1,2})[月./-](\d{1,2})日?/);if(m)date=`${m[1]}-${String(m[2]).padStart(2,'0')}-${String(m[3]).padStart(2,'0')}`}
 const metadata={};
 if(domain==='money'&&amount!==null)metadata.direction=/(收入|工资|到账|报销|退款|收款)/.test(s)?'income':'expense';
 const sleep=s.match(/睡(?:了)?\s*(\d+(?:\.\d+)?)\s*小时/);if(sleep)metadata.sleepHours=Number(sleep[1]);
 const weight=s.match(/体重\s*(\d+(?:\.\d+)?)\s*(?:kg|公斤)?/i);if(weight)metadata.weightKg=Number(weight[1]);
 const steps=s.match(/(\d{3,6})\s*步/);if(steps)metadata.steps=Number(steps[1]);
 const distance=s.match(/(\d+(?:\.\d+)?)\s*(公里|km)/i);if(distance)metadata.distanceKm=Number(distance[1]);
 const minutes=s.match(/(\d+)\s*分钟/);if(minutes)metadata.minutes=Number(minutes[1]);
 if(domain==='money'&&amount!==null)metadata.amount=amount;
 return {domain,type,date,amount,metadata,confidence};
}
function domainPrompt(k){return ({body:'可以先记录昨晚睡眠、今天活动、体重或身体感受。序程会逐步形成个人趋势，不作医疗诊断。',money:'记录收入、支出、固定费用、债务和预算。金额与收支方向会自动提炼，形成现金流视图。',homeflow:'记录家庭日程、证件期限、设备维护、缴费和需要协同的事务。',skill:'记录练习时长、学习主题、作品和阶段目标，观察投入与成果。',mind:'记录阅读、概念、问题、论据和自己的思考，逐步形成可检索的知识脉络。',relation:'记录联系人、互动、承诺和重要日期，避免关系维护完全依赖记忆。'}[k]||'从一条真实生活记录开始。')}
function analyticsPanel(){
 const items=vault.items||[],now=new Date(),days=[];
 for(let i=6;i>=0;i--){const d=new Date(now);d.setDate(d.getDate()-i);const key=localDay(d);days.push({key,label:`${d.getMonth()+1}/${d.getDate()}`,count:items.filter(x=>x.date===key).length})}
 const max=Math.max(1,...days.map(x=>x.count)),total=items.length,active=days.filter(x=>x.count>0).length;
 const bars=days.map(x=>`<div class="week-col"><b>${x.count||''}</b><i style="height:${Math.max(4,x.count/max*72)}px"></i><small>${x.label}</small></div>`).join('');
 const taskDone=items.filter(x=>x.type==='task'&&x.done).length,tasks=items.filter(x=>x.type==='task').length;
 return `<section class="panel analytics-panel"><div class="panel-head"><div><p class="eyebrow">PERSONAL INSIGHTS</p><h3>生活状态 · 可视化观察</h3></div><span class="pill">基于真实记录</span></div><div class="analytics-grid"><div class="trend-block"><div class="trend-heading"><b>近 7 天记录节奏</b><small>${active} 天有记录</small></div><div class="week-chart">${bars}</div><p class="empty-hint">记录频率只反映使用情况，不代表生活质量或健康水平。</p></div><div class="insight-metrics"><div><small>累计记录</small><b>${total}</b></div><div><small>待办完成</small><b>${tasks?Math.round(taskDone/tasks*100):0}%</b></div><div><small>连续记录</small><b>${active}/7 天</b></div></div></div></section>`;
}
function domainWorkspace(k,items){
 const count=items.length,meta=items.map(x=>x.metadata||{}),latest=items.slice().sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).slice(0,5);
 if(k==='body'){
  const sleep=meta.filter(x=>Number.isFinite(x.sleepHours)).map(x=>x.sleepHours),weight=meta.filter(x=>Number.isFinite(x.weightKg)).map(x=>x.weightKg),steps=meta.filter(x=>Number.isFinite(x.steps)).map(x=>x.steps);
  const avg=sleep.length?(sleep.reduce((a,b)=>a+b,0)/sleep.length).toFixed(1):'—';
  return `<div class="grid domain-kpis"><div class="panel stat-card"><small>睡眠记录均值</small><b>${avg}${sleep.length?' 小时':''}</b><span>${sleep.length} 条有效记录</span></div><div class="panel stat-card"><small>最近体重</small><b>${weight.length?weight[weight.length-1]+' kg':'—'}</b><span>记录 ${weight.length} 次</span></div><div class="panel stat-card"><small>步数记录</small><b>${steps.length?steps[steps.length-1].toLocaleString():'—'}</b><span>不等同设备自动采集</span></div></div><section class="panel domain-insight"><h3>身体趋势观察</h3>${sleep.length?miniBars(sleep,'睡眠小时'):'<p class="empty-hint">尝试语音记录：“昨晚睡了 6.5 小时，今天走了 4200 步”。自动提炼后可观察趋势。</p>'}<p class="privacy-note">健康数据仅作个人记录与趋势观察，不作诊断或治疗建议。</p></section>`;
 }
 if(k==='money'){
  const money=items.filter(x=>x.amount!=null),income=money.filter(x=>x.metadata?.direction==='income').reduce((s,x)=>s+Number(x.amount),0),expense=money.filter(x=>x.metadata?.direction!=='income').reduce((s,x)=>s+Number(x.amount),0);
  return `<div class="grid domain-kpis"><div class="panel stat-card"><small>收入记录合计</small><b>${moneyFmt(income)}</b><span>已识别 ${money.filter(x=>x.metadata?.direction==='income').length} 笔</span></div><div class="panel stat-card"><small>支出记录合计</small><b>${moneyFmt(expense)}</b><span>已识别 ${money.filter(x=>x.metadata?.direction!=='income').length} 笔</span></div><div class="panel stat-card"><small>记录净额</small><b>${moneyFmt(income-expense)}</b><span>仅统计已录金额，不代表完整账户余额</span></div></div><section class="panel domain-insight"><h3>收支结构</h3>${money.length?`<div class="money-compare"><div><span>收入</span><i><b style="width:${income+expense?income/(income+expense)*100:0}%"></b></i><strong>${moneyFmt(income)}</strong></div><div><span>支出</span><i><b style="width:${income+expense?expense/(income+expense)*100:0}%"></b></i><strong>${moneyFmt(expense)}</strong></div></div>`:'<p class="empty-hint">试着说：“今天午餐花了 38 元”或“工资到账 12000 元”。金额和收支方向会自动提炼。</p>'}<p class="privacy-note">这是手工记录汇总，尚未连接银行、微信或支付宝账单。</p></section>`;
 }
 if(k==='skill'){
  const minutes=meta.reduce((s,x)=>s+(Number(x.minutes)||0),0),practice=meta.filter(x=>x.minutes).length;
  return `<div class="grid domain-kpis"><div class="panel stat-card"><small>累计练习</small><b>${Math.round(minutes/60*10)/10} 小时</b><span>${practice} 条含时长记录</span></div><div class="panel stat-card"><small>学习与作品记录</small><b>${count}</b><span>持续积累过程证据</span></div><div class="panel stat-card"><small>最近一次练习</small><b>${latest[0]?fmtDate(latest[0].date):'—'}</b><span>以记录日期为准</span></div></div><section class="panel domain-insight"><h3>练习建议</h3><p class="empty-hint">每次记录尽量包含：练习主题、时长、完成内容、遇到的问题和下一步。序程将以累计投入与作品证据呈现成长，而非单纯打卡。</p></section>`;
 }
 if(k==='mind')return `<div class="grid domain-kpis"><div class="panel stat-card"><small>思考与知识记录</small><b>${count}</b><span>概念、阅读、研究与问题</span></div><div class="panel stat-card"><small>近期新增</small><b>${items.filter(x=>Date.now()-new Date(x.createdAt).getTime()<30*86400000).length}</b><span>过去 30 天</span></div><div class="panel stat-card"><small>建议组织方式</small><b>问题 → 证据</b><span>保留来源与待验证判断</span></div></div><section class="panel domain-insight"><h3>认知记录模板</h3><p class="empty-hint">记录一个问题、当前解释、支持证据、反例、尚不确定之处和下一步验证。后续可扩展概念关系与来源管理。</p></section>`;
 if(k==='relation')return `<div class="grid domain-kpis"><div class="panel stat-card"><small>互动记录</small><b>${count}</b><span>关系维护的事实依据</span></div><div class="panel stat-card"><small>待办承诺</small><b>${items.filter(x=>(x.type==='task'||x.type==='reminder')&&!x.done).length}</b><span>尚未完成的联系事项</span></div><div class="panel stat-card"><small>建议</small><b>及时回应</b><span>尊重边界，不做机械打卡</span></div></div>`;
 return `<div class="grid domain-kpis"><div class="panel stat-card"><small>事务记录</small><b>${count}</b><span>家庭与日常行政</span></div><div class="panel stat-card"><small>未完成事项</small><b>${items.filter(x=>(x.type==='task'||x.type==='reminder')&&!x.done).length}</b><span>需要处理或确认</span></div><div class="panel stat-card"><small>最近更新</small><b>${latest[0]?fmtDate(latest[0].date):'—'}</b><span>按记录时间排序</span></div></div>`;
}
function miniBars(values,label){const max=Math.max(...values,1);return `<div class="mini-bars">${values.slice(-10).map((v,i)=>`<div><i style="height:${Math.max(5,v/max*54)}px"></i><small>${v}</small></div>`).join('')}</div><p class="empty-hint">${label} · 最近 ${Math.min(values.length,10)} 条</p>`}
function renderExtraction(){
 const text=$('#quickText')?.value||'',p=extractCapture(text);if(!text.trim()){ $('#extractState').textContent='等待输入';$('#extractChips').innerHTML='<span class="extract-placeholder">输入或说出内容后，自动识别领域、类型、日期和金额</span>';return}
 if(p.domain!=='general'||$('#quickDomain').value==='general')$('#quickDomain').value=p.domain;$('#quickType').value=p.type;if(!captureManualFields.has('quickDate'))$('#quickDate').value=p.date;if(!captureManualFields.has('quickAmount'))$('#quickAmount').value=p.amount??'';
 const labels={general:'生活',body:'BodyFix 身体',money:'MoneyFlow 财务',legacy:'Legacy 交接',homeflow:'HomeFlow 家庭',skill:'SkillGarden 技能',mind:'MindForge 认知',relation:'Relation 关系'};
 const typeNames={note:'随手记录',task:'待办',event:'人生事件',reminder:'提醒'};
 const chips=[labels[p.domain]||'生活',typeNames[p.type]||'随手记录',p.date,...(p.amount!==null?[`金额 ¥${p.amount}`]:[]),`识别置信：${p.confidence}`,...Object.entries(p.metadata).map(([k,v])=>({sleepHours:`睡眠 ${v} 小时`,weightKg:`体重 ${v} kg`,steps:`步数 ${v}`,distanceKm:`距离 ${v} km`,minutes:`时长 ${v} 分钟`,direction:v==='income'?'收入':'支出'}[k]||`${k} ${v}`))];
 $('#extractState').textContent='已完成本地提炼 · 可手动修改';$('#extractChips').innerHTML=chips.map(x=>`<span class="extract-chip">${escapeHtml(x)}</span>`).join('');
}
// 0.3 voice buttons removed; native voice is bound to the bottom-center long-press gesture.

// Dock capture click/long-press is bound by the 1.0 gesture controller.
$('#mobileDock')?.addEventListener('click',e=>{const b=e.target.closest('[data-dock-view]');if(!b)return;setView(b.dataset.dockView);document.querySelectorAll('.dock-item').forEach(x=>x.classList.toggle('active',x===b))});



// ================= XUCHENG OS 1.0 =================
function itemLabel(it){return it.text||it.title||'未命名记录'}
function domainName(k){return domains[k]?.name||'生活记录'}
function setView(view){
 currentView=view;
 document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
 const names={home:'生活驾驶舱',timeline:'人生时间轴',inbox:'通知与待办',analytics:'统计分析',settings:'系统设置'};
 $('#crumbTitle').textContent=domains[view]?.name||names[view]||view;
 $('#sidebar').classList.remove('open');render();
}
function render(){
 if(!vault)return;
 const items=currentItems();
 const open=items.filter(i=>(i.type==='task'||i.type==='reminder')&&!i.done).length;
 $('#navBadge').textContent=open;$('#navBadge').classList.toggle('hidden',!open);
 const views={home:homeView,body:()=>moduleView('body'),money:()=>moduleView('money'),legacy:()=>moduleView('legacy'),homeflow:()=>moduleView('homeflow'),skill:()=>moduleView('skill'),mind:()=>moduleView('mind'),relation:()=>moduleView('relation'),timeline:timelineView,inbox:inboxView,analytics:analyticsView,settings:settingsView};
 $('#content').innerHTML=(views[currentView]||homeView)();
 document.querySelectorAll('.dock-item').forEach(x=>x.classList.toggle('active',x.dataset.dockView===currentView));
}
function moduleView(k){
 if(k==='legacy')return legacyView();
 const d=domains[k],items=currentItems().filter(i=>itemDomains(i).includes(k));
 const insight=domainWorkspace(k,items);
 return `<div class="view-header"><div><p class="eyebrow">PERSONAL DOMAIN / ${d.name.toUpperCase()}</p><h1>${d.icon} ${d.name}</h1><p>${d.desc}</p></div><button class="primary" data-action="quick" data-domain="${k}">＋ 记录</button></div>${insight}<div class="section-title"><div><h2>最近记录</h2><p>同一条记录可以同时属于多个生活领域</p></div><span class="pill">${items.length} 条</span></div>${items.length?`<div class="data-list">${items.slice().sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).map(itemRow).join('')}</div>`:`<div class="panel empty-state"><div class="empty-symbol">${d.icon}</div><h3>还没有${d.cn}记录</h3><p>${domainPrompt(k)}</p><button class="primary" data-action="quick" data-domain="${k}">开始记录</button></div>`}`;
}
function itemRow(it){
 const isTask=it.type==='task'||it.type==='reminder';
 const tags=itemDomains(it).map(k=>domains[k]?.name||'生活').join(' · ');
 const extra=it.amount!=null?` · ${moneyFmt(Number(it.amount))}${it.metadata?.direction==='income'?'收入':it.metadata?.direction==='expense'?'支出':''}`:'';
 const status=isTask?(it.done?`<span class="task-status done">已办结</span>`:`<span class="task-status pending">待处理</span>`):'';
 return `<article class="data-row ${it.done?'is-done':''}"><div class="data-row-main">${isTask?`<button class="task-check ${it.done?'checked':''}" data-action="${it.done?'reopen':'complete'}" data-id="${it.id}" aria-label="${it.done?'恢复任务':'办结任务'}">${it.done?'✓':''}</button>`:''}<div class="data-row-copy"><b>${escapeHtml(itemLabel(it))}</b><small>${fmtDate(it.date)} · ${tags} · ${{note:'记录',task:'待办',event:'事件',reminder:'提醒',legacy:'交接'}[it.type]||'记录'}${extra}</small>${it.completionReply?`<p class="completion-reply">办结回复：${escapeHtml(it.completionReply)}</p>`:''}</div></div><div class="data-row-actions">${status}${isTask&&!it.done?`<button class="secondary" data-action="complete" data-id="${it.id}">办结</button>`:''}<button class="icon-btn" data-action="delete" data-id="${it.id}" title="删除">×</button></div></article>`;
}
function timelineView(){
 let items=[...currentItems(),...currentLegacyRecords().map(x=>({id:x.id,text:x.title,domain:'legacy',domains:['legacy'],type:'legacy',date:x.dueDate||String(x.createdAt||'').slice(0,10),createdAt:x.createdAt||''}))].sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.createdAt).localeCompare(String(a.createdAt)));
 if(activeFilter!=='all')items=items.filter(i=>itemDomains(i).includes(activeFilter));
 return `<div class="view-header"><div><p class="eyebrow">LIFE TIMELINE</p><h1>人生时间轴</h1><p>同一件事可以连接身体、财务、家庭、关系和人生交接等多个维度。</p></div><button class="primary" data-action="quick" data-type="event">＋ 记录事件</button></div><div class="timeline-filters"><button class="filter-chip ${activeFilter==='all'?'active':''}" data-filter="all">全部领域</button>${Object.keys(domains).map(k=>`<button class="filter-chip ${activeFilter===k?'active':''}" data-filter="${k}">${domains[k].name}</button>`).join('')}</div><section class="panel timeline-panel">${items.length?items.map(itemRow).join(''):'<div class="empty-state"><h3>时间轴还没有记录</h3><p>从一条真实生活记录开始。</p></div>'}</section>`;
}
function inboxView(){
 const items=currentItems().filter(i=>i.type==='task'||i.type==='reminder').sort((a,b)=>(a.done?1:0)-(b.done?1:0)||String(a.dueAt||a.date).localeCompare(String(b.dueAt||b.date)));
 const open=items.filter(x=>!x.done),done=items.filter(x=>x.done);
 return `<div class="view-header"><div><p class="eyebrow">INBOX & ACTIONS</p><h1>通知与待办</h1><p>每项任务都保留完成状态、办结时间和办结回复。</p></div><button class="primary" data-action="quick" data-type="task">＋ 新建待办</button></div><div class="task-summary"><div><b>${open.length}</b><small>待处理</small></div><div><b>${done.length}</b><small>已办结</small></div><div><b>${items.filter(x=>x.type==='reminder'&&!x.done).length}</b><small>提醒事项</small></div></div><div class="section-title"><div><h2>待处理</h2><p>优先处理明确承诺和有期限的事项</p></div></div>${open.length?`<div class="data-list">${open.map(itemRow).join('')}</div>`:'<div class="panel empty-state"><h3>当前没有待办</h3><p>把需要记住的事情交给序程。</p></div>'}<div class="section-title"><div><h2>办结记录</h2><p>保留结果与处理说明，形成可追溯记录</p></div></div>${done.length?`<div class="data-list">${done.map(itemRow).join('')}</div>`:'<p class="empty-hint">尚无办结记录。</p>'}`;
}
function legacyView(){
 const records=currentLegacyRecords().slice().sort((a,b)=>(a.dueDate||'9999').localeCompare(b.dueDate||'9999'));
 const relatedItems=currentItems().filter(x=>itemDomains(x).includes('legacy')).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
 const subscriptions=records.filter(x=>x.kind==='subscription');
 const recurring=subscriptions.reduce((s,x)=>s+(Number(x.amount)||0)*(x.cadence==='monthly'?12:x.cadence==='quarterly'?4:x.cadence==='weekly'?52:1),0);
 const upcoming=records.filter(x=>x.dueDate).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)).slice(0,5);
 return `<div class="view-header"><div><p class="eyebrow">LEGACY & LIFE CONTINUITY</p><h1>人生交接与连续性保障</h1><p>重要账户、保险、资金、手机号、订阅、债务、数字资产和未完成事务。</p></div><button class="primary" data-action="legacy-add">＋ 添加交接资料</button></div><div class="grid stats-grid"><div class="panel stat-card"><div class="stat-label">交接资料</div><div class="stat-value">${records.length}</div><div class="stat-note">当前空间</div></div><div class="panel stat-card"><div class="stat-label">年度持续费用</div><div class="stat-value">${moneyFmt(recurring)}</div><div class="stat-note">按已登记订阅估算</div></div><div class="panel stat-card"><div class="stat-label">近期重要日期</div><div class="stat-value">${upcoming.length}</div><div class="stat-note">需要核对和处理</div></div><div class="panel stat-card"><div class="stat-label">交接相关任务</div><div class="stat-value">${relatedItems.filter(x=>!x.done).length}</div><div class="stat-note">待办和提醒</div></div></div><section class="panel setting-card"><h3>交接准备检查</h3><p>账号线索、资产负债、保险受益人、手机号码、持续订阅、重要文件、可信联系人、数据备份与恢复演练。不要在这里保存明文密码、验证码、银行卡完整号码或私钥。</p><div class="setting-buttons"><button class="secondary" data-action="legacy-guide">查看办理指引</button><button class="secondary" data-action="legacy-export">生成独立加密交接包</button></div></section><div class="section-title"><div><h2>近期重要日期</h2><p>保险续保、证件期限、订阅续费和合同节点</p></div></div>${upcoming.length?`<div class="data-list">${upcoming.map(x=>`<div class="data-row"><div><b>${escapeHtml(x.title)}</b><small>${legacyKinds[x.kind]||'交接资料'} · ${fmtDate(x.dueDate)}</small></div><span class="pill">${x.verified?'已核对':'待核对'}</span></div>`).join('')}</div>`:'<p class="empty-hint">登记保险、合同和订阅的重要日期后，这里会形成到期视图。</p>'}<div class="section-title"><div><h2>交接资料库</h2><p>可核对、更新、删除和独立加密导出</p></div></div>${records.length?`<div class="legacy-grid">${records.map(legacyCard).join('')}</div>`:'<div class="panel empty-state"><h3>还没有交接资料</h3><p>先从保险、银行账户、手机号和持续订阅开始。</p><button class="primary" data-action="legacy-add">添加第一项</button></div>'}<div class="section-title"><div><h2>交接相关行动</h2><p>一条提醒可以同时关联 Legacy、MoneyFlow 和 HomeFlow</p></div></div>${relatedItems.length?`<div class="data-list">${relatedItems.map(itemRow).join('')}</div>`:'<p class="empty-hint">例如“下周三联系保险公司续保”会自动关联 Legacy。</p>'}`;
}
function homeView(){
 const items=currentItems(),tasks=items.filter(x=>(x.type==='task'||x.type==='reminder')&&!x.done);
 const recent=items.slice().sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).slice(0,6);
 const noteCount=items.filter(x=>x.type==='note').length,done=items.filter(x=>x.done).length;
 const activeSpace=vault.spaces?.find(x=>x.id===activeSpaceId)?.name||'个人空间';
 return `<div class="welcome"><div><p class="eyebrow">YOUR LIFE, IN ORDER</p><h1>生活有序，从容开始。</h1><p>${activeSpace} · 先看见，再整理，然后一步一步来。</p></div><div class="date-label"><b>${new Date().toLocaleDateString('zh-CN',{weekday:'long',year:'numeric',month:'long',day:'numeric'})}</b>个人生活驾驶舱</div></div><div class="grid hero-grid"><section class="panel ai-panel"><p class="eyebrow">XUCHENG DAILY BRIEFING</p><h2>今日简报 · 重要事项与生活线索</h2><p>${items.length?`当前空间已记录 ${items.length} 条信息。${tasks.length?`有 ${tasks.length} 项待处理事项。`:'当前没有待处理事项。'} 序程优先呈现你明确记录的事实，不擅自推断你的生活质量。`:'这里将汇总重要事项、近期变化和待关注风险。先添加一条记录，序程就能开始组织你的生活。'}</p><div class="ai-foot"><span></span> 本地结构化摘要 · AI Provider 可在系统设置中配置</div></section><section class="panel focus-panel"><div class="panel-head"><h3>今天值得留意</h3><small>重要事项优先</small></div><div class="focus-list">${tasks.slice(0,4).map(t=>`<div class="focus-row"><div class="focus-icon">${iconFor(t.domain)}</div><div><b>${escapeHtml(itemLabel(t))}</b><small>${itemDomains(t).map(domainName).join(' · ')} · ${fmtDate(t.date)}</small></div></div>`).join('')||'<div class="focus-row"><div class="focus-icon">✧</div><div><b>给今天留一点余地</b><small>没有待处理事项，保持从容即可</small></div></div>'}</div></section></div><div class="grid stats-grid"><div class="panel stat-card"><div class="stat-label">全部记录</div><div class="stat-value">${items.length}</div><div class="stat-note">当前空间</div></div><div class="panel stat-card"><div class="stat-label">待处理</div><div class="stat-value">${tasks.length}</div><div class="stat-note">有明确行动的事项</div></div><div class="panel stat-card"><div class="stat-label">已办结</div><div class="stat-value">${done}</div><div class="stat-note">保留办结回复</div></div><div class="panel stat-card"><div class="stat-label">随手记录</div><div class="stat-value">${noteCount}</div><div class="stat-note">观察、想法与日常</div></div></div>${analyticsPanel()}<div class="section-title"><div><h2>生活领域</h2><p>一件事可以横跨多个领域，序程保留这些关联</p></div><button class="text-link" data-view="analytics">完整统计 →</button></div><div class="grid domains-grid">${['body','money','legacy','homeflow','skill','mind','relation'].filter(k=>vault.preferences.modules?.[k]!==false).map(cardDomain).join('')}</div><div class="grid lower-grid"><section class="panel activity-panel"><div class="panel-head"><h3>最近发生</h3><button class="text-link" data-view="timeline">完整时间轴 →</button></div>${recent.length?`<div class="data-list">${recent.map(itemRow).join('')}</div>`:'<p class="empty-hint">记录后会出现在这里。</p>'}</section><section class="panel chart-panel"><div class="panel-head"><h3>领域分布</h3><button class="text-link" data-view="analytics">深入分析 →</button></div>${domainChart()}</section></div>`;
}
function domainChart(){
 const items=currentItems(),total=items.length;
 if(!total)return '<p class="empty-hint">开始记录后，这里会呈现各生活领域的真实数据分布。</p>';
 return `<div class="domain-bars">${Object.keys(domains).map(k=>{const n=items.filter(i=>itemDomains(i).includes(k)).length,p=Math.round(n/total*100);return `<div class="domain-bar-row"><span>${domains[k].icon} ${domains[k].name}</span><div class="domain-bar-track"><i style="width:${p}%"></i></div><b>${n}</b></div>`}).join('')}</div><p class="empty-hint">一条多领域记录会分别计入关联领域，因此各领域比例之和可能超过 100%。</p>`;
}
function analyticsPanel(){
 const items=currentItems(),now=new Date(),days=[];
 for(let i=6;i>=0;i--){const d=new Date(now);d.setDate(d.getDate()-i);const key=localDay(d);days.push({key,label:`${d.getMonth()+1}/${d.getDate()}`,count:items.filter(x=>x.date===key).length})}
 const max=Math.max(1,...days.map(x=>x.count)),active=days.filter(x=>x.count>0).length;
 const bars=days.map(x=>`<div class="week-col"><b>${x.count||''}</b><i style="height:${Math.max(4,x.count/max*72)}px"></i><small>${x.label}</small></div>`).join('');
 const tasks=items.filter(x=>x.type==='task'||x.type==='reminder'),done=tasks.filter(x=>x.done).length;
 return `<section class="panel analytics-panel"><div class="panel-head"><div><p class="eyebrow">PERSONAL INSIGHTS</p><h3>生活状态 · 可视化观察</h3></div><button class="text-link" data-view="analytics">详细分析 →</button></div><div class="analytics-grid"><div class="trend-block"><div class="trend-heading"><b>近 7 天记录节奏</b><small>${active} 天有记录</small></div><div class="week-chart">${bars}</div><p class="empty-hint">记录频率不代表生活质量，仅反映记录活动。</p></div><div class="insight-metrics"><div><small>累计记录</small><b>${items.length}</b></div><div><small>待办完成率</small><b>${tasks.length?Math.round(done/tasks.length*100):0}%</b></div><div><small>活跃天数</small><b>${active}/7</b></div></div></div></section>`;
}
function analyticsView(){
 const items=currentItems(),range=analyticsRangeDays,cut=new Date();cut.setDate(cut.getDate()-range+1);const from=localDay(cut);
 const filtered=items.filter(x=>x.date>=from);
 const tasks=filtered.filter(x=>x.type==='task'||x.type==='reminder'),done=tasks.filter(x=>x.done).length;
 const money=filtered.filter(x=>x.amount!=null),income=money.filter(x=>x.metadata?.direction==='income').reduce((s,x)=>s+Number(x.amount),0),expense=money.filter(x=>x.metadata?.direction!=='income').reduce((s,x)=>s+Number(x.amount),0);
 const body=filtered.filter(x=>itemDomains(x).includes('body')),sleep=body.filter(x=>Number.isFinite(x.metadata?.sleepHours)).map(x=>x.metadata.sleepHours),steps=body.filter(x=>Number.isFinite(x.metadata?.steps)).map(x=>x.metadata.steps);
 const counts=Object.keys(domains).map(k=>({k,n:filtered.filter(x=>itemDomains(x).includes(k)).length}));
 const tagCounts={};filtered.forEach(x=>(x.tags||[]).forEach(t=>tagCounts[t]=(tagCounts[t]||0)+1));
 const tagRows=Object.entries(tagCounts).sort((a,b)=>b[1]-a[1]).slice(0,10);
 const buckets=[];const bucketCount=range<=30?7:range<=90?12:12;const step=Math.ceil(range/bucketCount);
 for(let i=0;i<bucketCount;i++){const start=new Date();start.setDate(start.getDate()-(range-1)+i*step);const end=new Date(start);end.setDate(end.getDate()+step);const label=`${start.getMonth()+1}/${start.getDate()}`;const n=filtered.filter(x=>x.date>=localDay(start)&&x.date<localDay(end)).length;buckets.push({label,n})}
 const max=Math.max(1,...buckets.map(x=>x.n));
 const trend=buckets.map(x=>`<div class="analytics-bar"><i style="height:${Math.max(4,x.n/max*92)}px"></i><b>${x.n}</b><small>${x.label}</small></div>`).join('');
 return `<div class="view-header"><div><p class="eyebrow">PERSONAL ANALYTICS</p><h1>生活统计分析</h1><p>基于你实际记录的事实，观察投入、变化和完成情况，不进行人生排名。</p></div></div><div class="analytics-range">${[7,30,90,365].map(n=>`<button class="filter-chip ${range===n?'active':''}" data-analytics-range="${n}">${n===365?'一年':n+'天'}</button>`).join('')}</div><div class="grid analytics-kpis"><div class="panel stat-card"><small>记录数量</small><b>${filtered.length}</b><span>统计区间内</span></div><div class="panel stat-card"><small>任务完成率</small><b>${tasks.length?Math.round(done/tasks.length*100):0}%</b><span>${done}/${tasks.length} 项</span></div><div class="panel stat-card"><small>收入记录</small><b>${moneyFmt(income)}</b><span>仅统计已录金额</span></div><div class="panel stat-card"><small>支出记录</small><b>${moneyFmt(expense)}</b><span>仅统计已录金额</span></div></div><div class="grid analytics-two"><section class="panel analytics-card"><div class="panel-head"><h3>记录活动趋势</h3><small>按区间分桶</small></div><div class="analytics-chart">${trend}</div></section><section class="panel analytics-card"><div class="panel-head"><h3>生活领域分布</h3><small>多标签计数</small></div>${counts.map(x=>`<div class="domain-bar-row"><span>${domains[x.k].name}</span><div class="domain-bar-track"><i style="width:${Math.min(100,x.n/Math.max(1,filtered.length)*100)}%"></i></div><b>${x.n}</b></div>`).join('')}</section><section class="panel analytics-card"><div class="panel-head"><h3>收支分析</h3><small>已录金额</small></div><div class="money-compare"><div><span>收入</span><i><b style="width:${income+expense?income/(income+expense)*100:0}%"></b></i><strong>${moneyFmt(income)}</strong></div><div><span>支出</span><i><b style="width:${income+expense?expense/(income+expense)*100:0}%"></b></i><strong>${moneyFmt(expense)}</strong></div></div><h2 class="analytics-balance">${moneyFmt(income-expense)}</h2><small>已记录净额，不代表完整账户余额</small></section><section class="panel analytics-card"><div class="panel-head"><h3>身体观测</h3><small>仅作自我观察</small></div><div class="body-insight-grid"><div><b>${sleep.length?(sleep.reduce((a,b)=>a+b,0)/sleep.length).toFixed(1)+'h':'—'}</b><small>平均睡眠</small></div><div><b>${steps.length?Math.round(steps.reduce((a,b)=>a+b,0)/steps.length).toLocaleString():'—'}</b><small>平均步数记录</small></div></div><div class="quality-rows">${[['energy','精力'],['stress','压力'],['interest','兴趣'],['satisfaction','满足感'],['mood','心情']].map(([k,n])=>{const a=filtered.map(x=>x.metadata?.[k]).filter(Number.isFinite);return `<div><span>${n}主观评分均值</span><b>${a.length?(a.reduce((s,v)=>s+v,0)/a.length).toFixed(1)+'/10':'—'}</b></div>`}).join('')}</div><p class="empty-hint">主观评分是用户自我感受，不与他人比较，不代替医学评估。</p></section><section class="panel analytics-card"><div class="panel-head"><h3>高频标签</h3><small>前 10 项</small></div>${tagRows.length?`<div class="tag-frequency">${tagRows.map(([t,n])=>`<span>${escapeHtml(t)} <b>${n}</b></span>`).join('')}</div>`:'<p class="empty-hint">自然语言记录中的标签会在这里汇总。</p>'}</section><section class="panel analytics-card"><div class="panel-head"><h3>数据质量与完整性</h3><small>辅助复盘</small></div><div class="quality-rows"><div><span>含领域归属</span><b>${filtered.filter(x=>itemDomains(x).some(k=>k!=='general')).length}/${filtered.length}</b></div><div><span>含结构化属性</span><b>${filtered.filter(x=>Object.keys(x.metadata||{}).length>0).length}/${filtered.length}</b></div><div><span>含办结回复</span><b>${filtered.filter(x=>x.done&&x.completionReply).length}/${done}</b></div></div></section></div>`;
}
function openQuick(domain='general',type='note',prefill=''){
 if(!vault)return;
 if(captureSaving)return;
 $('#quickSaveStatus').textContent='';
 captureDomains=new Set(domain&&domain!=='general'?[domain]:[]);
 captureParsed=null;captureManualType=false;captureManualDomains=false;captureManualFields.clear();captureInitialDomain=domain;captureInitialType=type;
 $('#quickText').value=prefill||'';
 $('#quickDomain').value=domain||'general';$('#quickType').value=type||'note';
 $('#quickDate').value=today();$('#quickTime').value='';$('#quickAmount').value='';$('#quickTags').value='';$('#quickPriority').value='normal';
 document.querySelectorAll('[data-capture-type]').forEach(x=>x.classList.toggle('active',x.dataset.captureType===(type||'note')));
 $('#extractState').textContent='等待识别';
 renderExtraction();
 if(!$('#quickDialog').open)$('#quickDialog').showModal();
 setTimeout(()=>$('#quickText').focus(),prefill?80:180);
}
function extractCapture(raw){
 const s=String(raw||'').trim();let domainsFound=[];
 const rules=[
  ['body',/(睡眠|睡了|睡觉|步行|精力|压力|满足感|打鼾|呼吸暂停|步数|走路|跑步|骑行|运动|体重|血压|心率|饮食|喝水|疼痛|疲劳|体检|用药|散步)/],
  ['money',/(支出|花了|消费|付款|买了|收入|工资|到账|报销|转账|存款|还款|账单|预算|元钱|块钱|订阅费|保费)/],
  ['legacy',/(保险|保单|续保|银行卡|银行账户|手机号|手机卡|订阅|会员|自动扣费|遗嘱|交接|受益人|数字资产|云盘账号|邮箱账号)/],
  ['homeflow',/(家里|家庭|孩子|学校|物业|水电|维修|缴费|证件|办事|家务|快递|房屋|车辆|家电)/],
  ['skill',/(练习|学习|训练|课程|练字|绘画|吉他|钢琴|编程|作品|阅读|分钟|技能|训练计划)/],
  ['mind',/(研究|概念|理论|读书|论文|知识|思考|观点|灵感|认知|资料|问题|证据)/],
  ['relation',/(联系|拜访|朋友|同事|家人|生日|聚会|沟通|回访|感谢|同学|客户|联系人)/]
 ];
 for(const [k,re] of rules)if(re.test(s))domainsFound.push(k);
 if(!domainsFound.length)domainsFound=['general'];
 let type='note';
 if(/提醒我|提醒一下|到期|续保|截止|别忘了|记得在|通知我/.test(s))type='reminder';
 else if(/需要|计划|准备|安排|待办|去办|联系.*(一下|处理)|完成之前/.test(s))type='task';
 else if(/发生了|完成了|去了|经历|第一次|今天.*(了|过)|昨天.*(了|过)/.test(s))type='event';
 const amountMatch=s.match(/(?:￥|¥|人民币)?\s*(\d+(?:\.\d{1,2})?)\s*(元|块|人民币)/);const amount=amountMatch?Number(amountMatch[1]):null;
 let date=localDay(),explicitDate=false;
 const dayOffset=/后天/.test(s)?2:/明天/.test(s)?1:/昨天/.test(s)?-1:0;
 if(dayOffset){const d=new Date();d.setDate(d.getDate()+dayOffset);date=localDay(d);explicitDate=true}
 const dateMatch=s.match(/(20\d{2})[年./-](\d{1,2})[月./-](\d{1,2})日?/);
 if(dateMatch){date=`${dateMatch[1]}-${String(dateMatch[2]).padStart(2,'0')}-${String(dateMatch[3]).padStart(2,'0')}`;explicitDate=true}
 const weekMatch=s.match(/下周([一二三四五六日天])/);
 if(weekMatch){const map={一:1,二:2,三:3,四:4,五:5,六:6,日:0,天:0};const d=new Date();let diff=(map[weekMatch[1]]-d.getDay()+7)%7;if(diff===0)diff=7;d.setDate(d.getDate()+diff);date=localDay(d);explicitDate=true}
 let time='';const timeMatch=s.match(/(上午|早上|中午|下午|晚上)?\s*(\d{1,2})(?:[:：点时])\s*(\d{1,2})?分?/);
 if(timeMatch&&/(上午|早上|中午|下午|晚上)|\d{1,2}[:：]\d{2}/.test(s)){let h=Number(timeMatch[2]),m=Number(timeMatch[3]||0);if(['下午','晚上'].includes(timeMatch[1])&&h<12)h+=12;if(['上午','早上'].includes(timeMatch[1])&&h===12)h=0;time=`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;explicitDate=true}
 const metadata={};
 if(domainsFound.includes('money')&&amount!==null){metadata.direction=/(收入|工资|到账|报销|退款|收款)/.test(s)?'income':'expense';const cats=[['餐饮',/午餐|早餐|晚餐|吃饭|餐饮|咖啡|奶茶/],['交通',/打车|公交|地铁|加油|停车|交通/],['住房',/房租|物业|水电|燃气|住房/],['医疗健康',/医院|药|看病|体检|医疗/],['教育成长',/课程|培训|书籍|学习|教育/],['通讯订阅',/话费|宽带|会员|订阅|云盘/],['保险',/保险|保费|续保/],['购物',/购物|衣服|日用品|买了/]];const found=cats.find(x=>x[1].test(s));metadata.category=found?found[0]:(metadata.direction==='income'?'收入':'其他')};
 const sleep=s.match(/睡(?:了)?\s*(\d+(?:\.\d+)?)\s*小时/);if(sleep)metadata.sleepHours=Number(sleep[1]);
 const weight=s.match(/体重\s*(\d+(?:\.\d+)?)\s*(?:kg|公斤)?/i);if(weight)metadata.weightKg=Number(weight[1]);
 const steps=s.match(/(\d{3,6})\s*步/);if(steps)metadata.steps=Number(steps[1]);
 const distance=s.match(/(\d+(?:\.\d+)?)\s*(公里|km)/i);if(distance)metadata.distanceKm=Number(distance[1]);
 const minutes=s.match(/(\d+)\s*分钟/);if(minutes)metadata.minutes=Number(minutes[1]);
 const water=s.match(/(\d{2,4})\s*(毫升|ml)/i);if(water)metadata.waterMl=Number(water[1]);
 const bp=s.match(/血压\s*(\d{2,3})\s*[/／]\s*(\d{2,3})/);if(bp){metadata.systolic=Number(bp[1]);metadata.diastolic=Number(bp[2])}
 const hr=s.match(/心率\s*(\d{2,3})/);if(hr)metadata.heartRate=Number(hr[1]);
 const subjective=[['energy',/精力\s*(\d{1,2})\s*(?:\/\s*10|分|\/10)?/],['stress',/压力\s*(\d{1,2})\s*(?:\/\s*10|分|\/10)?/],['interest',/兴趣\s*(\d{1,2})\s*(?:\/\s*10|分|\/10)?/],['satisfaction',/满足感\s*(\d{1,2})\s*(?:\/\s*10|分|\/10)?/],['mood',/心情\s*(\d{1,2})\s*(?:\/\s*10|分|\/10)?/]];
 for(const [key,re] of subjective){const m=s.match(re);if(m)metadata[key]=Math.min(10,Number(m[1]))}
 const tags=[];
 const tagRules=[['睡眠',/睡眠|睡了|打鼾/],['运动',/走路|步行|跑步|骑行|运动|步数/],['健康',/体重|血压|心率|体检|用药|疼痛/],['收入',/收入|工资|到账|收款/],['支出',/支出|花了|消费|付款|买了/],['保险',/保险|保单|续保|保费/],['订阅',/订阅|会员|自动扣费/],['家庭',/家里|家庭|孩子|学校/],['学习',/学习|阅读|课程|论文|研究/],['练习',/练习|训练|练字|绘画|吉他|钢琴/],['关系',/联系|拜访|朋友|同事|家人|客户/],['重要期限',/到期|截止|续保|证件/],['餐饮',/午餐|早餐|晚餐|吃饭|咖啡|奶茶/],['交通',/打车|公交|地铁|加油|停车/],['住房',/房租|物业|水电|燃气/],['医疗健康',/医院|药|体检|医疗/],['主观感受',/精力|压力|兴趣|满足感|心情/]];
 for(const [tag,re] of tagRules)if(re.test(s))tags.push(tag);
 const priority=/紧急|马上|立即|今天必须/.test(s)?'urgent':/重要|关键|截止|到期/.test(s)?'high':'normal';
 return {domain:domainsFound[0],domains:domainsFound,type,date,time,explicitDate,amount,metadata,tags,priority,confidence:domainsFound.length>1?'多领域识别':'本地规则识别'};
}
function renderCaptureTags(){
 const labels={general:'生活',body:'BodyFix 身体',money:'MoneyFlow 财务',legacy:'Legacy 交接',homeflow:'HomeFlow 家庭',skill:'SkillGarden 技能',mind:'MindForge 认知',relation:'Relation 关系'};
 const all=Object.keys(labels);
 const domainsHtml=all.map(k=>`<button type="button" class="capture-tag ${captureDomains.has(k)?'selected':''}" data-capture-domain="${k}">${captureDomains.has(k)?'✓ ':''}${labels[k]}</button>`).join('');
 const extra=(captureParsed?.tags||[]).map(t=>`<span class="capture-semantic-tag">${escapeHtml(t)}</span>`).join('');
 $('#captureTags').innerHTML=`<div class="capture-tag-label">归属领域 · 可多选</div><div class="capture-tag-list">${domainsHtml}</div>${extra?`<div class="capture-semantic-list">${extra}</div>`:''}`;
}
function renderExtraction(){
 const text=$('#quickText')?.value||'';
 if(!text.trim()){captureParsed=null;$('#extractState').textContent='等待识别';$('#captureTags').innerHTML='<span class="extract-placeholder">写下一句话，序程会识别多个领域与标签</span>';renderCaptureTags();return}
 const p=extractCapture(text);captureParsed={...p,raw:text.trim()};if(!captureManualFields.has('quickTags'))$('#quickTags').value=(p.tags||[]).join('，');
 if(!captureManualDomains)captureDomains=new Set(p.domains[0]==='general'&&captureInitialDomain!=='general'?[captureInitialDomain]:p.domains);
 if(!captureDomains.size)captureDomains=new Set(['general']);
 $('#quickDomain').value=[...captureDomains][0]||'general';
 if(!captureManualType)$('#quickType').value=p.type==='note'&&captureInitialType!=='note'?captureInitialType:p.type;
 if(!captureManualFields.has('quickDate'))$('#quickDate').value=p.date;
 if(!captureManualFields.has('quickTime'))$('#quickTime').value=p.time||'';
 if(!captureManualFields.has('quickAmount'))$('#quickAmount').value=p.amount??'';
 if(!captureManualFields.has('quickPriority'))$('#quickPriority').value=p.priority;
 $('#extractState').textContent=`识别完成 · ${p.confidence} · 可调整`;
 document.querySelectorAll('[data-capture-type]').forEach(x=>x.classList.toggle('active',x.dataset.captureType===$('#quickType').value));
 renderCaptureTags();
}
function openComplete(id){
 const it=currentItems().find(x=>x.id===id);if(!it)return;
 completionTaskId=id;$('#completeTaskTitle').textContent=itemLabel(it);$('#completionReply').value=it.completionReply||'已完成';
 $('#taskCompleteDialog').showModal();setTimeout(()=>$('#completionReply').focus(),100);
}
async function completeTask(id,reply){
 const it=vault.items.find(x=>x.id===id);if(!it)return;
 it.done=true;it.doneAt=new Date().toISOString();it.completionReply=String(reply||'已完成').trim()||'已完成';it.completionHistory=Array.isArray(it.completionHistory)?it.completionHistory:[];it.completionHistory.push({doneAt:it.doneAt,reply:it.completionReply});
 if(window.AndroidBridge?.cancelReminder)window.AndroidBridge.cancelReminder(id);
 await persist();render();toast('任务已办结，结果已留档');
}
async function reopenTask(id){
 const it=vault.items.find(x=>x.id===id);if(!it)return;
 it.done=false;it.doneAt=null;it.completionReply='';
 await persist();render();toast('任务已恢复');
}
function settingsView(){
 const p=vault.preferences,ai=p.ai||{},bk=p.backup||{},rm=p.reminders||{},spaces=vault.spaces||[];
 const active=spaces.find(x=>x.id===activeSpaceId);
 const biometric=window.AndroidBridge?.hasBiometricUnlock?.()||false;const notifGranted=window.AndroidBridge?.hasNotificationPermission?.()??false;const lastBackup=window.AndroidBridge?.getLastBackupAt?.()||0;
 return `<div class="view-header"><div><p class="eyebrow">SYSTEM CONTROL CENTER</p><h1>系统设置</h1><p>账户空间、安全、备份、AI 网关、提醒规则和模块管理。</p></div></div>
 <section class="panel settings-section"><div class="setting-section-head"><div><h3>生活空间</h3><p>个人空间与家庭空间在同一加密保险库中隔离组织。</p></div><span class="pill">${active?.name||'个人空间'}</span></div><div class="space-cards">${spaces.map(s=>`<button class="space-card ${s.id===activeSpaceId?'active':''}" data-action="switch-space" data-space="${s.id}"><b>${s.kind==='family'?'⌂':'◉'} ${escapeHtml(s.name)}</b><small>${s.kind==='family'?'家庭事务与共同事项':'个人生活与成长'}</small></button>`).join('')}</div><p class="tiny muted">当前为本机独立空间。跨设备家庭协同与账号同步需要后续配置自托管同步服务，不会默认上传。</p></section>
 <div class="settings-grid-v1">
 <section class="panel setting-card"><div class="setting-icon">◉</div><h3>安全与解锁</h3><p>主密码仍是数据加密根凭据。生物识别只用于本机安全地解封主密码，不替代加密算法。</p><label>后台自动锁定<select id="autoLockMinutes"><option value="0" ${Number(p.security?.autoLockMinutes)===0?'selected':''}>关闭</option><option value="1" ${Number(p.security?.autoLockMinutes)===1?'selected':''}>1 分钟</option><option value="5" ${Number(p.security?.autoLockMinutes)===5?'selected':''}>5 分钟</option><option value="15" ${Number(p.security?.autoLockMinutes)===15?'selected':''}>15 分钟</option></select></label><div class="security-status"><span class="status-dot ${biometric?'ok':''}"></span>${biometric?'已启用本机生物识别解锁':'尚未启用指纹 / 生物识别'}</div><div class="setting-form-grid"><label>后台自动锁定<select id="autoLockMinutes"><option value="0" ${Number(p.security?.autoLockMinutes)===0?'selected':''}>不自动锁定</option><option value="1" ${Number(p.security?.autoLockMinutes)===1?'selected':''}>1 分钟</option><option value="5" ${Number(p.security?.autoLockMinutes||5)===5?'selected':''}>5 分钟</option><option value="15" ${Number(p.security?.autoLockMinutes)===15?'selected':''}>15 分钟</option></select></label></div><div class="setting-buttons">${biometric?'<button class="secondary danger" data-action="disable-biometric">关闭生物识别</button>':'<button class="primary" data-action="enable-biometric">启用指纹 / 生物识别</button>'}<button class="secondary" data-action="save-security">保存安全设置</button><button class="secondary" data-action="lock-now">立即锁定</button><button class="secondary" data-action="save-security">保存安全设置</button></div><p class="tiny muted">需设备已录入指纹或强生物识别。更改设备生物识别可能使本机快捷解锁失效，主密码始终可用。</p></section>
 <section class="panel setting-card"><div class="setting-icon">▣</div><h3>自动加密备份</h3><p>每次数据变更先更新加密快照，再按计划生成滚动备份。备份文件仍由主密码保护。</p><label class="setting-inline"><input id="backupEnabled" type="checkbox" ${bk.enabled?'checked':''}> 启用自动备份</label><div class="setting-form-grid"><label>备份频率<select id="backupInterval"><option value="1" ${Number(bk.intervalDays)===1?'selected':''}>每天</option><option value="7" ${Number(bk.intervalDays)===7?'selected':''}>每周</option><option value="30" ${Number(bk.intervalDays)===30?'selected':''}>每月</option></select></label><label>保留份数<select id="backupRetention"><option value="7" ${Number(bk.retention)===7?'selected':''}>7 份</option><option value="14" ${Number(bk.retention)===14?'selected':''}>14 份</option><option value="30" ${Number(bk.retention)===30?'selected':''}>30 份</option></select></label></div><div class="backup-destination">最近成功备份：${window.AndroidBridge?.getLastBackupAt?.()?new Date(window.AndroidBridge.getLastBackupAt()).toLocaleString('zh-CN'):'尚未执行'}<br>${bk.folderName?`备份位置：${escapeHtml(bk.folderName)}`:'尚未选择外部备份文件夹；当前仅保留应用私有快照'}<br>最近成功备份：${lastBackup?new Date(lastBackup).toLocaleString('zh-CN'):'尚未执行'}</div><div class="setting-buttons"><button class="secondary" data-action="select-backup-folder">选择备份位置</button><button class="secondary" data-action="backup-now">立即备份</button><button class="primary" data-action="save-backup">保存策略</button></div><p class="tiny muted">建议选择电脑同步目录、U 盘或独立加密存储目录。自动备份只复制已加密文件，不上传云端。</p></section>
 <section class="panel setting-card"><div class="setting-icon">✦</div><h3>AI Provider 网关</h3><p>统一接入 OpenAI-compatible API。支持局域网 Ollama / LM Studio / vLLM，以及 HTTPS 云端服务。默认关闭，按需调用。</p><label>服务模式<select id="aiMode"><option value="device" ${ai.mode==='device'?'selected':''}>本机端侧模型（离线）</option><option value="off" ${ai.mode==='off'?'selected':''}>关闭 AI</option><option value="local" ${ai.mode==='local'?'selected':''}>本地 / 局域网模型</option><option value="cloud" ${ai.mode==='cloud'?'selected':''}>在线云端模型</option></select></label><label>API Base URL<input id="aiBaseUrl" value="${escapeHtml(ai.baseUrl||'')}" placeholder="例如 http://192.168.1.20:11434/v1 或 https://api.example.com/v1"></label><div class="setting-form-grid"><label>模型名称<input id="aiModel" value="${escapeHtml(ai.model||'')}" placeholder="例如 qwen2.5:7b / gpt-4.1-mini"></label><label>API Key<input id="aiApiKey" type="password" value="${escapeHtml(ai.apiKey||'')}" placeholder="云端密钥；本地可留空"></label></div><label class="setting-inline"><input id="aiCloudConsent" type="checkbox" ${ai.allowCloud?'checked':''}> 明确允许将我选中的文本发送到云端 AI（仅云端模式生效）</label><div class="setting-buttons"><button class="secondary" data-action="test-ai">测试连接</button><button class="primary" data-action="save-ai">保存网关配置</button></div><p class="tiny muted">密钥保存在本机加密保险库中。HTTPS 云端请求；HTTP 仅允许回环或私有局域网地址。不会自动把健康、财务或交接资料发给 AI。</p></section>
 <section class="panel setting-card"><div class="setting-icon">◷</div><h3>主动提醒规则</h3><p>默认只推送重要提醒，尊重你的注意力和自主权。</p><label class="setting-inline"><input id="remindersEnabled" type="checkbox" ${rm.enabled?'checked':''}> 启用系统提醒</label><div class="setting-form-grid"><label>提前提醒<select id="reminderLead"><option value="0" ${Number(rm.leadMinutes)===0?'selected':''}>到点提醒</option><option value="15" ${Number(rm.leadMinutes)===15?'selected':''}>提前 15 分钟</option><option value="60" ${Number(rm.leadMinutes)===60?'selected':''}>提前 1 小时</option><option value="1440" ${Number(rm.leadMinutes)===1440?'selected':''}>提前 1 天</option></select></label><label>默认提醒时间<input id="reminderTime" type="time" value="${rm.defaultTime||'09:00'}"></label></div><label class="setting-inline"><input id="importantOnly" type="checkbox" ${rm.importantOnly?'checked':''}> 仅推送重要 / 明确提醒事项</label><div class="setting-form-grid"><label>免打扰开始<input id="quietStart" type="time" value="${rm.quietStart||'22:00'}"></label><label>免打扰结束<input id="quietEnd" type="time" value="${rm.quietEnd||'07:00'}"></label></div><div class="security-status"><span class="status-dot ${notifGranted?'ok':''}"></span>${notifGranted?'系统通知权限已开启':'系统通知权限尚未开启'}</div><div class="setting-buttons"><button class="secondary" data-action="request-notifications">授权系统通知</button><button class="primary" data-action="save-reminders">保存提醒规则</button></div><div class="rule-matrix"><div><b>保险到期</b><span>提取日期并创建提醒；可准备续保信息，不自动购买。</span></div><div><b>重复订阅</b><span>发现线索时提醒；取消必须由你确认。</span></div><div><b>活动减少</b><span>只给出建议，不擅自通知或作健康判断。</span></div><div><b>备份缺失</b><span>按你的策略提醒，不擅自上传数据。</span></div></div></section>
 <section class="panel setting-card"><div class="setting-icon">▥</div><h3>模块与领域</h3><p>按当前需要启用领域入口。关闭模块不会删除其中的数据。</p><div class="module-switches">${Object.keys(domains).map(k=>`<label class="setting-inline"><input type="checkbox" data-module="${k}" ${p.modules?.[k]!==false?'checked':''}> ${domains[k].name}</label>`).join('')}</div></section>
 <section class="panel setting-card"><div class="setting-icon">◈</div><h3>数据、迁移与主题</h3><p>加密备份可跨设备恢复。保留主密码，生物识别绑定本机。</p><div class="setting-buttons"><button class="primary" data-action="export">导出加密备份</button><button class="secondary" data-action="import">恢复备份</button><button class="secondary" data-action="summary">数据摘要</button></div><div class="setting-buttons"><button class="secondary" data-theme="light">浅色主题</button><button class="secondary" data-theme="dark">深色主题</button><button class="secondary" data-theme="system">跟随系统</button></div><p class="tiny muted">序程 1.0.0 · 本地优先 · AES-256-GCM · PBKDF2-SHA256 600,000 次迭代。</p></section>
 </div>`;
}


let captureManualType=false,captureManualDomains=false,captureManualFields=new Set(),captureInitialDomain='general',captureInitialType='note';
let pressTimer=null,pressedLong=false,suppressClickUntil=0,hiddenAt=0;
function openQuickAndRecognize(keepDraft=false){
 if(!vault)return;
 if(window.AndroidBridge?.startVoiceInput){if(!keepDraft)openQuick();window.AndroidBridge.startVoiceInput();return}
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SR){if(!keepDraft)openQuick();toast('系统语音服务不可用，可使用输入法听写');return}
 const rec=new SR();rec.lang='zh-CN';rec.interimResults=false;
 rec.onresult=e=>window.XuchengVoiceResult(e.results[0][0].transcript,'');
 rec.onerror=()=>{if(!keepDraft)openQuick();toast('语音识别未成功')};rec.start()
}
window.XuchengVoiceResult=(text,error)=>{if(!vault)return;if(text&&$('#quickDialog').open&&!captureSaving){const input=$('#quickText');input.value=[input.value,text].filter(Boolean).join('\n');renderExtraction();input.focus()}else if(text)openQuick('general','note',text);else toast(error||'没有识别到语音')};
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
let quickComposing=false;
$('#quickText')?.addEventListener('compositionstart',()=>{quickComposing=true;clearTimeout(window.xuchengExtractTimer)});
$('#quickText')?.addEventListener('compositionend',()=>{quickComposing=false;clearTimeout(window.xuchengExtractTimer);renderExtraction()});
$('#quickText')?.addEventListener('input',e=>{if(quickComposing||e.isComposing)return;clearTimeout(window.xuchengExtractTimer);window.xuchengExtractTimer=setTimeout(renderExtraction,100)});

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
 if(a.mode==='device'){if(!window.AndroidBridge?.localModelReady?.())throw Error('请先安装端侧模型');return {...a,baseUrl:'',model:'Qwen2.5-0.5B-Instruct-Q4_K_M',apiKey:'',allowCloud:false};}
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
  setTimeout(()=>{if(aiPending.has(id)){aiPending.delete(id);if(cfg.mode==='device')window.AndroidBridge?.cancelLocalModel?.();reject(Error('AI 请求超时'))}},cfg.mode==='device'?180000:75000)
 })
}
window.XuchengAIResult=(id,content,error)=>{const p=aiPending.get(id);if(!p)return;aiPending.delete(id);error?p.reject(Error(error)):p.resolve(content||'')};
async function testAIGateway(){try{const cfg=getAIConfig();if(cfg.mode==='off')throw Error('请启用一个 AI 服务');const a=await nativeAIRequest([{role:'user',content:'Reply with OK only.'}],cfg);alert('AI 网关返回：'+a.slice(0,200))}catch(e){alert('连接失败：'+e.message)}}
async function aiOrganizeCapture(){
 if(!vault)return;const text=$('#quickText').value.trim(),cfg=prefs().ai;if(!text)return;
 if(cfg.mode==='off'){toast('请先配置 AI 网关');return}
 if(/密码|私钥|助记词|验证码|恢复码/.test(text)){toast('含凭据线索，不向 AI 发送');return}
 if(cfg.mode!=='device'&&!confirm('将当前文本发送至你配置的 AI 服务：'+cfg.baseUrl+'。确认继续？'))return;
 if(cfg.mode==='device'&&!window.AndroidBridge?.localModelReady?.()){toast('请先在系统设置安装端侧模型');return;}
 const initial=text,owner=vault;
 try{
 $('#extractState').textContent='AI 正在整理…';
 const raw=await nativeAIRequest([{role:'system',content:'你是生活记录整理助手。只输出 JSON，禁止编造。字段：domains（body,money,legacy,homeflow,skill,mind,relation 数组），tags 字符串数组，type（note/task/reminder/event），date YYYY-MM-DD，time HH:mm，amount 数字或null，priority normal/high/urgent。不要输出隐私凭据。'},{role:'user',content:text}]);
 if(vault!==owner||!$('#quickDialog').open||$('#quickText').value.trim()!==initial)return;
 const json=raw.slice(raw.indexOf('{'),raw.lastIndexOf('}')+1),r=JSON.parse(json),p=extractCapture(text);
 const ds=Array.isArray(r.domains)?r.domains.filter(k=>Object.hasOwn(domains,k)):[];if(ds.length&&!captureManualDomains){captureDomains=new Set(ds);captureManualDomains=true}
 if(!captureManualType&&['note','task','reminder','event'].includes(r.type)){$('#quickType').value=r.type;captureManualType=true}
 if(!captureManualFields.has('quickDate')&&typeof r.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.date))$('#quickDate').value=r.date;
 if(!captureManualFields.has('quickTime')&&typeof r.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time))$('#quickTime').value=r.time;
 if(!captureManualFields.has('quickAmount')&&Number.isFinite(r.amount)&&r.amount>=0)$('#quickAmount').value=r.amount;
 if(!captureManualFields.has('quickPriority')&&['normal','high','urgent'].includes(r.priority))$('#quickPriority').value=r.priority;
 if(!captureManualFields.has('quickTags')&&Array.isArray(r.tags))$('#quickTags').value=r.tags.filter(t=>typeof t==='string').slice(0,20).map(t=>t.slice(0,40)).join('，');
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
 for(const x of window.XuchengV31?.reminderRows(vault)||[])schedule(x.id,x.date+'T'+(cfg.defaultTime||'09:00')+':00',true);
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
