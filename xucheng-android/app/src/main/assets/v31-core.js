(function createCore(root){
'use strict';
const arr=x=>Array.isArray(x)?x:[];
const str=x=>String(x??'');
const scope=(x,s)=>(x.spaceId||'personal')===(s||'personal');
const day=d=>{const x=d instanceof Date?d:new Date(d??Date.now());return [x.getFullYear(),String(x.getMonth()+1).padStart(2,'0'),String(x.getDate()).padStart(2,'0')].join('-')};
const parseDay=s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const [y,m,d]=s.split('-').map(Number);if(y<1900||y>2200)return null;const t=new Date(y,m-1,d,12);return day(t)===s?t:null};
const shift=(s,n)=>{const d=parseDay(s);if(!d)throw Error('无效日期');d.setDate(d.getDate()+n);return day(d)};
const monthStart=s=>s.slice(0,7)+'-01';
const monthShift=(s,n)=>{const d=parseDay(monthStart(s));d.setMonth(d.getMonth()+n);return day(d)};
const wkStart=s=>shift(s,-((parseDay(s).getDay()+6)%7));
const finite=x=>x!==null&&x!==''&&Number.isFinite(Number(x));
const cents=x=>finite(x)?Math.round(Number(x)*100):null;
const validId=s=>typeof s==='string'&&/^[a-z][a-z0-9_]{0,39}$/.test(s)&&!['constructor','prototype'].includes(s);
const field=(key,label,type='text',extra={})=>({key,label,type,...extra});
const req=(key,label,type='text',extra={})=>field(key,label,type,{required:true,...extra});
const title=label=>req('name',label);
const memo=(label='备注')=>field('notes',label,'textarea');
const date=(key,label,required=false)=>field(key,label,'date',{required});
const num=(key,label,min=0,max=1e9,required=true)=>field(key,label,'number',{required,min,max});
const sel=(key,label,options,required=true)=>field(key,label,'select',{required,options:options.map(x=>typeof x==='string'?{value:x,label:x}:x)});
const ref=(key,label,target,required=true)=>field(key,label,'ref',{required,target});
const status=()=>sel('status','状态',[{value:'open',label:'进行中'},{value:'done',label:'已完成'},{value:'paused',label:'暂停'}]);
const due=(dateField,label,doneField='status',repeat='none')=>({dateField,label,doneField,repeat});
const collection=(id,name,fields,extra={})=>({id,name,fields,...extra});
const builtin={
body:{id:'body',name:'身体健康',version:'1.0.0',description:'按指标持续观测，记录改善计划，不作医学诊断。',collections:[
 collection('metric','健康指标',[title('指标名称'),req('unit','单位'),num('target','个人目标',-1e6,1e6,false),memo('记录说明')]),
 collection('measurement','观测记录',[ref('metric','指标','metric'),num('value','实测值',-1e6,1e6),date('date','观测日期',true),memo('情境或来源')],{titleRef:'metric'}),
 collection('care_plan','改善计划',[title('计划名称'),req('action','改善行动','textarea'),date('due','下次复核'),status(),memo()],{calendar:due('due','健康计划复核')})
]},
money:{id:'money',name:'经济与财务',version:'1.0.0',description:'按账户记录流水与预算，资产净值在资产工作台独立估算。',collections:[
 collection('account','收支账户',[title('账户名称'),sel('category','账户类型',['现金','银行','电子钱包','其他']),num('opening','期初余额（元）',-1e12,1e12,false),date('opening_date','期初日期'),memo('仅记脱敏线索')]),
 collection('transaction','收支流水',[ref('account','账户','account'),sel('direction','收支方向',[{value:'expense',label:'支出'},{value:'income',label:'收入'}]),num('amount','金额（元）',0,1e12),req('category','类别'),date('date','发生日期',true),field('name','摘要'),memo()],{titleRef:'account'}),
 collection('budget','月度预算',[title('预算类别（与流水类别一致）'),num('limit','月预算（元）',0,1e12),date('month','预算月份（任选当月日期）',true),memo()])
]},
skill:{id:'skill',name:'技能成长',version:'1.0.0',description:'一个技能一个成长档案，训练、阶段和作品互相关联。',collections:[
 collection('skill','技能档案',[title('技能名称'),field('goal','学习目标','textarea'),sel('level','当前阶段',['入门','基础','进阶','熟练','精通']),date('review','下次复盘'),memo()],{calendar:due('review','技能复盘','')}),
 collection('practice','练习日志',[ref('skill','所属技能','skill'),date('date','练习日期',true),num('minutes','练习分钟',1,1440),req('result','练习内容与结果','textarea'),num('rating','自评（1—5）',1,5,false)],{titleRef:'skill'}),
 collection('milestone','课程与阶段',[ref('skill','所属技能','skill'),title('阶段或课程'),field('criteria','完成标准','textarea'),date('due','目标日期'),status(),memo()],{calendar:due('due','技能阶段')}),
 collection('work','作品成果',[ref('skill','所属技能','skill'),title('作品名称'),date('date','完成日期',true),memo('作品说明（凭证可关联文档）')])
]},
mind:{id:'mind',name:'认知与知识',version:'1.0.0',description:'以知识对象、来源、研究与关系组织认知，而非堆积笔记。',collections:[
 collection('concept','知识对象',[title('概念或主题'),req('definition','自己的理解','textarea'),field('source','来源或出处'),field('tags','关键词'),date('review','下次复核')],{calendar:due('review','知识复核','')}),
 collection('research','阅读与研究',[title('研究问题或书名'),field('source','书目、作者或链接'),field('finding','发现与证据','textarea'),field('uncertainty','尚未验证的假设','textarea'),date('review','下次推进'),status()],{calendar:due('review','研究推进')}),
 collection('knowledge_link','知识关系',[ref('from','起点','concept'),sel('relation','关系类型',['包含','因果','支持','反例','对比','关联']),ref('to','终点','concept'),memo('关系依据')],{titleRef:'from',noSelf:['from','to']})
]},
homeflow:{id:'homeflow',name:'家庭生活',version:'1.0.0',description:'成员、设备、证件和维修记录，重要期限自动进入日历。',collections:[
 collection('member','家庭成员',[title('姓名或称呼'),field('relation','家庭关系'),date('birthday','生日'),memo()],{calendar:due('birthday','家庭生日','','yearly')}),
 collection('device','设备与物品',[title('设备或物品名称'),field('location','存放位置'),field('brand','品牌型号'),date('warranty','保修到期'),date('maintenance','下次维护'),memo('说明及资料位置')],{calendar:due('maintenance','设备维护',''),extraCalendar:[due('warranty','保修到期','')]}),
 collection('maintenance','维护日志',[ref('device','设备','device'),date('date','维护日期',true),req('action','维护内容','textarea'),num('cost','费用（元）',0,1e12,false),memo()],{titleRef:'device'}),
 collection('certificate','证件与合同',[title('证件或合同名称'),field('holder','持有人'),field('location','原件位置'),date('expiry','有效期或到期日'),memo('办理线索（不记录完整证件号）')],{calendar:due('expiry','证件/合同到期','')})
]},
relation:{id:'relation',name:'社会关系',version:'1.0.0',description:'联系人、真实互动与承诺，不设人际关系评分。',collections:[
 collection('contact','联系人',[title('姓名或称呼'),field('group','关系分组'),field('channel','联系渠道'),date('birthday','生日'),date('followup','下次联系'),memo('必要的背景信息')],{calendar:due('followup','联系提醒',''),extraCalendar:[due('birthday','生日','','yearly')]}),
 collection('interaction','互动历史',[ref('contact','联系人','contact'),date('date','互动日期',true),sel('channel','互动方式',['见面','电话','消息','其他']),req('content','沟通内容','textarea')],{titleRef:'contact'}),
 collection('commitment','承诺与跟进',[ref('contact','联系人','contact'),title('承诺事项'),date('due','约定日期'),status(),memo('完成结果或下一步')],{calendar:due('due','承诺跟进')})
]},
legacy:{id:'legacy',name:'人生连续性',version:'1.0.0',description:'交接资料、可信联系人和演练清单；仅由用户主动授权交付。',collections:[
 collection('trustee','可信联系人',[title('联系人称呼'),field('channel','联系渠道'),req('scope','授权范围与条件','textarea'),memo('仅供合法交接，不自动释放数据')]),
 collection('handover_step','交接清单',[title('交接步骤'),ref('trustee','协助人','trustee',false),req('instruction','办理指引','textarea'),date('review','复核期限'),status(),memo('原件或证据说明')],{calendar:due('review','交接复核')}),
 collection('drill','恢复演练',[title('演练事项'),date('date','演练日期',true),sel('outcome','结果',['通过','待改进','未完成']),memo('演练结果与缺口')])
]}
};
function validateCalendar(raw,fields){
 if(!raw||typeof raw!=='object')throw Error('无效日历定义');
 const find=k=>fields.find(f=>f.key===k);
 if(find(raw.dateField)?.type!=='date')throw Error('日历字段必须为日期');
 const doneField=raw.doneField||'';
 if(doneField&&find(doneField)?.type!=='select')throw Error('办结字段无效');
 const repeat=raw.repeat||'none';if(!['none','yearly'].includes(repeat))throw Error('仅支持无重复或按年重复');
 return {dateField:raw.dateField,label:str(raw.label||'到期').slice(0,40),doneField,repeat};
}
function validateManifest(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||raw.format!=='XUCHENG-MODULE'||raw.apiVersion!==1)throw Error('不是受支持的序程模块包');
 if(typeof raw.id!=='string'||!/^ext\.[a-z][a-z0-9-]{1,39}$/.test(raw.id))throw Error('扩展模块 ID 必须以 ext. 开头');
 if(!/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(str(raw.version)))throw Error('模块版本格式无效');
 if(typeof raw.name!=='string'||!raw.name.trim()||raw.name.length>60)throw Error('模块名称无效');
 if(!Array.isArray(raw.collections)||raw.collections.length<1||raw.collections.length>12)throw Error('需要 1—12 个集合');
 const ids=new Set();
 const collections=raw.collections.map(c=>{
   if(!c||!validId(c.id)||ids.has(c.id)||typeof c.name!=='string'||!c.name.trim()||c.name.length>60||!Array.isArray(c.fields)||c.fields.length<1||c.fields.length>20)throw Error('集合定义无效或重复');
   ids.add(c.id);const keys=new Set();
   const fields=c.fields.map(f=>{
     if(!f||!validId(f.key)||keys.has(f.key)||typeof f.label!=='string'||!f.label.trim()||f.label.length>60||!['text','textarea','number','date','select','ref'].includes(f.type))throw Error('字段定义无效或重复');
     keys.add(f.key);const out={key:f.key,label:f.label.trim(),type:f.type,required:!!f.required};
     if(f.type==='select'){if(!Array.isArray(f.options)||!f.options.length||f.options.length>30)throw Error('选择项无效');const seen=new Set();out.options=f.options.map(o=>{if(!o||typeof o.value!=='string'||!o.value||o.value.length>80||seen.has(o.value)||typeof o.label!=='string'||o.label.length>80)throw Error('选项无效或重复');seen.add(o.value);return {value:o.value,label:o.label}})}
     if(f.type==='number'){out.min=finite(f.min)?Number(f.min):-1e12;out.max=finite(f.max)?Number(f.max):1e12;if(out.min>out.max||Math.abs(out.min)>1e12||Math.abs(out.max)>1e12)throw Error('数字范围无效')}
     if(f.type==='ref'){if(!validId(f.target))throw Error('引用目标无效');out.target=f.target}
     return out;
   });
   const out={id:c.id,name:c.name.trim(),fields};
   if(c.titleRef){if(fields.find(f=>f.key===c.titleRef)?.type!=='ref')throw Error('标题引用无效');out.titleRef=c.titleRef}
   if(!fields.some(f=>f.key==='name'&&f.type==='text'&&f.required)&&!out.titleRef)throw Error('集合须有必填 name 文本或标题引用');
   if(c.calendar)out.calendar=validateCalendar(c.calendar,fields);
   return out;
 });
 for(const c of collections)for(const f of c.fields)if(f.type==='ref'&&!ids.has(f.target))throw Error('引用只能指向同一模块内存在的集合');
 return {format:'XUCHENG-MODULE',apiVersion:1,id:raw.id,name:raw.name.trim(),version:raw.version,description:str(raw.description).slice(0,400),collections};
}
const template={format:'XUCHENG-MODULE',apiVersion:1,id:'ext.vehicle',name:'车辆养护',version:'1.0.0',description:'运行时扩展模块示例：车辆档案和保养日志。',collections:[
 collection('vehicle','车辆档案',[title('车辆名称'),field('plate','车牌提示'),num('mileage','当前里程（km）',0,2e6,false),date('due','下次保养'),memo()],{calendar:due('due','车辆保养','')}),
 collection('service','保养记录',[ref('vehicle','车辆','vehicle'),date('date','保养日期',true),num('cost','费用（元）',0,1e6,false),req('content','保养内容','textarea')],{titleRef:'vehicle'})
]};
function normalize(v){
 v.version=8;v.typedObjects=arr(v.typedObjects);v.relationships=arr(v.relationships);
 v.modulePackages=arr(v.modulePackages).map(p=>{try{return {...p,manifest:validateManifest(p.manifest),installed:p.installed!==false,enabled:p.enabled!==false}}catch{return null}}).filter(Boolean);
 v.preferences=v.preferences||{};v.preferences.modules=v.preferences.modules||{};
 v.assets=arr(v.assets).map(a=>({...a,valuationHistory:history(a)}));
 return v;
}
function upsertAsset(v,item,id,scopeId){
 const rows=arr(v.assets),key=str(id||item?.id);if(!item||!key)throw Error('资产标识无效');const matches=rows.filter(x=>x.id===key);
 if(id){if(matches.length!==1)throw Error(matches.length?'资产标识重复，已阻止覆盖':'待编辑资产不存在，已阻止误新增');const old=matches[0],oldSpace=old.spaceId||'personal';if(scopeId&&oldSpace!==scopeId)throw Error('资产所属空间已变化，请刷新后重试');const next=rows.map(x=>x.id===key?{...old,...item,id:key,spaceId:oldSpace,createdAt:old.createdAt||item.createdAt}:x);if(next.length!==rows.length||next.filter(x=>x.id===key).length!==1)throw Error('资产更新完整性校验失败');v.assets=next;return next.find(x=>x.id===key)}
 if(matches.length)throw Error('资产标识冲突，请重试');const next=[item,...rows];if(next.length!==rows.length+1||next.filter(x=>x.id===key).length!==1)throw Error('资产新增完整性校验失败');v.assets=next;return item;
}
function integrityAudit(v){
 const specs=[['items','生活记录'],['legacyRecords','交接资料'],['assets','资产'],['projects','项目'],['projectGroups','项目组'],['projectNodes','项目目录'],['documents','文档'],['deletedDocuments','回收站文件'],['typedObjects','专业对象'],['relationships','关联关系'],['modulePackages','扩展模块']],issues=[],counts={};
 for(const [key,label] of specs){const rows=v?.[key];counts[key]=Array.isArray(rows)?rows.length:0;if(rows==null)continue;if(!Array.isArray(rows)){issues.push(label+'数据结构不是数组');continue}const seen=new Set();for(const row of rows){const rowId=key==='modulePackages'?row?.manifest?.id:row?.id;if(!row||typeof row!=='object'||!rowId){issues.push(label+'存在缺少标识的数据');continue}if(seen.has(rowId))issues.push(label+'存在重复标识：'+rowId);seen.add(rowId)}}
 const spaceIds=new Set(arr(v?.spaces).map(x=>x.id));for(const key of ['items','legacyRecords','assets','projects','documents','typedObjects'])for(const row of arr(v?.[key]))if(row?.spaceId&&!spaceIds.has(row.spaceId))issues.push(key+'存在未知空间：'+row.spaceId);
 return {ok:issues.length===0,issues:[...new Set(issues)],counts};
}
function modules(v){return [...Object.values(builtin),...arr(v.modulePackages).filter(p=>p.installed).map(p=>p.manifest)]}
function moduleBy(v,id){return builtin[id]||arr(v.modulePackages).find(p=>p.manifest.id===id&&p.installed)?.manifest||null}
function enabled(v,id){if(Object.hasOwn(builtin,id))return v.preferences?.modules?.[id]!==false;return !!arr(v.modulePackages).find(p=>p.manifest.id===id&&p.installed&&p.enabled)}
function objects(v,s,m,c){return arr(v.typedObjects).filter(o=>scope(o,s)&&!o.deletedAt&&(!m||o.moduleId===m)&&(!c||o.collectionId===c))}
function schema(v,m,c){return moduleBy(v,m)?.collections.find(x=>x.id===c)||null}
function versionCmp(a,b){const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]-y[i];return 0}
function install(v,raw){
 const manifest=validateManifest(raw),old=arr(v.modulePackages).find(p=>p.manifest.id===manifest.id);
 if(!old){v.modulePackages=[...arr(v.modulePackages),{manifest,installed:true,enabled:true}];return manifest}
 const cmp=versionCmp(manifest.version,old.manifest.version);
 if(cmp<0)throw Error('不能降级模块');
 if(cmp===0&&JSON.stringify(old.manifest)!==JSON.stringify(manifest))throw Error('同一版本不可替换结构，请提高版本号');
 if(cmp>0){
   const data=arr(v.typedObjects).filter(o=>o.moduleId===manifest.id);
   for(const c of old.manifest.collections){
     if(!data.some(o=>o.collectionId===c.id))continue;
     const next=manifest.collections.find(x=>x.id===c.id);if(!next)throw Error('升级不能移除已有数据的集合');
     for(const f of c.fields){const n=next.fields.find(x=>x.key===f.key);if(!n||n.type!==f.type||n.target!==f.target)throw Error('升级不能删除或改变已有字段类型');if(f.type==='select'&&f.options.some(o=>!n.options.some(q=>q.value===o.value)))throw Error('升级不能删除已有选项')}
     for(const n of next.fields)if(n.required&&(!c.fields.some(f=>f.key===n.key&&f.required)))throw Error('已有数据的集合不可直接新增必填字段');
   }
 }
 v.modulePackages=arr(v.modulePackages).map(p=>p===old?{manifest,installed:true,enabled:true}:p);return manifest;
}
function setModule(v,id,action){
 if(Object.hasOwn(builtin,id)){if(action==='uninstall')throw Error('内置模块可停用，不能卸载');v.preferences={...v.preferences,modules:{...v.preferences?.modules,[id]:action==='enable'}};return}
 const p=arr(v.modulePackages).find(x=>x.manifest.id===id);if(!p)throw Error('模块不存在');
 if(!['enable','disable','uninstall','reinstall'].includes(action))throw Error('未知生命周期操作');
 v.modulePackages=v.modulePackages.map(x=>x!==p?x:{...p,installed:action==='uninstall'?false:action==='reinstall'?true:p.installed,enabled:action==='enable'||action==='reinstall'});
}
function validateData(v,s,m,c,raw){
 const def=schema(v,m,c);if(!def||!enabled(v,m))throw Error('模块未启用');
 const out={};
 for(const f of def.fields){
   const x=raw[f.key],empty=x==null||str(x).trim()==='';
   if(empty){if(f.required)throw Error('请填写'+f.label);out[f.key]=f.type==='number'?null:'';continue}
   if(f.type==='number'){if(!finite(x)||Number(x)<(f.min??-1e12)||Number(x)>(f.max??1e12))throw Error(f.label+' 超出有效范围');out[f.key]=Number(x)}
   else if(f.type==='date'){if(!parseDay(str(x)))throw Error(f.label+' 日期无效');out[f.key]=str(x)}
   else if(f.type==='select'){if(!f.options.some(o=>o.value===x))throw Error(f.label+' 选项无效');out[f.key]=x}
   else if(f.type==='ref'){if(!objects(v,s,m,f.target).some(o=>o.id===x))throw Error(f.label+' 引用已不存在或不在当前空间');out[f.key]=x}
   else{const val=str(x).trim();if(val.length>(f.type==='textarea'?4000:240))throw Error(f.label+' 太长');out[f.key]=val}
 }
 if(def.noSelf&&out[def.noSelf[0]]===out[def.noSelf[1]])throw Error('知识对象不能与自身建立这类关系');
 return out;
}
function objectName(v,o,seen=new Set()){
 if(!o)return '未找到对象';if(seen.has(o.id))return '关联对象';seen.add(o.id);
 const def=schema(v,o.moduleId,o.collectionId),d=o.data||{};
 if(d.name)return d.name;
 const parent=def?.titleRef&&arr(v.typedObjects).find(x=>x.id===d[def.titleRef]&&scope(x,o.spaceId));
 return (parent?objectName(v,parent,seen):def?.name||'对象')+(d.date?' · '+d.date:'');
}
function children(v,s,o){const m=moduleBy(v,o.moduleId);return arr(m?.collections).flatMap(c=>c.fields.filter(f=>f.type==='ref'&&f.target===o.collectionId).map(f=>({collection:c,field:f,rows:objects(v,s,o.moduleId,c.id).filter(x=>x.data?.[f.key]===o.id)})))}
function removeObject(v,s,o,at){if(children(v,s,o).some(x=>x.rows.length))throw Error('请先处理关联子记录，再归档此对象');v.typedObjects=arr(v.typedObjects).map(x=>x.id===o.id?{...x,deletedAt:at}:x)}
function linkEvidence(v,s,fromType,fromId,toId){
 if(!['asset','object'].includes(fromType))throw Error('不支持的关联类型');
 const source=(fromType==='asset'?arr(v.assets):arr(v.typedObjects)).find(x=>x.id===fromId&&scope(x,s)&&!x.deletedAt);
 const doc=arr(v.documents).find(x=>x.id===toId&&scope(x,s)&&!x.deletedAt);
 if(!source||!doc)throw Error('对象或文件不存在于当前空间');
 if(!arr(v.relationships).some(r=>r.kind==='evidence'&&scope(r,s)&&r.fromType===fromType&&r.fromId===fromId&&r.toId===toId))v.relationships=[...arr(v.relationships),{spaceId:s,kind:'evidence',fromType,fromId,toType:'document',toId}];
}
function unlinkEvidence(v,s,t,id,doc){v.relationships=arr(v.relationships).filter(r=>!(scope(r,s)&&r.kind==='evidence'&&r.fromType===t&&r.fromId===id&&r.toId===doc))}
function evidence(v,s,t,id){return arr(v.relationships).filter(r=>scope(r,s)&&r.kind==='evidence'&&r.fromType===t&&r.fromId===id).map(r=>({id:r.toId,document:arr(v.documents).find(d=>d.id===r.toId&&scope(d,s)&&!d.deletedAt)||null,recycled:arr(v.deletedDocuments).some(d=>d.id===r.toId&&scope(d,s))}))}
function history(a){
 const map=new Map();
 for(const h of arr(a.valuationHistory)){const d=str(h.date).slice(0,10),value=cents(h.value);if(parseDay(d)&&value!==null&&value>=0)map.set(d,{date:d,value:value/100,kind:h.kind==='liability'?'liability':h.kind==='asset'?'asset':a.kind||'asset'})}
 const d=str(a.valuationDate||a.createdAt).slice(0,10),value=cents(a.currentValue);if(parseDay(d)&&value!==null&&value>=0)map.set(d,{date:d,value:value/100,kind:a.kind==='liability'?'liability':'asset'});
 return [...map.values()].sort((a,b)=>a.date.localeCompare(b.date))
}
function assetSummary(v,s){const rows=arr(v.assets).filter(x=>scope(x,s)&&!x.deletedAt),cats={};let asset=0,debt=0,unknown=0,known=0;for(const x of rows){const val=cents(x.currentValue);if(val===null||val<0){unknown++;continue}known++;if(x.kind==='liability')debt+=val;else{asset+=val;cats[x.category||'other']=(cats[x.category||'other']||0)+val}}return {asset:asset/100,debt:debt/100,net:(asset-debt)/100,known,unknown,categories:Object.entries(cats).map(([category,value])=>({category,value:value/100})).sort((a,b)=>b.value-a.value)}}
function assetTrend(v,s,asOf,start='1900-01-01'){
 const assets=arr(v.assets).filter(a=>scope(a,s)).map(a=>({a,h:history(a),created:str(a.createdAt).slice(0,10),retired:str(a.deletedAt).slice(0,10)}));
 const dates=new Set([asOf]);
 for(const x of assets){for(const h of x.h)if(h.date<=asOf&&h.date>=start)dates.add(h.date);if(parseDay(x.retired)&&x.retired<=asOf&&x.retired>=start)dates.add(x.retired)}
 if(start!=='1900-01-01'&&start<=asOf)dates.add(start);
 return [...dates].sort().map(date=>{
 let asset=0,debt=0,known=0,unknown=0;
 for(const x of assets){const first=[x.created,x.h[0]?.date].filter(parseDay).sort()[0];if(first&&first>date||x.retired&&x.retired<=date)continue;
 const last=x.h.filter(h=>h.date<=date).at(-1);
 if(date===asOf&&!x.a.deletedAt){const val=cents(x.a.currentValue);if(val===null){unknown++;continue}known++;if(x.a.kind==='liability')debt+=val;else asset+=val;continue}
 if(!last){unknown++;continue}known++;if(last.kind==='liability')debt+=cents(last.value);else asset+=cents(last.value);
 }
 return {date,asset:asset/100,debt:debt/100,net:(asset-debt)/100,known,unknown}
 }).filter(p=>p.known+p.unknown>0)
}
function occurs(base,start,end,repeat){
 if(!parseDay(base)||!parseDay(start)||!parseDay(end))return [];
 if(repeat!=='yearly')return base>=start&&base<=end?[base]:[];
 const out=[],y0=Number(start.slice(0,4)),y1=Number(end.slice(0,4));
 for(let y=y0;y<=y1&&y-y0<=2;y++){const d=String(y)+base.slice(4);if(parseDay(d)&&d>=start&&d<=end&&d>=base)out.push(d)}
 return out;
}
function typedEvents(v,s,start,end,allSpaces=false){
 const out=[];
 for(const o of arr(v.typedObjects)){
 if(o.deletedAt||!enabled(v,o.moduleId)||(!allSpaces&&!scope(o,s)))continue;
 const c=schema(v,o.moduleId,o.collectionId);if(!c)continue;
 for(const cfg of [c.calendar,...arr(c.extraCalendar)].filter(Boolean)){
 const dates=occurs(o.data?.[cfg.dateField],start,end,cfg.repeat);
 for(const d of dates)out.push({id:o.id,kind:'object',date:d,title:objectName(v,o)+' · '+cfg.label,status:cfg.doneField&&o.data?.[cfg.doneField]==='done'?'done':'open',time:'',key:o.id+':'+cfg.dateField,spaceId:o.spaceId});
 }
 }
 return out;
}
function calendar(v,s,start,end){
 const out=[],push=(x)=>{if(parseDay(x.date)&&x.date>=start&&x.date<=end)out.push(x)};
 for(const x of arr(v.items).filter(x=>scope(x,s)&&!x.deletedAt&&['task','reminder','event'].includes(x.type)))push({kind:'record',id:x.id,date:str(x.dueAt||x.date).slice(0,10),title:str(x.text),status:x.done?'done':'open',time:str(x.dueAt).slice(11,16)||x.time||'',type:x.type});
 for(const x of arr(v.legacyRecords).filter(x=>scope(x,s)&&!x.archived&&!x.deletedAt))push({kind:'legacy',id:x.id,date:x.dueDate,title:x.title+' · 交接复核',status:'open'});
 for(const x of arr(v.assets).filter(x=>scope(x,s)&&!x.deletedAt))push({kind:'asset',id:x.id,date:x.nextReviewDate,title:x.name+' · 资产复核',status:'open'});
 for(const x of arr(v.projects).filter(x=>scope(x,s)&&!x.archivedAt&&x.status!=='completed'))push({kind:'project',id:x.id,date:str(x.endDate||x.dueDate).slice(0,10),title:x.name+' · 项目期限',status:'open'});
 return [...out,...typedEvents(v,s,start,end)].sort((a,b)=>a.date.localeCompare(b.date)||str(a.time||'99:99').localeCompare(str(b.time||'99:99'))||str(a.title).localeCompare(str(b.title)));
}
function reminders(v,now){
 const end=shift(now,366),groups=new Map();
 for(const e of typedEvents(v,null,now,end,true).filter(x=>x.status!=='done')){if(!groups.has(e.key)||groups.get(e.key).date>e.date)groups.set(e.key,e)}
 for(const a of arr(v.assets).filter(x=>!x.deletedAt&&parseDay(x.nextReviewDate)&&x.nextReviewDate>=now))groups.set('asset-'+a.id,{key:'asset-'+a.id,date:a.nextReviewDate});
 return [...groups.values()].map(e=>({id:'v31-'+e.key,date:e.date}));
}
function search(v,s,q){const needle=str(q).trim().toLowerCase();if(!needle)return [];return objects(v,s).filter(o=>enabled(v,o.moduleId)&&[objectName(v,o),...Object.values(o.data||{}),moduleBy(v,o.moduleId)?.name].join(' ').toLowerCase().includes(needle)).slice(0,40).map(o=>({kind:'object',id:o.id,title:objectName(v,o),subtitle:moduleBy(v,o.moduleId)?.name+' · '+schema(v,o.moduleId,o.collectionId)?.name}))}
function moneyStats(v,s,month){
 const tx=objects(v,s,'money','transaction'),monthly=tx.filter(x=>str(x.data?.date).startsWith(month)),sum=(list,dir)=>list.filter(x=>x.data.direction===dir).reduce((a,x)=>a+(cents(x.data.amount)||0),0)/100;
 const accounts=objects(v,s,'money','account').map(o=>{const related=tx.filter(x=>x.data.account===o.id&&(!o.data.opening_date||x.data.date>=o.data.opening_date));return {id:o.id,name:o.data.name,balance:finite(o.data.opening)?((cents(o.data.opening)||0)+Math.round((sum(related,'income')-sum(related,'expense'))*100))/100:null,flow:sum(related,'income')-sum(related,'expense')}});
 const budgets=objects(v,s,'money','budget').filter(x=>str(x.data.month).startsWith(month)).map(o=>({id:o.id,name:o.data.name,limit:o.data.limit,spent:sum(monthly.filter(x=>x.data.category===o.data.name),'expense')}));
 return {income:sum(monthly,'income'),expense:sum(monthly,'expense'),accounts,budgets}
}
function measurements(v,s,id){return objects(v,s,'body','measurement').filter(o=>o.data.metric===id).sort((a,b)=>a.data.date.localeCompare(b.data.date)).map(o=>({id:o.id,date:o.data.date,value:o.data.value}))}
function practices(v,s,id){return objects(v,s,'skill','practice').filter(o=>o.data.skill===id).sort((a,b)=>a.data.date.localeCompare(b.data.date))}
root.XuchengV31Core=Object.freeze({builtin,template,normalize,upsertAsset,integrityAudit,validateManifest,install,setModule,modules,moduleBy,enabled,objects,schema,validateData,objectName,children,removeObject,linkEvidence,unlinkEvidence,evidence,history,assetSummary,assetTrend,calendar,typedEvents,reminders,search,moneyStats,measurements,practices,day,parseDay,shift,monthStart,monthShift,wkStart,cents});
})(typeof window !== 'undefined' ? window : globalThis);
