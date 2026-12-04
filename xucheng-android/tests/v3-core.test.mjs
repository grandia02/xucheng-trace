import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync(new URL('../app/src/main/assets/v3-core.js', import.meta.url), 'utf8');
const sandbox = {}; sandbox.window = sandbox; sandbox.globalThis = sandbox;
vm.runInNewContext(source, sandbox);
const core = sandbox.XuchengV3Core;
assert.ok(core, 'v3 core should expose its API');
const migrated = core.normalizeVault({
  schema: 'xucheng-vault', version: 5,
  items: [
    { id: 'a', text: '未分类记录', domain: 'general' },
    { id: 'b', text: '身体与练字', domain: 'body', domains: ['body', 'skill'] },
    { id: 'c', text: '低置信内容', domain: 'mind', metadata: { confidence: '分类待确认 · 低置信' } }
  ],
  projects: [{ id: 'p1', name: '学习计划' }],
  documents: [{ id: 'd1', name: '笔记.pdf' }],
  assets: [{ id: 'house', name: '家庭住房', kind: 'asset', ownerType: 'family', currentValue: 1200000, nextReviewDate: '2026-12-20' }],
  legacyRecords: [{ id: 'policy', title: '保险续保', dueDate: '2026-12-18' }]
});
assert.equal(migrated.version, 7);
assert.equal(migrated.items[0].triageStatus, 'pending');
assert.equal(migrated.items[1].triageStatus, 'filed');
assert.equal(migrated.items[2].triageStatus, 'pending');
assert.equal(core.belongsToDomain(migrated.items[1], 'skill'), true);
assert.equal(migrated.projects[0].status, 'active');
assert.equal(migrated.documents[0].folderId, 'root');
assert.equal(migrated.assets[0].ownerType, 'family');
assert.equal(migrated.assets[0].currency, 'CNY');
const calendar = core.calendarEvents(migrated, 'personal', 2026, 12);
assert.ok(calendar.some(x => x.kind === 'legacy' && x.date === '2026-12-18'));
assert.ok(calendar.some(x => x.kind === 'asset' && x.date === '2026-12-20'));
assert.equal(core.search(migrated, '住房', 'personal').some(x => x.kind === 'asset'), true);
assert.ok(migrated.documentFolders.some(x => x.id === 'root'));
const hierarchy = core.safeHierarchy([
  { id: 'root', projectId: 'p1', parentId: null, order: 1 },
  { id: 'child', projectId: 'p1', parentId: 'root', order: 2 },
  { id: 'cycle-a', projectId: 'p1', parentId: 'cycle-b', order: 3 },
  { id: 'cycle-b', projectId: 'p1', parentId: 'cycle-a', order: 4 }
], 'p1');
assert.equal(hierarchy.find(x => x.id === 'child').depth, 1);
assert.ok(hierarchy.some(x => x.hierarchyCycle), 'cycles must be detected rather than traversed forever');
const summary = core.summarize(migrated.items, migrated.projects, migrated.documents);
assert.equal(summary.records, 3);
assert.equal(summary.pending, 2);
assert.equal(summary.activeProjects, 1);
assert.equal(summary.documents, 1);
const results = core.search(migrated, '笔记', 'personal');
assert.equal(results.length, 1);
assert.equal(results[0].kind, 'document');
const privateResults = core.search({ items: [], projects: [], documents: [], legacyRecords: [], passwordVault: { entries: [{ title: '秘密密码', secret: 'private' }] } }, '秘密', 'personal');
assert.equal(privateResults.length, 0, 'global search must never index the password vault');
console.log('XUCHENG OS 3.0 core migration, triage, hierarchy, calendar, assets and privacy tests: PASS');