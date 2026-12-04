import { webcrypto } from 'node:crypto';
import assert from 'node:assert/strict';
const crypto = webcrypto;
const enc = new TextEncoder();
const b64 = b => Buffer.from(b).toString('base64');
const unb64 = s => new Uint8Array(Buffer.from(s,'base64'));
async function derive(pass,salt,usage){
  const material=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,usage);
}
const sample={format:'XUCHENG-LEGACY-HANDOVER',version:1,createdAt:new Date().toISOString(),owner:'测试资料所有人',records:[{kind:'insurance',title:'测试保单',provider:'测试保险公司',identifier:'脱敏标识',verified:true}],guide:['联系保险公司核验']};
const pass='test-handover-passphrase-2026';
const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
const key=await derive(pass,salt,['encrypt']);
const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(sample)));
const pack={format:'XUCHENG-ENCRYPTED-LEGACY-PACK',version:1,kdf:'PBKDF2-SHA256-600000',cipher:'AES-256-GCM',salt:b64(salt),iv:b64(iv),payload:b64(cipher)};
assert.equal(pack.format,'XUCHENG-ENCRYPTED-LEGACY-PACK');
const dk=await derive(pass,unb64(pack.salt),['decrypt']);
const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(pack.iv)},dk,unb64(pack.payload));
const restored=JSON.parse(new TextDecoder().decode(clear));
assert.equal(restored.records[0].title,'测试保单');
await assert.rejects(async()=>{
 const wrong=await derive('wrong-password',unb64(pack.salt),['decrypt']);
 await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(pack.iv)},wrong,unb64(pack.payload));
});
const altered={...pack,payload:b64(Uint8Array.from([...unb64(pack.payload).slice(0,-1),unb64(pack.payload).at(-1)^1]))};
await assert.rejects(async()=>{
 const k=await derive(pass,unb64(altered.salt),['decrypt']);
 await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(altered.iv)},k,unb64(altered.payload));
});
console.log('legacy package round-trip: PASS');
console.log('wrong password rejection: PASS');
console.log('tamper detection: PASS');
