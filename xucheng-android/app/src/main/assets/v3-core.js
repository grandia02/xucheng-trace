(function (root) {
  'use strict';
  const DOMAIN_NAMES = { body: '身体', money: '财务', legacy: '人生交接', homeflow: '家庭', skill: '技能', mind: '认知', relation: '关系', general: '生活' };
  const array = value => Array.isArray(value) ? value : [];
  const text = value => String(value == null ? '' : value);
  const inSpace = (item, spaceId) => (item.spaceId || 'personal') === (spaceId || 'personal');
  function normalizeVault(input) {
    if (!input || typeof input !== 'object') throw new Error('Vault must be an object');
    const v = Object.assign({}, input);
    v.version = 7;
    v.legacyRecords = array(v.legacyRecords).map(x => Object.assign({ spaceId: 'personal' }, x));
    v.assets = array(v.assets).map(x => Object.assign({ spaceId: 'personal', ownerType: 'personal', ownerName: '', kind: 'asset', category: 'other', currency: 'CNY', valuationHistory: [] }, x));
    v.spaces = array(v.spaces).length ? v.spaces : [
      { id: 'personal', name: '个人空间', kind: 'personal', role: 'owner' },
      { id: 'family', name: '家庭空间', kind: 'family', role: 'owner' }
    ];
    v.items = array(v.items).map(item => {
      const domains = [...new Set(array(item.domains).length ? item.domains : [item.domain || 'general'])];
      const uncertain = /低置信|待确认/.test(text(item.metadata && item.metadata.confidence));
      const pending = (domains.length === 1 && domains[0] === 'general') || uncertain;
      const triageStatus = item.triageStatus || (pending ? 'pending' : 'filed');
      return Object.assign({}, item, {
        spaceId: item.spaceId || 'personal', domain: item.domain || domains[0] || 'general',
        domains, tags: array(item.tags), triageStatus,
        triageReason: item.triageReason || (triageStatus === 'pending' ? '分类信息不足' : '')
      });
    });
    v.projectGroups = array(v.projectGroups);
    v.projects = array(v.projects).map(p => Object.assign({ spaceId: 'personal', status: 'active', archivedAt: null }, p));
    v.projectNodes = array(v.projectNodes).map(n => Object.assign({ spaceId: 'personal', parentId: null, nodeType: 'folder' }, n));
    v.documents = array(v.documents).map(d => Object.assign({ spaceId: 'personal', folderId: 'root', tags: [], domainIds: [], projectId: null }, d));
    v.deletedDocuments = array(v.deletedDocuments);
    v.documentFolders = array(v.documentFolders);
    if (!v.documentFolders.some(f => f.id === 'root')) v.documentFolders.unshift({ id: 'root', name: '全部文件', parentId: null, spaceId: 'personal' });
    v.documentFolders = v.documentFolders.map(f => Object.assign({ spaceId: 'personal', parentId: null }, f));
    v.relationships = array(v.relationships);
    v.customFields = array(v.customFields);
    v.customViews = array(v.customViews);
    v.preferences = Object.assign({}, v.preferences || {});
    v.preferences.ui = Object.assign({ density: 'comfortable', homeLayout: 'focus' }, v.preferences.ui || {});
    return v;
  }
  function itemDomains(item) {
    return [...new Set(array(item && item.domains).length ? item.domains : [item && item.domain || 'general'])];
  }
  function belongsToDomain(item, domainId) { return itemDomains(item).includes(domainId); }
  function safeHierarchy(nodes, projectId) {
    const list = array(nodes).filter(n => !n.deletedAt && (!projectId || n.projectId === projectId));
    const byId = new Map(list.map(n => [n.id, n]));
    return list.map(node => {
      let parentId = node.parentId || null, depth = 0, cycle = false;
      const seen = new Set([node.id]);
      while (parentId && byId.has(parentId)) {
        if (seen.has(parentId)) { cycle = true; break; }
        seen.add(parentId); depth += 1; parentId = byId.get(parentId).parentId || null;
      }
      return Object.assign({}, node, { depth: cycle ? 0 : Math.min(depth, 6), hierarchyCycle: cycle });
    }).sort((a, b) => a.depth - b.depth || Number(a.order || 0) - Number(b.order || 0));
  }
  function summarize(items, projects, documents) {
    const list = array(items);
    return {
      records: list.length,
      openTasks: list.filter(x => (x.type === 'task' || x.type === 'reminder') && !x.done).length,
      pending: list.filter(x => x.triageStatus === 'pending').length,
      activeProjects: array(projects).filter(x => !x.archivedAt && x.status !== 'completed').length,
      documents: array(documents).filter(x => !x.deletedAt).length
    };
  }
  function calendarEvents(vault, spaceId, year, month) {
    const prefix = String(year).padStart(4, '0') + '-' + String(month).padStart(2, '0');
    const out = [];
    array(vault && vault.items).filter(x => inSpace(x, spaceId)).forEach(x => {
      const date = text(x.dueAt || x.date || x.eventDate).slice(0, 10);
      if (date.startsWith(prefix) && (x.type === 'task' || x.type === 'reminder' || x.type === 'event')) out.push({ id: x.id, kind: 'record', date, title: text(x.text) || '未命名事项', status: x.done ? 'done' : 'open', type: x.type });
    });
    array(vault && vault.legacyRecords).filter(x => inSpace(x, spaceId)).forEach(x => {
      const date = text(x.dueDate).slice(0, 10);
      if (date.startsWith(prefix)) out.push({ id: x.id, kind: 'legacy', date, title: text(x.title) + ' · 交接日期', status: 'open', type: 'legacy' });
    });
    array(vault && vault.assets).filter(x => inSpace(x, spaceId) && !x.deletedAt).forEach(x => {
      const date = text(x.nextReviewDate).slice(0, 10);
      if (date.startsWith(prefix)) out.push({ id: x.id, kind: 'asset', date, title: text(x.name) + ' · 资产复核', status: 'open', type: 'asset-review' });
    });
    return out.sort((a,b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  }
  function search(vault, query, spaceId) {
    const q = text(query).trim().toLocaleLowerCase();
    if (!q) return [];
    const results = [];
    array(vault && vault.items).filter(x => inSpace(x, spaceId)).forEach(x => {
      const ds = itemDomains(x);
      if ([x.text, ...array(x.tags), ...ds.map(k => DOMAIN_NAMES[k] || k)].join(' ').toLocaleLowerCase().includes(q))
        results.push({ kind: 'record', id: x.id, title: text(x.text) || '未命名记录', subtitle: ds.map(k => DOMAIN_NAMES[k] || k).join(' · ') + ' · ' + text(x.date) });
    });
    array(vault && vault.projects).filter(x => inSpace(x, spaceId) && !x.archivedAt).forEach(x => {
      if ([x.name, x.goal, x.description].join(' ').toLocaleLowerCase().includes(q))
        results.push({ kind: 'project', id: x.id, title: text(x.name), subtitle: '项目 · ' + text(x.status) });
    });
    array(vault && vault.documents).filter(x => inSpace(x, spaceId) && !x.deletedAt).forEach(x => {
      if ([x.name, x.description, x.source, ...array(x.tags)].join(' ').toLocaleLowerCase().includes(q))
        results.push({ kind: 'document', id: x.id, title: text(x.name), subtitle: '文件 · ' + text(x.kind) });
    });
    array(vault && vault.legacyRecords).filter(x => inSpace(x, spaceId)).forEach(x => {
      if ([x.title, x.provider, x.identifier, x.notes, x.kind].join(' ').toLocaleLowerCase().includes(q))
        results.push({ kind: 'legacy', id: x.id, title: text(x.title), subtitle: '人生交接 · ' + text(x.provider) });
    });
    array(vault && vault.assets).filter(x => inSpace(x, spaceId) && !x.deletedAt).forEach(x => {
      if ([x.name, x.category, x.ownerName, x.institution, x.notes].join(' ').toLocaleLowerCase().includes(q)) results.push({ kind: 'asset', id: x.id, title: text(x.name), subtitle: (x.kind === 'liability' ? '负债' : '资产') + ' · ' + text(x.ownerName || '个人') });
    });
    return results.slice(0, 40);
  }
  root.XuchengV3Core = Object.freeze({ normalizeVault, itemDomains, belongsToDomain, safeHierarchy, summarize, calendarEvents, search });
})(typeof window !== 'undefined' ? window : globalThis);