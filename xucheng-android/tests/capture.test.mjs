import fs from 'node:fs';import assert from 'node:assert/strict';import vm from 'node:vm';
const s=fs.readFileSync(new URL('../app/src/main/assets/app.js',import.meta.url),'utf8');
const day=s.match(/function localDay\(d=new Date\(\)\)\{[^\n]*\}/)[0];const a=s.lastIndexOf('function extractCapture('),b=s.indexOf('function renderCaptureTags(',a);
const box={Date,Math,Number,String};vm.runInNewContext(day+'\n'+s.slice(a,b)+'\nthis.parse=extractCapture;',box);
let p=box.parse('明天上午9点提醒我联系保险公司续保，同时今天走路4200步，午餐花了38元');assert.ok(p.domains.includes('legacy'));assert.ok(p.domains.includes('body'));assert.ok(p.domains.includes('money'));assert.equal(p.type,'reminder');assert.equal(p.amount,38);assert.equal(p.time,'09:00');assert.ok(p.tags.includes('保险'));console.log('multi-domain, task, amount, date/time: PASS');
