import assert from 'node:assert/strict';import fs from 'node:fs';
const s=fs.readFileSync(new URL('../app/src/main/assets/app.js',import.meta.url),'utf8');
const x=s.slice(s.indexOf('function defaultPreferences(){'),s.indexOf('function b64('));
const migrate=new Function(x+';return migrateVault;')();
const old={schema:'xucheng-vault',version:3,items:[{id:'a',text:'旧记录',domain:'legacy',type:'note'}],legacyRecords:[{id:'b',title:'保险'}],preferences:{theme:'dark'}};
const v=migrate(old);assert.equal(v.version,4);assert.deepEqual(v.items[0].domains,['legacy']);assert.equal(v.items[0].spaceId,'personal');assert.equal(v.legacyRecords[0].title,'保险');assert.equal(v.preferences.theme,'dark');assert.throws(()=>migrate({schema:'bad',items:[]}));console.log('schema 3 -> 4 migration, records and legacy preservation: PASS');
