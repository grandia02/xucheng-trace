(function createUI(root){
'use strict';
const C=root.XuchengV31Core;
const $=s=>document.querySelector(s);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const space=()=>activeSpaceId||'personal';
const today=()=>C.day(new Date());
const iso=()=>new Date().toISOString();
const money=x=>x==null?'未估值':new Intl.NumberFormat('zh-CN',{style:'currency',currency:'CNY',maximumFractionDigits:2}).format(x);
const cat=x=>({cash:'现金与存款',investment:'投资理财',property:'房产',vehicle:'车辆',business:'经营性资产',insurance:'保险现金价值',loan:'借出款项',other:'其他'})[x]||'其他';
const btn=(a,t,attrs='',style='secondary')=>'<button type="button" class="'+style+'" data-x31="'+a+'" '+attrs+'>'+esc(t)+'</button>';
const idattr=id=>'data-id="'+esc(id)+'"';
const section=(title,desc,body,action='')=>'<section class="panel x31-panel"><div class="x31-head"><div><h2>'+esc(title)+'</h2>'+(desc?'<p>'+esc(desc)+'</p>':'')+'</div>'+action+'</div>'+body+'</section>';
const empty=t=>'<div class="x31-empty">'+esc(t)+'</div>';
const info=(label,value)=>'<div class="x31-metric"><small>'+esc(label)+'</small><b>'+esc(value)+'</b></div>';
const toast=x=>root.toast(x);
const state={tabs:{},filters:{},calendarMode:'month',selected:today(),assetRange:'12',assetScope:'current',assetPoint:null};
const oldBlank=root.blankVault,oldMigrate=root.migrateVault;
root.blankVault=()=>C.normalize(oldBlank());root.migrateVault=data=>C.normalize(oldMigrate(data));
if(vault)C.normalize(vault);
const oldDomain=root.moduleView,oldAsset=root.assetsView;
const oldSettings=root.settingsView,oldRender=root.render,oldLock=root.lock;
const findObject=id=>C.objects(vault,space()).find(x=>x.id===id);
const currentDocs=()=> (vault.documents||[]).filter(d=>(d.spaceId||'personal')===space()&&!d.deletedAt);
const manifest=m=>C.moduleBy(vault,m);
const objectName=o=>C.objectName(vault,o);
const objRows=(m,c)=>C.objects(vault,space(),m,c);
function trigger(action,id){const el=document.createElement('button');el.type='button';el.hidden=true;el.dataset.x2Action=action;el.dataset.id=id;document.body.appendChild(el);el.click();el.remove()}
function closeDialog(id){const d=$('#'+id);if(d?.open)d.close()}
function dialog(id,html){
 let d=$('#'+id);
 if(!d){d=document.createElement('dialog');d.id=id;d.className='modal x31-dialog';document.body.appendChild(d)}
 d.innerHTML=html;if(!d.open)d.showModal();return d
}
function titlebar(title,subtitle=''){return '<div class="modal-head"><div><h2>'+esc(title)+'</h2>'+(subtitle?'<p class="tiny muted">'+esc(subtitle)+'</p>':'')+'</div><button type="button" class="icon-btn" data-x31="close" aria-label="关闭">×</button></div>'}
let saving=false;
async function commit(keys,change,success,after){
 if(saving||!vault)return false;
 const old=vault,snapshot=Object.fromEntries(keys.map(k=>[k,JSON.parse(JSON.stringify(vault[k]??null))]));
 saving=true;const form=document.querySelector('dialog[open] form');const submit=form?.querySelector('button[type="submit"]');if(submit)submit.disabled=true;
 try{change(old);await root.persist();if(vault===old){if(after)after();root.render();if(success)toast(success)}return true}
 catch(e){if(vault===old){for(const k of keys)old[k]=snapshot[k];toast(e?.message||'保存失败，请重试')}return false}
 finally{saving=false;if(submit)submit.disabled=false}
}
function spark(points,key='value',unit='',format=x=>String(x)){
 const data=points.filter(p=>p[key]!=null&&Number.isFinite(Number(p[key]))).slice(-180);
 if(!data.length)return empty('尚无可绘制的观测数据');
 const vals=data.map(p=>Number(p[key])),min=Math.min(...vals),max=Math.max(...vals),spread=max-min||Math.max(1,Math.abs(max)*0.1);
 const first=C.parseDay(data[0].date),last=C.parseDay(data.at(-1).date),range=first&&last?Math.max(1,last-first):1;
 const x=(p,i)=>data.length===1?150:24+(first&&last&&last>first?(C.parseDay(p.date)-first)/range:i/(data.length-1))*252;
 const y=p=>98-(Number(p[key])-min)/spread*74;
 const coords=data.map((p,i)=>x(p,i).toFixed(2)+','+y(p).toFixed(2));
 const dots=data.map((p,i)=>'<circle cx="'+x(p,i).toFixed(2)+'" cy="'+y(p).toFixed(2)+'" r="'+(i===data.length-1?'3.5':'2')+'" fill="currentColor"><title>'+esc(p.date+' '+format(p[key])+' '+unit)+'</title></circle>').join('');
 return '<div class="x31-chart"><div class="x31-chart-values"><span>最低 '+esc(format(min))+'</span><span>最高 '+esc(format(max))+'</span></div><svg viewBox="0 0 300 120" role="img" aria-label="'+esc(unit+'趋势，'+data.length+' 个观测点')+'"><path d="M24 24H276 M24 61H276 M24 98H276" stroke="currentColor" opacity=".12" fill="none"/>'+(data.length>1?'<polyline points="'+coords.join(' ')+'" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>':'')+dots+'</svg><div class="x31-chart-values"><span>'+esc(data[0].date)+'</span><span>'+esc(data.at(-1).date)+'</span></div></div>'
}
function evidencePanel(type,id){
 const ownerSpace=type==='asset'?((vault.assets||[]).find(x=>x.id===id)?.spaceId||space()):space(),refs=C.evidence(vault,ownerSpace,type,id),linked=new Set(refs.map(x=>x.id)),available=(vault.documents||[]).filter(d=>(d.spaceId||'personal')===ownerSpace&&!d.deletedAt&&!linked.has(d.id));
 const rows=refs.map(x=>'<div class="x31-link-row"><span><b>'+esc(x.document?.name||'凭证暂不可用')+'</b><small>'+esc(x.document?('SHA-256 '+(x.document.sha256?.slice(0,12)||'待校验')):x.recycled?'文件在回收站':'保留引用，原文件可能尚未恢复')+'</small></span>'+(x.document?btn('open-doc','打开',idattr(x.id)):'')+btn('unlink','解除','data-type="'+type+'" '+idattr(id)+' data-doc="'+esc(x.id)+'','text-link')+'</div>').join('');
 return '<div class="x31-evidence"><div class="x31-head"><h3>关联凭证 <small>'+refs.length+'</small></h3></div>'+(rows||empty('可关联合同、票据、证件、作品或其他原文件。'))+'<div class="x31-inline"><select aria-label="选择已有文档" class="x31-doc-select"><option value="">选择文档库中的文件</option>'+available.map(d=>'<option value="'+esc(d.id)+'">'+esc(d.name)+'</option>').join('')+'</select>'+btn('link','关联','data-type="'+type+'" '+idattr(id))+'</div>'+(root.AndroidBridge?.pickDocuments?btn('import-evidence','导入文件并关联','data-type="'+type+'" '+idattr(id),'text-link'):'<p class="tiny muted">可先在文档资源中导入，再关联。</p>')+'<p class="tiny muted">仅保存关系，不复制文件；解除关联不会删除原文件。</p></div>'
}
function documentLinks(d){
 const rr=(vault.relationships||[]).filter(r=>r.kind==='evidence'&&r.toId===d.id&&(r.spaceId||'personal')===space());
 const rows=rr.map(r=>{const x=r.fromType==='asset'?(vault.assets||[]).find(a=>a.id===r.fromId&&!a.deletedAt&&(a.spaceId||'personal')===space()):findObject(r.fromId);
 if(!x)return '';return btn(r.fromType==='asset'?'open-asset':'open-object',(r.fromType==='asset'?'资产 · '+x.name:'对象 · '+objectName(x)),idattr(x.id),'text-link')}).filter(Boolean);
 return rows.length?'<div class="x31-doc-links"><small>关联位置</small>'+rows.join('')+'</div>':''
}
function objectSummary(m,c,o){
 const f=c.fields,d=o.data||{};
 const vals=f.filter(x=>x.key!=='name'&&x.key!=='notes'&&d[x.key]!=null&&d[x.key]!=='').slice(0,4).map(x=>{
 const value=x.type==='ref'?objectName(findObject(d[x.key])):x.type==='select'?x.options.find(t=>t.value===d[x.key])?.label||d[x.key]:d[x.key];
 return '<small>'+esc(x.label)+' · '+esc(String(value).slice(0,65))+'</small>'
 }).join('');
 const kid=C.children(vault,space(),o).reduce((a,x)=>a+x.rows.length,0);
 return '<article class="x31-object-row"><button type="button" class="x31-object-main" data-x31="open-object" '+idattr(o.id)+'><b>'+esc(objectName(o))+'</b>'+vals+(kid?'<small>'+kid+' 条关联子记录</small>':'')+'</button>'+btn('open-object','详情',idattr(o.id))+'</article>'
}
function analytics(m){
 const now=today(),rows=c=>objRows(m,c);
 if(m==='body'){
  const metrics=rows('metric');
  if(!metrics.length)return '';
  return section('指标变化','按个人设定单位与实际观测值，不自动作医学判断。','<div class="x31-chart-grid">'+metrics.map(o=>{const points=C.measurements(vault,space(),o.id);return '<div class="x31-subcard"><div class="x31-head"><div><b>'+esc(o.data.name)+'</b><small>'+esc(points.length?points.at(-1).value+' '+o.data.unit:'尚未观测')+'</small></div>'+btn('new-child','＋ 观测','data-module="body" data-collection="measurement" data-field="metric" '+idattr(o.id))+'</div>'+spark(points,'value',o.data.unit,v=>String(v)+' '+o.data.unit)+(o.data.target!=null?'<small>个人目标 '+esc(o.data.target)+' '+esc(o.data.unit)+'</small>':'')+'</div>'}).join('')+'</div>')
 }
 if(m==='money'){
  const r=C.moneyStats(vault,space(),now.slice(0,7));
  return section('本月财务','只统计明确登记的收支流水；不把资产估值或普通文本金额当作收入。','<div class="x31-metrics">'+info('收入',money(r.income))+info('支出',money(r.expense))+info('结余',money(r.income-r.expense))+'</div>'+r.accounts.map(a=>'<div class="x31-link-row"><span><b>'+esc(a.name)+'</b><small>累计净流水 '+esc(money(a.flow))+'</small></span><b>'+esc(a.balance==null?'余额未设':money(a.balance))+'</b>'+btn('new-child','记流水','data-module="money" data-collection="transaction" data-field="account" '+idattr(a.id))+'</div>').join('')+(r.budgets.length?'<h3 class="x31-subhead">月度预算</h3>'+r.budgets.map(b=>'<div class="x31-budget"><div><b>'+esc(b.name)+'</b><small>'+esc(money(b.spent)+' / '+money(b.limit))+'</small></div><progress max="100" value="'+(b.limit>0?Math.min(100,b.spent/b.limit*100):b.spent>0?100:0)+'"></progress><small>'+esc(b.spent>b.limit?'已超出预算 '+money(b.spent-b.limit):'剩余 '+money(b.limit-b.spent))+'</small></div>').join(''):''))
 }
 if(m==='skill'){
  const skills=rows('skill');if(!skills.length)return '';
  return section('成长概览','以实际练习和阶段成果衡量，不按打卡天数评分。',skills.map(o=>{
    const p=C.practices(vault,space(),o.id),month=p.filter(x=>x.data.date.startsWith(now.slice(0,7))),milestones=rows('milestone').filter(x=>x.data.skill===o.id),done=milestones.filter(x=>x.data.status==='done').length,works=rows('work').filter(x=>x.data.skill===o.id);
    return '<div class="x31-subcard"><div class="x31-head"><div><b>'+esc(o.data.name)+'</b><small>'+esc(o.data.level||'')+' · '+esc(o.data.goal||'未设目标')+'</small></div>'+btn('new-child','＋ 练习','data-module="skill" data-collection="practice" data-field="skill" '+idattr(o.id))+'</div><div class="x31-metrics">'+info('累计练习',Math.round(p.reduce((a,x)=>a+x.data.minutes,0)/6)/10+' 小时')+info('本月',Math.round(month.reduce((a,x)=>a+x.data.minutes,0)/6)/10+' 小时')+info('阶段',done+'/'+milestones.length)+'</div>'+(milestones.length?'<progress max="'+milestones.length+'" value="'+done+'"></progress>':'')+'<small>'+works.length+' 项作品 · '+p.length+' 条练习</small></div>'
  }).join(''))
 }
 if(m==='mind'){
  const relations=rows('knowledge_link');return section('知识网络','显式关系与依据；点击知识对象查看原始定义与资料。',relations.length?relations.map(o=>'<div class="x31-knowledge-edge">'+btn('open-object',objectName(findObject(o.data.from)),idattr(o.data.from),'text-link')+'<span>'+esc(o.data.relation)+' →</span>'+btn('open-object',objectName(findObject(o.data.to)),idattr(o.data.to),'text-link')+btn('open-object','依据',idattr(o.id))+'</div>').join(''):empty('建立两个知识对象后，可以添加因果、包含、证据或反例关系。'))
 }
 if(m==='homeflow'){
  const upcoming=C.typedEvents(vault,space(),now,C.shift(now,30)).filter(e=>findObject(e.id)?.moduleId===m);
  return section('未来 30 天','设备养护、证件、保修及家庭重要日期。',upcoming.length?upcoming.slice(0,10).map(eventRow).join(''):empty('未来 30 天暂无已登记期限。'))
 }
 if(m==='relation'){
  const contacts=rows('contact');return section('最近互动','保留真实往来历史，不计算关系分数。',contacts.length?contacts.map(o=>{const recent=rows('interaction').filter(x=>x.data.contact===o.id).sort((a,b)=>b.data.date.localeCompare(a.data.date))[0];return '<div class="x31-link-row"><span><b>'+esc(o.data.name)+'</b><small>'+esc(recent?'最近 '+recent.data.date+' · '+recent.data.channel:'尚未记录互动')+'</small></span>'+btn('new-child','记录互动','data-module="relation" data-collection="interaction" data-field="contact" '+idattr(o.id))+'</div>'}).join(''):empty('先建立一个联系人档案。'))
 }
 if(m==='legacy'){
  const steps=rows('handover_step'),done=steps.filter(x=>x.data.status==='done').length;
  return section('交接准备','以明确清单和演练衡量准备程度，不推断生死或自动释放资料。','<div class="x31-metrics">'+info('可信联系人',rows('trustee').length)+info('清单完成',done+'/'+steps.length)+info('恢复演练',rows('drill').length)+'</div>'+(steps.length?'<progress max="'+steps.length+'" value="'+done+'"></progress>':'')+'<p class="tiny muted">原有银行、保险、订阅等交接资料仍可在本领域管理并导出。</p>')
 }
 return ''
}
function domainPanel(m){
 const mod=manifest(m);if(!mod)return '';
 if(!C.enabled(vault,m))return section('模块已停用','数据仍保存在本机加密库。',btn('modules','管理模块','','primary'));
 const c=mod.collections.find(x=>x.id===state.tabs[m])||mod.collections[0];
 state.tabs[m]=c.id;
 const all=objRows(m,c.id),q=(state.filters[m]||'').trim().toLowerCase();
 const rows=all.filter(o=>!q||[objectName(o),...Object.values(o.data||{})].join(' ').toLowerCase().includes(q)).slice().sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')));
 const tabs='<div class="x31-tabs" role="group" aria-label="业务集合">'+mod.collections.map(x=>btn('tab',x.name+' '+objRows(m,x.id).length,'data-module="'+esc(m)+'" data-collection="'+esc(x.id)+'" aria-pressed="'+(x.id===c.id)+'"',x.id===c.id?'primary':'secondary')).join('')+'</div>';
 return '<div class="x31-workspace" data-module-panel="'+esc(m)+'">'+section(mod.name+' · 专业工作台',mod.description,tabs+'<div class="x31-inline x31-filter"><input type="search" aria-label="筛选对象" data-x31-filter="'+esc(m)+'" value="'+esc(state.filters[m]||'')+'" placeholder="筛选'+esc(c.name)+'">'+btn('new-object','＋ 新建'+c.name,'data-module="'+esc(m)+'" data-collection="'+esc(c.id)+'"','primary')+'</div><div id="x31Rows-'+esc(m)+'">'+(rows.map(o=>objectSummary(m,c,o)).join('')||empty('还没有'+c.name+'。只需填写必要信息，后续可补充。'))+'</div>')+analytics(m)+'</div>'
}
function customView(id){const m=manifest(id);return m?'<div class="view-header"><div><p class="eyebrow">EXTENSION MODULE</p><h1>'+esc(m.name)+'</h1><p>版本 '+esc(m.version)+' · 本地声明式模块</p></div>'+btn('modules','模块管理')+'</div>'+domainPanel(id):moduleManager()}
function selectField(f,vals,value){
 return '<select data-field="'+esc(f.key)+'" '+(f.required?'required':'')+'><option value="">请选择</option>'+vals.map(o=>'<option value="'+esc(o.value)+'" '+(o.value===value?'selected':'')+'>'+esc(o.label)+'</option>').join('')+'</select>'
}
function openObject(id,m,c,defaults={}){
 const old=id?findObject(id):null;if(id&&!old){toast('对象已不存在或不在当前空间');return}
 m=old?.moduleId||m;c=old?.collectionId||c;const def=C.schema(vault,m,c),mod=manifest(m);if(!def||!C.enabled(vault,m)){toast('模块尚未启用');return}
 const data=old?.data||defaults;
 const fields=def.fields.map(f=>{
   const value=data[f.key]??(f.type==='date'&&['date','month'].includes(f.key)?today():f.key==='status'?'open':'');
   let control='',hint='';
   if(f.type==='select')control=selectField(f,f.options,value);
   else if(f.type==='ref'){
     const related=objRows(m,f.target);control=selectField(f,related.map(o=>({value:o.id,label:objectName(o)})),value);
     if(!related.length&&f.required)hint='<small class="x31-error">先建立'+esc(C.schema(vault,m,f.target)?.name||'关联对象')+'。</small>'
   }else if(f.type==='textarea')control='<textarea data-field="'+esc(f.key)+'" rows="3" maxlength="4000" '+(f.required?'required':'')+'>'+esc(value)+'</textarea>';
   else control='<input data-field="'+esc(f.key)+'" type="'+(f.type==='number'?'number':f.type==='date'?'date':'text')+'" '+(f.required?'required':'')+' '+(f.type==='number'?'step="any" min="'+(f.min??-1e12)+'" max="'+(f.max??1e12)+'"':'maxlength="240"')+' value="'+esc(value)+'">';
   return '<label class="'+(f.type==='textarea'?'x31-full':'')+'">'+esc(f.label)+(f.required?'':' <small>选填</small>')+control+hint+'</label>'
 });
 const related=old?C.children(vault,space(),old):[];
 const relatedHtml=related.map(g=>'<div class="x31-child-group"><div class="x31-head"><b>'+esc(g.collection.name)+' · '+g.rows.length+'</b>'+btn('new-child','＋ 添加','data-module="'+esc(m)+'" data-collection="'+esc(g.collection.id)+'" data-field="'+esc(g.field.key)+'" '+idattr(old.id))+'</div>'+g.rows.slice().sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||''))).map(o=>'<div class="x31-link-row"><span><b>'+esc(objectName(o))+'</b><small>'+esc(Object.entries(o.data).filter(([k,v])=>v!==''&&v!=null&&k!==g.field.key&&k!=='name').slice(0,3).map(([k,v])=>String(v).slice(0,60)).join(' · '))+'</small></span>'+btn('open-object','查看',idattr(o.id))+'</div>').join('')+'</div>').join('');
 const projects=(vault.projects||[]).filter(p=>(p.spaceId||'personal')===space()&&!p.archivedAt);
 const records=(vault.items||[]).filter(r=>(r.spaceId||'personal')===space()&&!r.deletedAt);
 const relHtml='<details class="x31-details"><summary>关联项目与原始记录</summary><label>项目<select id="x31ObjectProject"><option value="">不关联项目</option>'+projects.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===old?.projectId?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label><label>原始记录<select id="x31ObjectRecord"><option value="">不关联原始记录</option>'+records.slice(0,300).map(r=>'<option value="'+esc(r.id)+'" '+(r.id===old?.recordId?'selected':'')+'>'+esc(String(r.text||'').slice(0,70))+'</option>').join('')+'</select></label></details>';
 dialog('x31ObjectDialog','<form id="x31ObjectForm" data-module="'+esc(m)+'" data-collection="'+esc(c)+'" data-id="'+esc(id||'')+'">'+titlebar(old?objectName(old):'新建'+def.name,mod.name)+'<div class="x31-form">'+fields.join('')+'</div>'+relHtml+'<div class="modal-actions">'+btn('close','取消')+'<button type="submit" class="primary">保存</button></div></form>'+(old?'<div class="x31-related">'+(old.projectId?btn('open-project','查看关联项目',idattr(old.projectId),'text-link'):'')+(old.recordId?btn('open-record','查看原始记录',idattr(old.recordId),'text-link'):'')+relatedHtml+evidencePanel('object',old.id)+btn('archive-object','归档此对象',idattr(old.id),'text-link')+'</div>':''));
}
function moduleManager(){
 const packages=vault.modulePackages||[];
 const builtinRows=Object.values(C.builtin).map(m=>'<div class="x31-link-row"><span><b>'+esc(m.name)+'</b><small>内置 · '+m.collections.length+' 类对象</small></span>'+btn(C.enabled(vault,m.id)?'module-disable':'module-enable',C.enabled(vault,m.id)?'停用':'启用',idattr(m.id))+'</div>').join('');
 const extRows=packages.map(p=>'<div class="x31-module-row"><div class="x31-head"><div><b>'+esc(p.manifest.name)+'</b><small>'+esc(p.manifest.id)+' · '+esc(p.manifest.version)+' · '+(p.installed?(p.enabled?'已启用':'已停用'):'已卸载，数据保留')+'</small></div>'+(p.installed&&p.enabled?btn('open-module','打开',idattr(p.manifest.id)):'')+'</div><p>'+esc(p.manifest.description)+'</p><div class="x31-inline">'+(p.installed?btn(p.enabled?'module-disable':'module-enable',p.enabled?'停用':'启用',idattr(p.manifest.id))+btn('module-uninstall','卸载（保留数据）',idattr(p.manifest.id)):btn('module-reinstall','重新安装',idattr(p.manifest.id),'primary'))+btn('module-export','导出模块包',idattr(p.manifest.id))+'</div></div>').join('');
 return '<div class="view-header"><div><p class="eyebrow">MODULE CENTER</p><h1>模块管理</h1><p>按需启用，不必维护你不使用的生活领域。</p></div>'+btn('module-import','＋ 安装模块','','primary')+'</div>'+section('内置领域','停用只隐藏入口、暂停相应专业提醒，不删除数据。',builtinRows)+section('独立扩展','安装 .xmod 模块包即可生成新的对象、字段、关联、日历与页面，无需重启或重新编译。',extRows||empty('尚未安装扩展模块。'))+section('开始扩展','安全的声明式结构，不执行第三方脚本、不开放网络或密码权限。','<div class="x31-inline">'+btn('module-template','一键安装车辆养护示例','','primary')+btn('module-template-export','导出示例模块包')+'</div><p class="tiny muted">升级保留原字段与数据，卸载只移除入口。重新安装相同或兼容版本后原数据可见。</p>')
}
function syncNav(){
 if(!vault)return;
 const nav=$('#mainNav');if(!nav)return;
 for(const k of Object.keys(C.builtin)){const b=nav.querySelector('[data-view="'+k+'"]');if(b)b.hidden=!C.enabled(vault,k)}
 let holder=$('#x31ModuleNav');if(!holder){holder=document.createElement('div');holder.id='x31ModuleNav';nav.appendChild(holder)}
 holder.innerHTML='<div class="nav-caption">按需扩展</div>'+C.modules(vault).filter(m=>m.id.startsWith('ext.')&&C.enabled(vault,m.id)).map(m=>'<button class="nav-item '+(currentView==='module:'+m.id?'active':'')+'" data-view="module:'+esc(m.id)+'"><span>◇</span>'+esc(m.name)+'</button>').join('')+'<button class="nav-item '+(currentView==='modules'?'active':'')+'" data-view="modules"><span>⊞</span>模块管理</button>';
 if(currentView==='modules')$('#crumbTitle').textContent='模块管理';else if(currentView.startsWith('module:'))$('#crumbTitle').textContent=manifest(currentView.slice(7))?.name||'扩展模块';
}
function assetScope(){return state.assetScope==='family'?'family':state.assetScope==='personal'?'personal':space()}
function assetChart(){
 const end=today(),start=state.assetRange==='all'?'1900-01-01':C.monthShift(end,-Number(state.assetRange)),s=assetScope(),summary=C.assetSummary(vault,s),pts=C.assetTrend(vault,s,end,start),last=pts.at(-1),selected=pts.find(x=>x.date===state.assetPoint)||last;
 const range=['3','12','all'].map(x=>btn('asset-range',x==='all'?'全部':x+' 个月','data-range="'+x+'"',state.assetRange===x?'primary':'secondary')).join('');
 const sc=['current','personal','family'].map(x=>btn('asset-scope',({current:'当前空间',personal:'个人空间',family:'家庭空间'})[x],'data-scope="'+x+'"',state.assetScope===x?'primary':'secondary')).join('');
 const categories=summary.categories.map(x=>'<div class="x31-budget"><div><b>'+esc(cat(x.category))+'</b><small>'+esc(money(x.value))+'</small></div><progress max="100" value="'+(summary.asset?Math.min(100,x.value/summary.asset*100):0)+'"></progress></div>').join('');
 const picker=pts.length?'<div class="x31-inline"><label>查看估值日期 <select id="x31AssetPoint">'+pts.map(p=>'<option value="'+p.date+'" '+(p.date===selected?.date?'selected':'')+'>'+p.date+'</option>').join('')+'</select></label></div>':'';
 return section('资产结构与历史趋势','清单、凭证和趋势均按同一空间范围展示。按登记估值计算，未估值资产不当作 0。','<div class="x31-tabs">'+sc+'</div><div class="x31-metrics">'+info('已估值资产',money(summary.asset))+info('已估值负债',money(summary.debt))+info('已知净资产',money(summary.net))+'</div><p class="tiny muted">'+summary.known+' 项已估值 · '+summary.unknown+' 项待估值</p><div class="x31-tabs">'+range+'</div>'+spark(pts.filter(p=>p.known>0),'net','人民币',money)+picker+(selected?'<div class="x31-metrics">'+info(selected.date+' 资产',money(selected.asset))+info('负债',money(selected.debt))+info('净额（已知）',money(selected.net))+'</div><p class="tiny muted">该日 '+selected.known+' 项有估值依据，'+selected.unknown+' 项缺少估值。</p>':'')+(categories?'<h3 class="x31-subhead">已估值资产分布</h3>'+categories:'')+'<p class="tiny muted">个人与家庭空间分别计算，不自动相加，以免重复登记共同资产。</p>')
}
root.assetsView=function(){return oldAsset()+assetChart()};
function augmentAssetDialog(d,x){
 if(!d||!x)return;
 const form=d.querySelector('form');if(!form)return;
 const previous=d.querySelector('.x31-asset-evidence');if(previous)previous.remove();
 const div=document.createElement('div');div.className='x31-asset-evidence';
 div.innerHTML=evidencePanel('asset',x.id)+section('单项估值趋势','同一天的最新估值作为该日记录。',spark(C.history(x),'value','人民币',money));
 d.appendChild(div);
 const value=$('#x3AssetValue'),date=$('#x3AssetDate');
 if(value&&!value.dataset.v31Hook){value.dataset.v31Hook='1';value.addEventListener('input',()=>{if(!date.dataset.manual){date.value=today()}});date.addEventListener('input',()=>{date.dataset.manual='1'})}
 if(date)delete date.dataset.manual;
}
const evTypes={record:'日程 / 待办',legacy:'人生交接',asset:'资产复核',project:'项目期限',object:'专业领域'};
function eventRow(e){
 return '<div class="x31-event '+(e.status==='done'?'done':'')+'"><span class="x31-event-dot kind-'+esc(e.kind)+'"></span><button type="button" class="x31-event-main" data-x31="event" data-kind="'+esc(e.kind)+'" '+idattr(e.id)+'><b>'+esc(e.title)+'</b><small>'+esc(e.time||'全天')+' · '+esc(evTypes[e.kind]||'事项')+(e.status==='done'?' · 已完成':'')+'</small></button>'+(e.kind==='record'&&['task','reminder'].includes(e.type)&&e.status!=='done'?btn('complete','办结',idattr(e.id),'text-link'):'')+'</div>'
}
function calendarView(){
 const s=state.selected,mode=state.calendarMode,month=C.monthStart(s),next=C.monthShift(month,1),start=mode==='week'?C.wkStart(s):mode==='agenda'?s:mode==='day'?s:month,end=mode==='week'?C.shift(start,6):mode==='agenda'?C.shift(s,29):mode==='day'?s:C.shift(next,-1);
 const ev=C.calendar(vault,space(),start,end),by=new Map();for(const e of ev){if(!by.has(e.date))by.set(e.date,[]);by.get(e.date).push(e)}
 const toolbar='<div class="x31-calendar-toolbar">'+btn('calendar-prev','‹','aria-label="上一时间段"')+'<b>'+esc(mode==='month'?month.slice(0,7):mode==='week'?start+' — '+end:mode==='agenda'?'未来 30 天':s)+'</b>'+btn('calendar-next','›','aria-label="下一时间段"')+btn('calendar-today','今天')+'</div>';
 const modes='<div class="x31-tabs x31-calendar-modes">'+[['month','月'],['week','周'],['day','日'],['agenda','日程']].map(([k,t])=>btn('calendar-mode',t,'data-mode="'+k+'" aria-pressed="'+(mode===k)+'"',mode===k?'primary':'secondary')).join('')+'</div>';
 let content='';
 if(mode==='month'){
  const offset=(C.parseDay(month).getDay()+6)%7,count=C.parseDay(end).getDate(),days=[];
  for(let i=0;i<offset;i++)days.push('<span></span>');
  for(let i=1;i<=count;i++){const d=month.slice(0,8)+String(i).padStart(2,'0'),items=by.get(d)||[];days.push('<button type="button" class="x31-day '+(d===s?'selected ':'')+(d===today()?'today':'')+'" data-x31="calendar-date" data-date="'+d+'" aria-label="'+d+' '+items.length+' 项"><b>'+i+'</b><span>'+items.slice(0,3).map(e=>'<i class="kind-'+esc(e.kind)+'"></i>').join('')+'</span>'+(items.length?'<small>'+items.length+'</small>':'')+'</button>')}
  content='<div class="x31-calendar-grid">'+['一','二','三','四','五','六','日'].map(x=>'<small>'+x+'</small>').join('')+days.join('')+'</div>'
 }else if(mode==='week'){
  content='<div class="x31-week">'+Array.from({length:7},(_,i)=>{const d=C.shift(start,i),rows=by.get(d)||[];return '<button type="button" class="'+(d===s?'selected':'')+'" data-x31="calendar-date" data-date="'+d+'"><small>'+['一','二','三','四','五','六','日'][i]+'</small><b>'+C.parseDay(d).getDate()+'</b><small>'+rows.length+' 项</small></button>'}).join('')+'</div>'
 }
 const group=mode==='agenda'?Array.from(by.keys()).sort():mode==='week'?Array.from({length:7},(_,i)=>C.shift(start,i)).filter(d=>d===s||by.has(d)):[s];
 const list=group.map(d=>'<section class="x31-day-list"><div class="x31-head"><div><b>'+esc(d)+'</b><small>'+new Intl.DateTimeFormat('zh-CN',{weekday:'long'}).format(C.parseDay(d))+'</small></div>'+btn('calendar-add','＋ 添加','data-date="'+d+'"','text-link')+'</div>'+((by.get(d)||[]).map(eventRow).join('')||empty('无安排'))+'</section>').join('');
 return '<div class="view-header"><div><h1>生活日历</h1><p>把安排、承诺、期限和复核放在同一时间视图。</p></div>'+btn('calendar-add','＋ 事项','data-date="'+s+'"','primary')+'</div><section class="panel x31-panel">'+modes+toolbar+content+'<div class="x31-legend">'+Object.entries(evTypes).map(([k,t])=>'<span><i class="kind-'+k+'"></i>'+esc(t)+'</span>').join('')+'</div></section><section class="panel x31-panel">'+(list||empty('该时间段暂无安排。'))+'</section>'
}
root.calendarView=calendarView;
root.moduleView=function(m){
 if(!C.enabled(vault,m))return domainPanel(m);
 if(m==='legacy')return domainPanel(m)+oldDomain(m);
 return oldDomain(m)
};
root.settingsView=()=>oldSettings()+section('模块与本机 AI','管理专业模块和独立运行的本机语言模型。','<div class="x31-inline">'+btn('modules','打开模块管理')+btn('local-ai','端侧模型与助手','','primary')+'</div>')+section('数据完整性','检查各业务集合的记录标识、数组结构和空间引用，不修改、不删除任何数据。',btn('integrity-audit','运行完整性检查','','secondary'));
root.render=function(){if(!vault)return;oldRender();syncNav();const ai=$('#aiMode');if(ai&&vault.preferences?.ai?.mode==='device')ai.value='device'};
function route(v){if(v==='modules')return moduleManager;if(v==='local-ai')return localAIView;if(v.startsWith('module:'))return ()=>customView(v.slice(7));return null}
let importCtx=null,modelStatus='';
function takeImportContext(){const c=importCtx;importCtx=null;return c}
function linkImported(c,docs){if(c.state!==vault)throw Error('保险库已切换');for(const d of docs)C.linkEvidence(vault,c.space,c.type,c.id,d.id)}
function afterImport(c){if(!c||!vault||c.state!==vault||(c.space!==space()))return;setTimeout(()=>{if(!vault)return;if(c.type==='asset')root.XuchengOpenAssetDialog(c.id);else openObject(c.id)},0)}
function localAIView(){
 const bridge=root.AndroidBridge,supported=bridge?.localModelSupported?.()||false,ready=bridge?.localModelReady?.()||false,busy=bridge?.localModelBusy?.()||false,diagnostics=bridge?.localModelDiagnostics?.()||'原生引擎状态不可读取';
 return '<div class="view-header"><div><h1>端侧智能</h1><p>语言模型在本手机 CPU 执行。无需账户、API Key 或在线推理服务。</p></div></div>'+section('本机模型','当前支持经 SHA-256 校验的官方 Qwen2.5 0.5B Instruct Q4_K_M 模型；模型独立保存，不进入个人数据备份。','<div class="x31-metrics">'+info('运行环境',supported?'ARM64 CPU':'当前设备不支持')+info('模型',ready?'已安装':'未安装')+info('状态',busy?'处理中':'空闲')+'</div><p class="tiny muted">'+esc(diagnostics)+'</p><div class="x31-inline">'+btn('model-import','从本机导入 GGUF','','primary')+btn('model-download','下载推荐模型')+btn('model-delete','删除模型')+btn('model-test','运行推理自检')+'</div><p id="x31ModelStatus" role="status" class="tiny muted">'+esc(modelStatus||'模型文件校验与推理自检是两个独立步骤。')+'</p>'+btn('model-enable',vault.preferences.ai?.mode==='device'?'当前已启用端侧 AI':'设为快速记录的 AI 引擎','','primary'))+section('本机助手','只发送你在此处输入的文字给本机模型，不读取保险库或密码。','<form id="x31AIForm"><label>需要整理的内容<textarea id="x31AIPrompt" rows="4" maxlength="1800" placeholder="例如：帮我把这段话整理成三项行动。"></textarea></label><div class="x31-inline"><button type="submit" class="primary" '+(!ready||busy?'disabled':'')+'>本机生成</button>'+btn('model-cancel','停止推理')+'</div></form><pre id="x31AIOutput" class="x31-output" aria-live="polite"></pre><p class="tiny muted">小模型可能遗漏、误解或生成错误信息。结果只作为建议，不自动修改数据。</p>')
}
root.XuchengLocalModelStatus=(message,error)=>{modelStatus=error?'失败：'+error:message;const el=$('#x31ModelStatus');if(el)el.textContent=modelStatus;if(vault&&currentView==='local-ai'&&!$('#x31AIPrompt')?.value)root.render()};
root.XuchengV31={enabled:m=>C.enabled(vault,m),assetScope,route,domainPanel,documentLinks,augmentAssetDialog,openObject,search:q=>C.search(vault,space(),q),reminderRows:v=>C.reminders(v,today()),takeImportContext,linkImported,afterImport};
root.lock=function(){importCtx=null;root.AndroidBridge?.cancelLocalModel?.();state.filters={};state.tabs={};state.assetPoint=null;for(const id of ['x31ObjectDialog']){const d=$('#'+id);if(d){if(d.open)d.close();d.innerHTML=''}}if($('#x31AIPrompt'))$('#x31AIPrompt').value='';if($('#x31AIOutput'))$('#x31AIOutput').textContent='';oldLock()};
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-x31]');if(!b||!vault)return;
 const a=b.dataset.x31,id=b.dataset.id,m=b.dataset.module,c=b.dataset.collection;
 e.preventDefault();e.stopImmediatePropagation();
 if(saving&&a!=='close'){toast('正在保存，请稍候');return}
 try{
 switch(a){
 case 'close':if(!saving)b.closest('dialog')?.close();break;
 case 'tab':state.tabs[m]=c;state.filters[m]='';root.render();break;
 case 'new-object':openObject(null,m,c);break;
 case 'open-object':closeDialog('x3AssetDialog');openObject(id);break;
 case 'new-child':openObject(null,m,c,{[b.dataset.field]:id});break;
 case 'archive-object':{const o=findObject(id);if(o&&confirm('归档此对象？原文件和原始记录不会删除。'))await commit(['typedObjects'],v=>C.removeObject(v,space(),o,iso()),'对象已归档',()=>closeDialog('x31ObjectDialog'));break}
 case 'open-doc':trigger('doc-open',id);break;
 case 'open-record':closeDialog('x31ObjectDialog');trigger('record-open',id);break;
 case 'open-project':closeDialog('x31ObjectDialog');trigger('project-open',id);break;
 case 'open-asset':root.setView('assets');root.XuchengOpenAssetDialog(id);break;
 case 'link':case 'unlink':{const t=b.dataset.type,doc=a==='link'?b.closest('.x31-evidence').querySelector('.x31-doc-select').value:b.dataset.doc;if(!doc){toast('请选择文件');break}await commit(['relationships'],v=>a==='link'?C.linkEvidence(v,space(),t,id,doc):C.unlinkEvidence(v,space(),t,id,doc),a==='link'?'已关联原文件':'已解除关联',()=>{if(t==='asset')root.XuchengOpenAssetDialog(id);else openObject(id)});break}
 case 'import-evidence':if(!root.AndroidBridge?.pickDocuments){toast('请先从文档资源导入');break}importCtx={state:vault,space:space(),type:b.dataset.type,id};b.closest('dialog')?.close();root.AndroidBridge.pickDocuments();break;
 case 'modules':closeDialog('x31ObjectDialog');root.setView('modules');break;
 case 'open-module':root.setView('module:'+id);break;
 case 'module-enable':case 'module-disable':case 'module-uninstall':case 'module-reinstall':
  if(a==='module-uninstall'&&!confirm('卸载模块入口，保留其数据及结构？'))break;
  await commit(['modulePackages','preferences'],v=>C.setModule(v,id,a.slice(7)),a==='module-uninstall'?'模块已卸载，数据保留':'模块状态已更新');break;
 case 'module-import':{
  let f=$('#x31ModuleFile');if(!f){f=document.createElement('input');f.id='x31ModuleFile';f.type='file';f.accept='.xmod,.json,application/json';f.hidden=true;document.body.appendChild(f);f.addEventListener('change',async()=>{const file=f.files[0];if(!file||!vault)return;try{if(file.size>131072)throw Error('模块包不能超过 128 KB');const data=C.validateManifest(JSON.parse(await file.text()));if(confirm('安装或升级模块「'+data.name+'」 '+data.version+'？'))await commit(['modulePackages'],v=>C.install(v,data),'模块已安装，可直接打开')}catch(err){toast(err.message)}finally{f.value=''}})}
  f.value='';f.click();break}
 case 'module-template':await commit(['modulePackages'],v=>C.install(v,C.template),'车辆养护已安装');break;
 case 'module-template-export':case 'module-export':{const data=a==='module-template-export'?C.template:(vault.modulePackages||[]).find(p=>p.manifest.id===id)?.manifest;if(data)root.download(data.id+'.xmod',new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));break}
 case 'asset-range':state.assetRange=b.dataset.range;state.assetPoint=null;root.render();break;
 case 'asset-scope':state.assetScope=b.dataset.scope;state.assetPoint=null;root.render();break;
 case 'calendar-mode':state.calendarMode=b.dataset.mode;root.render();break;
 case 'calendar-date':state.selected=b.dataset.date;root.render();break;
 case 'calendar-today':state.selected=today();root.render();break;
 case 'calendar-prev':case 'calendar-next':{const n=a==='calendar-next'?1:-1;state.selected=state.calendarMode==='month'?C.monthShift(state.selected,n):C.shift(state.selected,n*({week:7,day:1,agenda:30}[state.calendarMode]||1));root.render();break}
 case 'calendar-add':root.openQuick('general','event');$('#quickDate').value=b.dataset.date;captureManualFields.add('quickDate');captureManualType=true;break;
 case 'event':{const k=b.dataset.kind;if(k==='asset')root.XuchengOpenAssetDialog(id);else if(k==='object')openObject(id);else trigger(({record:'record-open',legacy:'legacy-open',project:'project-open'})[k],id);break}
 case 'complete':root.openComplete(id);break;
 case 'local-ai':root.setView('local-ai');break;
 case 'model-import':if(!root.AndroidBridge?.localModelSupported?.())throw Error('此设备不支持本机模型');root.AndroidBridge.pickLocalModel();break;
 case 'model-download':if(!root.AndroidBridge?.localModelSupported?.())throw Error('此设备不支持本机模型');if(confirm('下载官方推荐模型，约 0.5 GB。仅下载模型文件，不上传个人数据。建议使用 Wi-Fi。'))root.AndroidBridge.downloadLocalModel();break;
 case 'model-delete':if(confirm('删除本机模型文件？你的生活资料不会受影响。'))root.AndroidBridge?.deleteLocalModel?.();break;
 case 'model-cancel':root.AndroidBridge?.cancelLocalModel?.();break;
 case 'integrity-audit':{const report=C.integrityAudit(vault);const lines=Object.entries(report.counts).map(([k,n])=>k+'：'+n+' 条').join('\\n');alert((report.ok?'数据完整性检查通过':'发现需要检查的问题')+'\\n\\n'+lines+(report.issues.length?'\\n\\n'+report.issues.join('\\n'):'\\n未发现重复标识或无效空间引用。'));break;}
 case 'model-test':{const answer=await root.nativeAIRequest([{role:'system',content:'只回复 OK。'},{role:'user',content:'请回复 OK。'}],{mode:'device'});if(!answer.trim())throw Error('模型未返回内容');modelStatus='推理自检成功：'+answer.trim().slice(0,80);toast(modelStatus);root.render();break;}
 case 'model-enable':if(!root.AndroidBridge?.localModelReady?.())throw Error(root.AndroidBridge?.localModelDiagnostics?.()||'请先安装有效模型');{const probe=await root.nativeAIRequest([{role:'system',content:'只回复 OK。'},{role:'user',content:'请回复 OK。'}],{mode:'device'});if(!probe.trim())throw Error('模型自检没有返回内容');const enabled=await commit(['preferences'],v=>{v.preferences.ai={...v.preferences.ai,mode:'device'}},'端侧 AI 已通过推理自检并启用');if(!enabled)throw Error('模型已自检，但配置未能保存');modelStatus='推理自检成功：'+probe.trim().slice(0,80)}break;
 }
 }catch(err){if(a==='model-test'||a==='model-enable'){modelStatus='自检失败：'+(err.message||'未知错误');if(currentView==='local-ai')root.render()}toast(err.message||'操作失败')}
},true);
document.addEventListener('input',e=>{
 const m=e.target.dataset?.x31Filter;if(!m||!vault||e.isComposing)return;state.filters[m]=e.target.value;
 const c=C.schema(vault,m,state.tabs[m]),target=document.getElementById('x31Rows-'+m);if(!target||!c)return;
 const q=state.filters[m].trim().toLowerCase(),rows=objRows(m,c.id).filter(o=>!q||[objectName(o),...Object.values(o.data||{})].join(' ').toLowerCase().includes(q));
 target.innerHTML=rows.map(o=>objectSummary(m,c,o)).join('')||empty('未找到对象')
});
document.addEventListener('change',e=>{if(e.target.id==='x31AssetPoint'){state.assetPoint=e.target.value;root.render()}});
document.addEventListener('submit',async e=>{
 if(!['x31ObjectForm','x31AIForm'].includes(e.target.id))return;
 e.preventDefault();e.stopImmediatePropagation();if(!vault)return;
 if(e.target.id==='x31AIForm'){
  const text=$('#x31AIPrompt').value.trim(),out=$('#x31AIOutput'),submit=e.target.querySelector('button[type="submit"]');if(!text||submit.disabled)return;
  if(/密码|私钥|验证码|助记词|恢复码/.test(text)){out.textContent='请勿把凭据作为模型输入。';return}
  const owner=vault;submit.disabled=true;out.textContent='正在手机本机推理…';
  try{const answer=await root.nativeAIRequest([{role:'system',content:'你是谨慎的中文个人生活助手。只根据用户输入给出简洁建议，不编造事实，不代替专业判断。'},{role:'user',content:text}],{mode:'device'});if(vault===owner&&out.isConnected)out.textContent=answer}catch(err){if(vault===owner&&out.isConnected)out.textContent='推理失败：'+err.message}finally{submit.disabled=false}
  return
 }
 const form=e.target,id=form.dataset.id,m=form.dataset.module,c=form.dataset.collection,old=id?findObject(id):null;
 if(id&&!old){toast('对象不存在');return}
 try{
  const raw={};for(const field of form.querySelectorAll('[data-field]'))raw[field.dataset.field]=field.value;
  const data=C.validateData(vault,space(),m,c,raw),projectId=$('#x31ObjectProject').value||null,recordId=$('#x31ObjectRecord').value||null;
  const item={id:old?.id||crypto.randomUUID(),spaceId:space(),moduleId:m,collectionId:c,data,projectId,recordId,createdAt:old?.createdAt||iso(),updatedAt:iso()};
  await commit(['typedObjects'],v=>{v.typedObjects=old?v.typedObjects.map(x=>x.id===old.id?item:x):[item,...v.typedObjects]},'已加密保存',()=>closeDialog('x31ObjectDialog'));
 }catch(err){toast(err.message)}
},true);
})(window);
