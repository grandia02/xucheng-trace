import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source=fs.readFileSync(new URL('../app/src/main/assets/v31-core.js',import.meta.url),'utf8');
vm.runInThisContext(source);
const C=globalThis.XuchengV31Core;
const v=C.normalize({items:[],assets:[
{id:'a',spaceId:'personal',kind:'asset',category:'cash',currentValue:200,valuationDate:'2026-12-01',createdAt:'2026-01-01',valuationHistory:[{date:'2026-01-01',value:100}]},
{id:'b',spaceId:'personal',kind:'liability',currentValue:50,valuationDate:'2026-12-01',createdAt:'2026-01-01'},
{id:'unknown',spaceId:'personal',kind:'asset',currentValue:null,createdAt:'2026-01-01'},
{id:'family',spaceId:'family',kind:'asset',currentValue:900,valuationDate:'2026-12-01'}],
documents:[{id:'d',spaceId:'personal',name:'凭证.pdf'},{id:'f',spaceId:'family'}],legacyRecords:[{id:'l',title:'保险',dueDate:'2026-12-04'}],projects:[{id:'p',name:'项目',endDate:'2026-12-05'}]});
assert.equal(v.version,8);
assert.equal(Object.keys(C.builtin).length,7);
assert.equal(Object.values(C.builtin).reduce((s,m)=>s+m.collections.length,0),23);
C.linkEvidence(v,'personal','asset','a','d');C.linkEvidence(v,'personal','asset','a','d');
assert.equal(C.evidence(v,'personal','asset','a').length,1);
assert.throws(()=>C.linkEvidence(v,'personal','asset','a','f'));
C.unlinkEvidence(v,'personal','asset','a','d');assert.equal(C.evidence(v,'personal','asset','a').length,0);
const trend=C.assetTrend(v,'personal','2026-12-04');
assert.equal(trend[0].net,100);assert.equal(trend.at(-1).net,150);assert.equal(trend.at(-1).unknown,1);
assert.equal(C.assetSummary(v,'family').net,900);
C.install(v,C.template);assert.ok(C.enabled(v,'ext.vehicle'));
const add=(m,c,id,data)=>{const x={id,spaceId:'personal',moduleId:m,collectionId:c,data:C.validateData(v,'personal',m,c,data)};v.typedObjects.push(x);return x};
const car=add('ext.vehicle','vehicle','car',{name:'汽车',due:'2026-12-04'});
add('ext.vehicle','service','svc',{vehicle:'car',date:'2026-12-04',content:'换机油',cost:120});
assert.throws(()=>C.removeObject(v,'personal',car,'2026-12-04'));
assert.equal(C.children(v,'personal',car)[0].rows.length,1);
C.setModule(v,'ext.vehicle','uninstall');assert.equal(C.enabled(v,'ext.vehicle'),false);assert.equal(v.typedObjects.length,2);
C.setModule(v,'ext.vehicle','reinstall');assert.ok(C.enabled(v,'ext.vehicle'));
const incompatible=JSON.parse(JSON.stringify(C.template));incompatible.version='2.0.0';incompatible.collections[0].fields.pop();assert.throws(()=>C.install(v,incompatible));
assert.throws(()=>C.validateManifest({...C.template,id:'__proto__'}));
assert.throws(()=>C.validateManifest({...C.template,collections:[{id:'x',name:'bad',fields:[{key:'__proto__',label:'bad',type:'text'}]}]}));
const metric=add('body','metric','m',{name:'睡眠时长',unit:'小时',target:7});
add('body','measurement','obs',{metric:'m',value:6.5,date:'2026-12-04'});
assert.equal(C.measurements(v,'personal',metric.id)[0].value,6.5);
assert.throws(()=>C.validateData(v,'family','body','measurement',{metric:'m',value:6,date:'2026-12-04'}));
const account=add('money','account','acct',{name:'钱包',category:'现金',opening:500,opening_date:'2026-12-01'});
add('money','transaction','tx',{account:account.id,direction:'expense',amount:20.25,category:'餐饮',date:'2026-12-04'});
add('money','budget','bud',{name:'餐饮',limit:200,month:'2026-12-01'});
assert.equal(C.moneyStats(v,'personal','2026-12').accounts[0].balance,479.75);
assert.equal(C.moneyStats(v,'personal','2026-12').budgets[0].spent,20.25);
const contact=add('relation','contact','ct',{name:'朋友',birthday:'1990-12-04'});
assert.ok(C.calendar(v,'personal','2026-12-01','2026-12-07').some(e=>e.id===contact.id&&e.date==='2026-12-04'));
assert.ok(C.calendar(v,'personal','2026-12-01','2026-12-07').some(e=>e.id==='car'));
assert.ok(C.calendar(v,'personal','2026-12-01','2026-12-07').some(e=>e.id==='l'));
assert.ok(C.calendar(v,'personal','2026-12-01','2026-12-07').some(e=>e.id==='p'));
assert.ok(C.search(v,'personal','睡眠').some(o=>o.id==='m'));
assert.equal(C.parseDay('2026-02-29'),null);assert.equal(C.shift('2026-12-31',1),'2027-01-01');
assert.equal(C.wkStart('2026-12-04'),'2026-11-30');
assert.ok(C.reminders(v,'2026-12-01').some(e=>e.id==='v31-car:due'));
console.log('3.1 typed domains, module lifecycle, assets, evidence, calendar and scope tests: PASS');
