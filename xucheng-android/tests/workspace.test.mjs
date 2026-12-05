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

const overview = XuchengWorkspace.dayOverview([
  { id: 'hidden', date: '2026-12-06', type: 'task' },
  { id: 'pinned', type: 'task', metadata: { todayPinned: true } },
  { id: 'awaiting', date, type: 'task', metadata: { todayWaiting: true } },
  { id: 'regular', date, type: 'task', time: '10:30' },
  { id: 'done-old', date: '2026-12-01', type: 'task', done: true, doneAt: '2026-12-05T05:30:00Z' },
  { id: 'energy', date, type: 'note', metadata: { energy: 0 } },
  { id: 'broken-metric', date, type: 'note', metadata: { sleepHours: 99 } }
], date, item => item.doneAt?.slice(0, 10));
assert.deepEqual(overview.focus.map(item => item.id), ['pinned', 'regular']);
assert.deepEqual(overview.waiting.map(item => item.id), ['awaiting']);
assert.equal(overview.energy.metadata.energy, 0);
assert.equal(overview.sleep, undefined);
assert.equal(overview.summary.filter(row => row.item.id === 'done-old' && row.completed).length, 1);
assert.ok(!overview.summary.some(row => row.item.id === 'hidden'));
assert.equal(overview.summary.find(row => row.item.id === 'regular').time, '10:30');
console.log('6.0.1 focus, waiting, valid metrics and completion-day projection: PASS');
