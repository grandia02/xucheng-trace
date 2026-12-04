import fs from 'node:fs';import assert from 'node:assert/strict';
const root=new URL('../app/src/main/assets/',import.meta.url),read=n=>fs.readFileSync(new URL(n,root),'utf8');
const html=read('index.html'),js=read('v312.js'),css=read('v312.css'),v3=read('v3.js'),v2=read('v2.js');
assert.match(html,/id="captureDomainDetails"/);assert.match(html,/id="x312AttributeSummary"/);assert.match(html,/id="saveQuick"/);
assert.match(js,/visualViewport/);assert.match(js,/x312-locked/);assert.match(css,/position:sticky/);assert.match(css,/prefers-reduced-motion/);
assert.match(v3,/x312-home/);assert.match(v3,/data-view="assets"/);assert.match(v2,/x312-project-actions/);assert.match(v2,/x312-completed/);
console.log('3.1.2 compact UX contracts: PASS');
