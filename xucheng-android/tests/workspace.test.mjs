import assert from 'node:assert/strict';
globalThis.window = globalThis;
globalThis.document = { addEventListener() {} };
await import('../app/src/main/assets/workspace.js');

const date = '2026-12-05';
const { attention, remaining, events } = XuchengWorkspace.agenda([
  { id: 'later', type: 'task', date: '2026-12-06' },
  { id: 'undated', type: 'task' },
  { id: 'done', type: 'task', date, done: true },
  { id: 'today', type: 'task', date },
  { id: 'urgent', type: 'task', date, priority: 'urgent' },
  { id: 'late', type: 'reminder', dueAt: '2026-12-04T10:00:00' },
  { id: 'meeting', type: 'event', date, time: '10:00' },
  { id: 'early', type: 'event', date, time: '08:00' },
  { id: 'note', type: 'note', date }
], date);
assert.deepEqual(attention.map(item => item.id), ['late', 'urgent', 'today']);
assert.equal(remaining, 2);
assert.deepEqual(events.map(item => item.id), ['early', 'meeting']);

globalThis.vault = { spaces: [{ id: 'family', name: '<img>' }] };
globalThis.activeSpaceId = 'family';
assert.match(XuchengWorkspace.spaceControl(), /&lt;img&gt;/);
assert.doesNotMatch(XuchengWorkspace.privateLibrary(), /<img>/);
console.log('6.0 agenda ordering, undated handling, schedule and workspace escaping: PASS');
