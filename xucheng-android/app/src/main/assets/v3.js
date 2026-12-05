(function () {
  'use strict';
  const Core = window.XuchengV3Core;
  const $ = selector => document.querySelector(selector);
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const spaceId = () => activeSpaceId || 'personal';
  const items = () => window.currentItems ? window.currentItems() : (vault.items || []).filter(x => (x.spaceId || 'personal') === spaceId());
  const projects = () => (vault.projects || []).filter(x => (x.spaceId || 'personal') === spaceId() && !x.archivedAt);
  const documents = () => (vault.documents || []).filter(x => (x.spaceId || 'personal') === spaceId() && !x.deletedAt);

  const oldBlankVault = window.blankVault;
  window.blankVault = function () { return Core.normalizeVault(oldBlankVault()); };
  const oldMigrateVault = window.migrateVault;
  window.migrateVault = function (data) { return Core.normalizeVault(oldMigrateVault(data)); };
  if (vault) vault = Core.normalizeVault(vault);

  window.moduleView = function (key) {
    if (key === 'legacy') return window.legacyView();
    const definition = domains[key];
    if (!definition) return '<section class="panel empty-state"><h3>未找到该领域</h3></section>';
    const records = items().filter(item => Core.belongsToDomain(item, key)).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const insight = window.XuchengV31?.domainPanel(key) || window.domainWorkspace(key, records);
    const related = projects().filter(p => (p.domainIds || []).includes(key));
    const relatedHtml = related.length ? '<section class="x3-section"><div class="x3-section-head"><div><h2>关联项目</h2><p>同一项目可同时服务多个生活领域</p></div></div><div class="x3-project-list">' + related.map(p =>
      '<button class="x3-project-row" data-x2-action="project-open" data-id="' + esc(p.id) + '"><span><b>' + esc(p.name) + '</b><small>' + esc(p.goal || p.description || '尚未填写目标') + '</small></span><i>›</i></button>'
    ).join('') + '</div></section>' : '';
    return '<div class="x3-domain-head"><div><p class="eyebrow">PERSONAL DOMAIN / ' + esc(definition.name.toUpperCase()) + '</p><h1>' + esc(definition.icon) + ' ' + esc(definition.name) + '</h1><p>' + esc(definition.desc) + '</p></div><button class="primary" data-action="quick" data-domain="' + esc(key) + '">＋ 记录</button></div>' +
      '<div class="x3-domain-meta"><span>' + records.length + ' 条相关记录</span><span>跨领域关联 · 统一检索</span></div>' + (key==='money'||key==='homeflow'?'<div class="x3-shortcuts"><button class="secondary" data-view="assets">资产与负债 ›</button><button class="secondary" data-view="calendar">生活日历 ›</button></div>':'') + insight + relatedHtml +
      '<div class="x3-section"><div class="x3-section-head"><div><h2>最近记录</h2><p>一条记录可以同时出现在多个领域，不重复保存</p></div><button class="text-link" data-view="records">全部记录 →</button></div>' +
      (records.length ? '<div class="data-list">' + records.slice(0, 30).map(window.itemRow).join('') + '</div>' :
        '<div class="panel empty-state"><div class="empty-symbol">' + esc(definition.icon) + '</div><h3>还没有' + esc(definition.cn) + '记录</h3><p>' + esc(window.domainPrompt(key)) + '</p><button class="primary" data-action="quick" data-domain="' + esc(key) + '">开始记录</button></div>') + '</div>';
  };

  window.homeView = function () {
    const list=items(),ps=projects(),docs=documents(),day=window.XuchengV31Core?.day(new Date())||new Date().toLocaleDateString('sv-SE');
    const pending=list.filter(x=>x.triageStatus==='pending');
    const tasks=list.filter(x=>['task','reminder'].includes(x.type)&&!x.done).sort((a,b)=>String(a.dueAt||'9999').localeCompare(String(b.dueAt||'9999')));
    const focus=tasks.filter(x=>!x.dueAt||String(x.dueAt).slice(0,10)<=day),future=tasks.filter(x=>x.dueAt&&String(x.dueAt).slice(0,10)>day);
    const active=ps.filter(p=>p.status!=='completed'&&p.status!=='paused');
    const date=new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'});
    const labels={body:'健康',money:'财务',legacy:'交接',homeflow:'家庭',skill:'技能',mind:'知识',relation:'关系'};
    const metric=(n,label,view)=>'<button data-view="'+view+'"><b>'+n+'</b><small>'+label+'</small></button>';
    const heading=(name,view)=>'<div class="x312-section-head"><h2>'+name+'</h2><button class="text-link" data-view="'+view+'">全部 ›</button></div>';
    const taskRows=focus.slice(0,4).map(x=>'<div class="x312-task"><button class="x312-check" data-action="toggle" data-id="'+esc(x.id)+'" aria-label="办理任务">○</button><button class="x312-row-main" data-x2-action="record-open" data-id="'+esc(x.id)+'"><b>'+esc(window.itemLabel(x))+'</b><small>'+esc(labels[x.domain]||'生活')+' · '+esc(x.dueAt?String(x.dueAt).slice(0,10)<day?'已逾期 '+String(x.dueAt).slice(0,10):'今日到期':'未设期限')+'</small></button></div>').join('');
    const projectRows=active.slice(0,3).map(p=>{const t=list.filter(x=>x.projectId===p.id&&['task','reminder'].includes(x.type));return '<button class="x312-row-main x312-project" data-x2-action="project-open" data-id="'+esc(p.id)+'"><b>'+esc(p.name)+'</b><small>'+t.filter(x=>!x.done).length+' 项待办'+(p.goal?' · '+esc(p.goal):'')+'</small><span aria-hidden="true">›</span></button>'}).join('');
    const domainsHtml=Object.keys(domains).filter(k=>window.XuchengV31?.enabled(k)!==false).map(k=>'<button data-view="'+k+'"><span>'+esc(domains[k].icon)+'</span><b>'+labels[k]+'</b></button>').join('');
    const recent=list.slice().sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))).slice(0,4);
    return '<div class="x312-home"><header class="x312-home-title"><div><small>'+esc(date)+'</small><h1>今日</h1></div><button class="secondary" data-view="calendar">日历 ›</button></header>'+
      '<div class="x312-metrics">'+metric(pending.length,'待整理','inbox')+metric(tasks.length,'待办','inbox')+metric(active.length,'项目','projects')+metric(docs.length,'文件','documents')+'</div>'+
      '<section class="x312-surface">'+heading('今日关注','inbox')+(taskRows||'<p class="x312-empty">今天没有必须处理的待办。</p>')+(future.length?'<button class="x312-future" data-view="calendar">另有 '+future.length+' 项未来安排 ›</button>':'')+'</section>'+
      '<section class="x312-surface">'+heading('正在推进','projects')+(projectRows||'<button class="x312-future" data-view="projects">管理你的项目 ›</button>')+'</section>'+
      '<section class="x312-surface"><div class="x312-section-head"><h2>生活领域</h2><button class="text-link" data-view="modules">管理 ›</button></div><div class="x312-domain-grid">'+domainsHtml+'</div></section>'+
      '<div class="x312-tools"><button data-view="assets">资产</button><button data-view="records">记录</button><button data-view="passwords">密码</button><button data-view="analytics">统计</button><button data-view="settings">设置</button></div>'+
      '<section class="x312-surface">'+heading('最近记录','records')+(recent.map(x=>'<button class="x312-row-main x312-recent" data-x2-action="record-open" data-id="'+esc(x.id)+'"><b>'+esc(window.itemLabel(x))+'</b><small>'+esc(x.date||'')+' · '+esc(labels[x.domain]||'生活')+'</small></button>').join('')||'<p class="x312-empty">点击底部记录，开始随手记。</p>')+'</section></div>';
  };

  window.inboxView = function () {
    const list = items();
    const pending = list.filter(x => x.triageStatus === 'pending').sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const tasks = list.filter(x => (x.type === 'task' || x.type === 'reminder') && !x.done).sort((a, b) => String(a.dueAt || a.date || '9999').localeCompare(String(b.dueAt || b.date || '9999')));
    const pendingHtml = pending.map(x =>
      '<article class="x3-triage-card"><div class="x3-triage-copy"><b>' + esc(window.itemLabel(x)) + '</b><small>' + esc(x.date || '') + ' · ' + esc(Core.itemDomains(x).map(k => domains[k] ? domains[k].name : k).join('、')) + '</small><p>' + esc(x.triageReason || '分类信息不足') + '</p></div><div class="x3-triage-actions"><button class="secondary" data-x3-action="triage-edit" data-id="' + esc(x.id) + '">检查</button><button class="secondary" data-x3-action="triage-confirm" data-id="' + esc(x.id) + '">确认归档</button><button class="primary" data-x3-action="triage-task" data-id="' + esc(x.id) + '">转为待办</button></div></article>'
    ).join('');
    return '<div class="view-header"><div><p class="eyebrow">INBOX & ACTIONS</p><h1>收件箱</h1><p>先把信息放进来，再决定归属和下一步。不会强迫你在记录时完成整理。</p></div><button class="primary" data-action="quick">＋ 快速记录</button></div>' +
      '<section class="x3-section"><div class="x3-section-head"><div><h2>待整理</h2><p>未明确分类或需要你确认的记录</p></div><span class="pill">' + pending.length + ' 条</span></div>' +
      (pendingHtml || '<div class="panel x3-empty">没有待整理记录。新记录会先按本地规则归类，低置信内容会留在这里等待确认。</div>') + '</section>' +
      '<section class="x3-section"><div class="x3-section-head"><div><h2>待办与提醒</h2><p>只显示当前空间尚未完成的事项</p></div><span class="pill">' + tasks.length + ' 项</span></div>' +
      (tasks.length ? '<div class="data-list">' + tasks.slice(0, 50).map(window.itemRow).join('') + '</div>' : '<div class="panel x3-empty">没有未完成的待办事项。</div>') + '</section>';
  };

  function clearSensitiveUi() {
    ['x2PasswordUnlock', 'x2PasswordEdit'].forEach(id => { const dialog = $('#' + id); if (dialog && dialog.open) dialog.close(); });
    ['x2Master', 'x2Confirm', 'x2Secret'].forEach(id => { const field = $('#' + id); if (field) field.value = ''; });
    const fields = document.querySelectorAll('#x2PasswordEdit input, #x2PasswordEdit textarea');
    fields.forEach(field => { if (field.type !== 'checkbox' && field.type !== 'hidden') field.value = ''; });
    const toggle = $('#x2ShowSecret'); if (toggle) toggle.checked = false;
    const secret = $('#x2Secret'); if (secret) secret.type = 'password';
  }
  window.XuchengClearSensitiveUi = clearSensitiveUi;
  const oldLock = window.lock;
  window.lock = function () { clearSensitiveUi(); oldLock(); };
  document.addEventListener('visibilitychange', function () { if (document.hidden) clearSensitiveUi(); });
  window.addEventListener('pagehide', clearSensitiveUi);

  function openX2Action(action, id) {
    const trigger = document.createElement('button');
    trigger.type = 'button'; trigger.hidden = true;
    trigger.setAttribute('data-x2-action', action); trigger.setAttribute('data-id', id);
    document.body.appendChild(trigger); trigger.click(); trigger.remove();
  }
  document.addEventListener('click', async function (event) {
    const action = event.target.closest('[data-x3-action]');
    if (!action) return;
    const id = action.dataset.id, item = (vault.items || []).find(x => x.id === id);
    if (!item) return;
    event.preventDefault(); event.stopImmediatePropagation();
    if (action.dataset.x3Action === 'triage-edit') { openX2Action('record-edit', id); return; }
    if (action.dataset.x3Action === 'triage-confirm') {
      item.triageStatus = 'filed'; item.triageReason = ''; item.triageUpdatedAt = new Date().toISOString();
    } else if (action.dataset.x3Action === 'triage-task') {
      item.type = 'task'; item.done = false; item.triageStatus = 'filed'; item.triageReason = '';
      item.triageUpdatedAt = new Date().toISOString(); item.priority = item.priority || 'normal';
    }
    await window.persist(); window.render();
    window.toast(action.dataset.x3Action === 'triage-task' ? '已转为待办' : '已归档');
  }, true);

  const searchDialog = document.createElement('dialog');
  searchDialog.id = 'x3SearchDialog'; searchDialog.className = 'x3-search-dialog';
  searchDialog.innerHTML = '<div class="x3-search-head"><div><p class="eyebrow">SEARCH YOUR LIFE</p><h2>全局搜索</h2></div><button type="button" class="icon-btn" id="x3SearchClose" aria-label="关闭">×</button></div><input id="x3SearchInput" type="search" autocomplete="off" placeholder="搜索记录、项目、文件或交接资料"><p class="x3-search-hint">不会搜索密码保险库中的秘密内容。</p><div id="x3SearchResults" class="x3-search-results"><div class="x3-empty">输入关键词，跨领域查找你的资料。</div></div>';
  document.body.appendChild(searchDialog);
  function renderSearch(query) {
    const target = $('#x3SearchResults'); if (!target) return;
    if (!query.trim()) { target.innerHTML = '<div class="x3-empty">输入关键词，跨领域查找你的资料。</div>'; return; }
    const results = [...Core.search(vault, query, spaceId()),...(window.XuchengV31?.search(query)||[])].slice(0,60);
    target.innerHTML = results.length ? results.map(x =>
      '<button class="x3-search-result" data-v3-kind="' + esc(x.kind) + '" data-id="' + esc(x.id) + '"><span class="x3-search-kind">' +
      esc(({ record: '记录', project: '项目', document: '文件', legacy: '交接', asset: '资产', object:'专业对象' })[x.kind]) + '</span><span class="x3-search-copy"><b>' +
      esc(x.title) + '</b><small>' + esc(x.subtitle) + '</small></span><i>›</i></button>'
    ).join('') : '<div class="x3-empty">没有找到匹配内容。</div>';
  }
  function showSearch() {
    if (!vault) return;
    if (!searchDialog.open) searchDialog.showModal();
    $('#x3SearchInput').value = ''; renderSearch('');
    setTimeout(() => $('#x3SearchInput').focus(), 40);
  }
  if ($('#globalSearchBtn')) $('#globalSearchBtn').addEventListener('click', showSearch);
  $('#x3SearchClose').addEventListener('click', () => searchDialog.close());
  $('#x3SearchInput').addEventListener('input', event => renderSearch(event.target.value));
  searchDialog.addEventListener('click', event => {
    if (event.target === searchDialog) { searchDialog.close(); return; }
    const result = event.target.closest('[data-v3-kind]');
    if (!result) return;
    const kind = result.dataset.v3Kind, id = result.dataset.id;
    searchDialog.close();
    if(kind==='object'){window.XuchengV31?.openObject(id);return;}
    const views = { record: 'records', project: 'projects', document: 'documents', legacy: 'legacy', asset: 'assets' };
    window.setView(views[kind]);
    const actions = { record: 'record-open', project: 'project-open', document: 'doc-open', legacy: 'legacy-open' };
    if (kind === 'asset') { setTimeout(() => openAssetDialog(id), 0); return; }
    setTimeout(() => openX2Action(actions[kind], id), 0);
  });
  window.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); showSearch(); }
  });
  if ($('#dockDomains')) $('#dockDomains').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
  window.XuchengHandleBack=function(){const dialogs=document.querySelectorAll('dialog[open]');const d=dialogs[dialogs.length-1];if(d){if(d.querySelector('button[type="submit"]:disabled'))return true;d.close();window.AndroidBridge?.stopVoiceInput?.();return true;}if($('#sidebar')?.classList.contains('open')){$('#sidebar').classList.remove('open');return true;}if(vault&&currentView!=='home'){window.setView('home');return true;}return false;};

  // 3.0 Calendar and lightweight personal/family asset register.
  let calendarCursor = new Date(); calendarCursor.setDate(1);
  let calendarSelected;
  const money = n => new Intl.NumberFormat('zh-CN',{style:'currency',currency:'CNY',maximumFractionDigits:2}).format(Number(n)||0);
  const dateKey = (y,m,d) => String(y).padStart(4,'0')+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0');
  const localToday = () => { const d=new Date(); return dateKey(d.getFullYear(),d.getMonth()+1,d.getDate()); };
  calendarSelected = localToday();
  function calendarMonthEvents(y,m){ return Core.calendarEvents(vault,spaceId(),y,m); }
  window.calendarView = function(){
    const y=calendarCursor.getFullYear(),m=calendarCursor.getMonth()+1;
    const first=new Date(y,m-1,1),offset=(first.getDay()+6)%7,days=new Date(y,m,0).getDate();
    const events=calendarMonthEvents(y,m),byDate={};events.forEach(e=>(byDate[e.date]||(byDate[e.date]=[])).push(e));
    const cells=[];for(let i=0;i<offset;i++)cells.push('<div class="x3-cal-cell is-blank"></div>');
    for(let d=1;d<=days;d++){const key=dateKey(y,m,d),list=byDate[key]||[];cells.push('<button class="x3-cal-cell '+(key===calendarSelected?'is-selected ':'')+(key===localToday()?'is-today':'')+'" data-cal-day="'+key+'"><span class="x3-cal-day">'+d+'</span><span class="x3-cal-dots">'+list.slice(0,3).map(e=>'<i class="kind-'+esc(e.kind)+'"></i>').join('')+'</span>'+(list.length?'<small>'+list.length+' 项</small>':'')+'</button>');}
    const selected=(byDate[calendarSelected]||[]).map(e=>'<button class="x3-cal-event" data-cal-kind="'+esc(e.kind)+'" data-id="'+esc(e.id)+'"><span class="x3-cal-event-dot kind-'+esc(e.kind)+'"></span><span class="x3-cal-event-copy"><b>'+esc(e.title)+'</b><small>'+esc(({record:'任务 / 日程',legacy:'人生交接',asset:'资产复核'}[e.kind]||'事项'))+'</small></span><i>›</i></button>').join('');
    return '<div class="view-header"><div><p class="eyebrow">PERSONAL CALENDAR</p><h1>生活日历</h1><p>把任务、事件、交接日期和资产复核放在同一条时间线上。</p></div><button class="primary" data-cal-add>＋ 添加事项</button></div><section class="panel x3-calendar-panel"><div class="x3-cal-toolbar"><button class="secondary" data-cal-nav="-1" aria-label="上个月">‹</button><h2>'+y+'年 '+m+'月</h2><button class="secondary" data-cal-nav="1" aria-label="下个月">›</button><button class="text-link" data-cal-today>今天</button></div><div class="x3-cal-weekdays">'+['一','二','三','四','五','六','日'].map(x=>'<span>'+x+'</span>').join('')+'</div><div class="x3-cal-grid">'+cells.join('')+'</div><div class="x3-cal-legend"><span><i class="kind-record"></i>日程/待办</span><span><i class="kind-legacy"></i>交接日期</span><span><i class="kind-asset"></i>资产复核</span></div></section><section class="x3-section"><div class="x3-section-head"><div><h2>'+esc(calendarSelected)+'</h2><p>选中日期的安排</p></div><span class="pill">'+(byDate[calendarSelected]||[]).length+' 项</span></div>'+(selected||'<div class="panel x3-empty">这一天没有安排。可以安心留白。</div>')+'</section>';
  };
  let assetSaveTail=Promise.resolve();
function saveAssetQueue(state,item,id,scopeId){
 const job=assetSaveTail.catch(()=>{}).then(async()=>{
  if(vault!==state)throw Error('保险库已切换，请重新打开资产表单');
  const previous=Array.isArray(state.assets)?state.assets.slice():[];
  const candidate={...item,id:id||item.id,spaceId:id?(previous.find(x=>x.id===id)?.spaceId||scopeId):scopeId};
  window.XuchengV31Core.upsertAsset(state,candidate,id||null,scopeId);
  try{await window.persist();const expected=previous.length+(id?0:1);if(state.assets.length!==expected)throw Error('资产数量校验失败，已回滚本次修改');if(id&&!state.assets.some(x=>x.id===id))throw Error('资产更新后未找到原记录');if(!id&&!state.assets.some(x=>x.id===candidate.id))throw Error('新资产保存后未找到记录');return true}
  catch(err){state.assets=previous;throw err}
 });
 assetSaveTail=job;return job;
}
function removeAssetQueue(state,id,scopeId){
 const job=assetSaveTail.catch(()=>{}).then(async()=>{
  if(vault!==state)throw Error('保险库已切换，请重新打开资产清单');
  const previous=Array.isArray(state.assets)?state.assets.slice():[],matches=previous.filter(x=>x.id===id);
  if(matches.length!==1)throw Error(matches.length?'资产标识重复，已阻止删除':'资产不存在或已移除');
  const old=matches[0];if(scopeId&&(old.spaceId||'personal')!==scopeId)throw Error('资产所属空间已变化，请刷新后重试');
  window.XuchengV31Core.upsertAsset(state,{...old,deletedAt:new Date().toISOString(),updatedAt:new Date().toISOString()},id,scopeId);
  try{await window.persist();if(state.assets.length!==previous.length||!state.assets.find(x=>x.id===id)?.deletedAt)throw Error('资产移除完整性校验失败');return true}
  catch(err){state.assets=previous;throw err}
 });
 assetSaveTail=job;return job;
}
  function activeAssets(){const selected=window.XuchengV31?.assetScope?.()||spaceId();return (vault.assets||[]).filter(x=>(x.spaceId||'personal')===selected&&!x.deletedAt);}
  function openAssetDialog(id){
    let d=document.getElementById('x3AssetDialog');
    if(!d){d=document.createElement('dialog');d.id='x3AssetDialog';d.className='modal x3-asset-dialog';d.innerHTML='<form id="x3AssetForm"><div class="modal-head"><div><p class="eyebrow">PERSONAL & FAMILY ASSETS</p><h2 id="x3AssetTitle">新增资产</h2></div><button type="button" class="icon-btn" data-x3-close>×</button></div><input id="x3AssetId" type="hidden"><div class="form-grid"><label>类别<select id="x3AssetKind"><option value="asset">资产</option><option value="liability">负债</option></select></label><label>归属<select id="x3AssetOwnerType"><option value="personal">个人</option><option value="family">家庭</option><option value="member">家庭成员</option></select></label></div><label>名称<input id="x3AssetName" maxlength="100" required placeholder="例如：自住房、银行存款、汽车贷款"></label><div class="form-grid"><label>资产分类<select id="x3AssetCategory"><option value="cash">现金与存款</option><option value="investment">投资理财</option><option value="property">房产</option><option value="vehicle">车辆</option><option value="business">经营性资产</option><option value="insurance">保险现金价值</option><option value="loan">借出款项</option><option value="debt">贷款与债务</option><option value="other">其他</option></select></label><label>持有人 / 责任人<input id="x3AssetOwner" maxlength="60" placeholder="可选"></label></div><div class="form-grid"><label>当前估值（人民币）<input id="x3AssetValue" type="number" min="0" max="1000000000000" step="0.01" placeholder="未估值可留空"></label><label>估值日期<input id="x3AssetDate" type="date"></label></div><div class="form-grid"><label>机构 / 存放位置<input id="x3AssetInstitution" maxlength="100" placeholder="银行、房产地址或平台"></label><label>下次复核日期<input id="x3AssetReview" type="date"></label></div><label>说明<textarea id="x3AssetNotes" rows="3" maxlength="1200" placeholder="权属、用途、限制、相关凭证位置"></textarea></label><div id="x3AssetHistory"></div><p class="tiny muted">仅记录资产线索与估值，不连接银行账户，不代表实时市值或法律权属证明。</p><div class="modal-actions"><button type="button" class="secondary" data-x3-close>取消</button><button type="submit" class="primary">保存</button></div></form>';document.body.appendChild(d);}
    const x=activeAssets().find(a=>a.id===id);
    $('#x3AssetTitle').textContent=x?'编辑资产':'新增资产';$('#x3AssetId').value=x?.id||'';$('#x3AssetKind').value=x?.kind||'asset';$('#x3AssetOwnerType').value=x?.ownerType||'personal';$('#x3AssetName').value=x?.name||'';$('#x3AssetCategory').value=x?.category||'other';$('#x3AssetOwner').value=x?.ownerName||'';$('#x3AssetValue').value=x?.currentValue??'';$('#x3AssetDate').value=x?.valuationDate||localToday();$('#x3AssetInstitution').value=x?.institution||'';$('#x3AssetReview').value=x?.nextReviewDate||'';$('#x3AssetNotes').value=x?.notes||'';
    $('#x3AssetHistory').innerHTML=x?'<details><summary>估值历史 · '+(x.valuationHistory||[]).length+' 条</summary>'+ (x.valuationHistory||[]).slice().reverse().map(h=>'<p class="tiny">'+esc(h.date)+' · '+(h.value==null?'未估值':money(h.value))+'</p>').join('')+'</details><button type="button" class="text-link" data-asset-delete="'+esc(x.id)+'">移除资产</button>':'';
    window.XuchengV31?.augmentAssetDialog(d,x);
    if(!d.open)d.showModal();
  }
  window.XuchengOpenAssetDialog=openAssetDialog;
  window.assetsView=function(){
    const list=activeAssets(),assets=list.filter(x=>x.kind!=='liability'),debts=list.filter(x=>x.kind==='liability');
    const total=a=>a.reduce((s,x)=>s+(x.currentValue==null?0:Math.round(Number(x.currentValue)*100)),0)/100,a=total(assets),l=total(debts),unknown=list.filter(x=>x.currentValue==null).length;
    const rows=list.slice().sort((x,y)=>String(x.name).localeCompare(String(y.name))).map(x=>'<article class="x3-asset-row"><div class="x3-asset-symbol">'+(x.kind==='liability'?'−':'＋')+'</div><div class="x3-asset-copy"><b>'+esc(x.name)+'</b><small>'+esc(({personal:'个人',family:'家庭',member:x.ownerName||'家庭成员'}[x.ownerType]||'个人'))+' · '+esc(({cash:'现金与存款',investment:'投资理财',property:'房产',vehicle:'车辆',business:'经营性资产',insurance:'保险现金价值',loan:'借出款项',debt:'贷款与债务',other:'其他'})[x.category]||'其他')+(x.institution?' · '+esc(x.institution):'')+'</small><small>'+esc(x.valuationDate||'估值日期未记录')+(x.nextReviewDate?' · 下次复核 '+esc(x.nextReviewDate):'')+'</small></div><div class="x3-asset-value">'+(x.currentValue==null?'未估值':money(x.currentValue))+'</div><button class="secondary" data-asset-edit="'+esc(x.id)+'" aria-label="编辑资产">编辑</button></article>').join('');
    return '<div class="view-header"><div><p class="eyebrow">PERSONAL & FAMILY BALANCE SHEET</p><h1>个人与家庭资产</h1><p>轻量盘点资产、负债、权属和重要复核日期，不需要逐笔维护复杂账本。</p></div><button class="primary" data-asset-add>＋ 新增资产</button></div><div class="x3-asset-summary"><div><small>资产估值</small><b>'+money(a)+'</b></div><div><small>负债余额</small><b>'+money(l)+'</b></div><div><small>净资产估算</small><b>'+money(a-l)+'</b></div></div><div class="x3-asset-toolbar"><span class="pill">'+assets.length+' 项资产</span><span class="pill">'+debts.length+' 项负债</span><button class="secondary" data-asset-add>＋ 添加</button></div><section class="panel x3-asset-list">'+(rows||'<div class="x3-empty">还没有资产资料。先记录最重要的账户、房产、车辆或负债即可。</div>')+'</section><p class="tiny muted">估值由你手动确认；净资产仅合计已估值项目，不包含未登记资产、税费或潜在处置成本。'+(unknown?' 另有 '+unknown+' 项尚未估值。':'')+'</p>';
  };
  document.addEventListener('click',async function(e){
    const close=e.target.closest('[data-x3-close]');if(close){const d=close.closest('dialog');if(d?.open)d.close();e.preventDefault();return;}
    const cal=e.target.closest('[data-cal-day]');if(cal){calendarSelected=cal.dataset.calDay;window.render();return;}
    const nav=e.target.closest('[data-cal-nav]');if(nav){calendarCursor.setMonth(calendarCursor.getMonth()+Number(nav.dataset.calNav));calendarSelected=dateKey(calendarCursor.getFullYear(),calendarCursor.getMonth()+1,1);window.render();return;}
    if(e.target.closest('[data-cal-today]')){calendarCursor=new Date();calendarCursor.setDate(1);calendarSelected=localToday();window.render();return;}
    if(e.target.closest('[data-cal-add]')){window.openQuick('general','event');$('#quickDate').value=calendarSelected;captureManualFields.add('quickDate');captureManualType=true;return;}
    const assetAdd=e.target.closest('[data-asset-add]');if(assetAdd){openAssetDialog();return;}
    const assetEdit=e.target.closest('[data-asset-edit]');if(assetEdit){openAssetDialog(assetEdit.dataset.assetEdit);return;}
    const assetDelete=e.target.closest('[data-asset-delete]');if(assetDelete){const item=activeAssets().find(x=>x.id===assetDelete.dataset.assetDelete);if(item&&confirm('将“'+item.name+'”从资产清单中移除？历史估值不会用于资产统计。')){const state=vault,scope=window.XuchengV31?.assetScope?.()||spaceId();try{await removeAssetQueue(state,item.id,scope);if(vault===state){$('#x3AssetDialog')?.close();window.render();window.toast('已移除资产记录');}}catch(err){window.toast(err.message||'保存失败，资产未移除');}}return;}
    const ev=e.target.closest('[data-cal-kind]');if(ev){const kind=ev.dataset.calKind,id=ev.dataset.id;if(kind==='record'){window.setView('records');setTimeout(()=>openX2Action('record-open',id),0);}else if(kind==='legacy'){window.setView('legacy');setTimeout(()=>openX2Action('legacy-open',id),0);}else if(kind==='asset'){window.setView('assets');setTimeout(()=>openAssetDialog(id),0);}return;}
  },true);
  document.addEventListener('submit',async function(e){
    if(e.target.id!=='x3AssetForm')return;e.preventDefault();e.stopImmediatePropagation();
    const form=e.target,submit=form.querySelector('button[type="submit"]');if(submit.disabled||!vault)return;const id=$('#x3AssetId').value,old=activeAssets().find(x=>x.id===id),raw=$('#x3AssetValue').value,value=raw===''?null:Number(raw);
    if(!$('#x3AssetName').value.trim()||($('#x3AssetDate').value&&$('#x3AssetDate').value>localToday())||(value!==null&&(!Number.isFinite(value)||value<0||value>1e12))){window.toast('请填写名称、有效估值，估值日期不得晚于今天');return;}
    const item={id:id||('asset-'+(crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join(''))),spaceId:window.XuchengV31?.assetScope?.()||spaceId(),kind:$('#x3AssetKind').value,ownerType:$('#x3AssetOwnerType').value,ownerName:$('#x3AssetOwner').value.trim(),name:$('#x3AssetName').value.trim(),category:$('#x3AssetCategory').value,currentValue:value,currency:'CNY',valuationDate:$('#x3AssetDate').value,institution:$('#x3AssetInstitution').value.trim(),nextReviewDate:$('#x3AssetReview').value,notes:$('#x3AssetNotes').value.trim(),createdAt:old?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString(),valuationHistory:Array.isArray(old?.valuationHistory)?old.valuationHistory.slice():[]};
    const last=item.valuationHistory.at(-1);if(value!==null&&(!last||last.value!==value||last.date!==item.valuationDate||last.kind!==item.kind))item.valuationHistory.push({value,date:item.valuationDate||localToday(),kind:item.kind});
    const state=vault;submit.disabled=true;
    try{await saveAssetQueue(state,item,id,window.XuchengV31?.assetScope?.()||spaceId());if(vault===state){$('#x3AssetDialog').close();window.render();window.toast(old?'资产资料已更新':'资产资料已保存');}}
    catch(err){if(vault===state)window.toast(err.message||'保存失败，输入已保留，请重试');}
    finally{submit.disabled=false;}
  });
  document.addEventListener('cancel',function(e){if(e.target?.id==='legacyDialog'){window.__xuchengLegacyEditingId=null;}},true);
  document.addEventListener('click',function(e){
    const legacyClose=e.target.closest('[data-action="legacy-close"]');
    if(legacyClose){const d=document.getElementById('legacyDialog');if(d?.open)d.close();e.preventDefault();e.stopImmediatePropagation();}
    if(e.target instanceof HTMLDialogElement&&e.target.open){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();}
  },true);

})();