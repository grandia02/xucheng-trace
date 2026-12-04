import { webcrypto } from 'node:crypto';
import assert from 'node:assert/strict';
const crypto = webcrypto;
const enc = new TextEncoder();
const b64 = buf => Buffer.from(buf).toString('base64');
const unb64 = s => new Uint8Array(Buffer.from(s,'base64'));
async function derive(pass,salt){const material=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function encrypt(data,pass){const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),key=await derive(pass,salt),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(data)));return {format:'XUCHENG-ENCRYPTED-BACKUP',formatVersion:2,salt:b64(salt),iv:b64(iv),payload:b64(cipher)}}
async function decrypt(env,pass){assert.equal(env.format,'XUCHENG-ENCRYPTED-BACKUP');assert.equal(env.formatVersion,2);const key=await derive(pass,unb64(env.salt));const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(env.iv)},key,unb64(env.payload));return JSON.parse(new TextDecoder().decode(plain))}
const sample={schema:'xucheng-vault',version:2,items:[{id:'test-1',text:'加密备份往返测试',domain:'legacy',type:'note'}]};
const env=await encrypt(sample,'test-passphrase-2026');
assert.deepEqual(await decrypt(env,'test-passphrase-2026'),sample);
await assert.rejects(()=>decrypt(env,'wrong-passphrase'));
const tampered={...env,payload:env.payload.slice(0,-4)+'AAAA'};
await assert.rejects(()=>decrypt(tampered,'test-passphrase-2026'));
console.log('crypto round-trip: PASS');
console.log('wrong password rejection: PASS');
console.log('tamper detection: PASS');
