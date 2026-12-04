(function(){
'use strict';
const q=s=>document.querySelector(s),labels={general:'生活',body:'健康',money:'财务',legacy:'交接',homeflow:'家庭',skill:'技能',mind:'知识',relation:'关系'};
const quick=q('#quickDialog'),form=q('#quickForm');
function summaries(){
 if(!quick?.open)return;
 const ds=[...quick.querySelectorAll('[data-capture-domain].selected')].map(b=>labels[b.dataset.captureDomain]||b.textContent.trim());
 const tags=(q('#quickTags')?.value||'').split(/[，,、]/).filter(t=>t.trim());
 q('#x312DomainSummary').textContent=(ds.join(' · ')||'生活')+(tags.length?' · '+tags.length+' 标签':'');
 const d=q('#quickDate')?.value,t=q('#quickTime')?.value,a=q('#quickAmount')?.value,p=q('#quickPriority')?.value;
 const parts=[d===today()||!d?'今天':d,t,a!==''&&a!=null?'¥'+a:'',p&&p!=='normal'?(p==='urgent'?'紧急':'重要'):''].filter(Boolean);
 q('#x312AttributeSummary').textContent=parts.join(' · ');
}
if(quick&&form){
 const observer=new MutationObserver(summaries);
 observer.observe(q('#captureTags'),{childList:true,subtree:true});
 observer.observe(quick,{attributes:true,attributeFilter:['open']});
 for(const name of ['input','change','click'])form.addEventListener(name,()=>queueMicrotask(summaries));
 quick.addEventListener('close',()=>{for(const d of quick.querySelectorAll('details'))d.open=false;});
 const viewport=window.visualViewport;
 function resize(){const h=viewport?.height||window.innerHeight;document.documentElement.style.setProperty('--x312-viewport',Math.round(h)+'px')}
 viewport?.addEventListener('resize',resize);window.addEventListener('resize',resize);resize();
}
const old=window.render;
window.render=function(){old();if(!vault)return;const app=q('#app'),dock=q('#mobileDock');if(app&&dock)dock.classList.toggle('x312-locked',app.classList.contains('hidden'));};
const app=q('#app'),dock=q('#mobileDock');
if(app&&dock){const sync=()=>dock.classList.toggle('x312-locked',app.classList.contains('hidden'));new MutationObserver(sync).observe(app,{attributes:true,attributeFilter:['class']});sync();}
})();