import assert from 'node:assert/strict';
import classifier from '../app/src/main/assets/classifier.js';
const { classify, classifyOne, splitSegments } = classifier;

const mixed = classify('今天走路4200步，午餐花了38元，晚上练字30分钟');
assert.ok(mixed.domains.includes('body'), '步行应归入身体领域');
assert.ok(mixed.domains.includes('money'), '午餐支出应归入财务领域');
assert.ok(mixed.domains.includes('skill'), '练字应归入技能领域');
assert.ok(mixed.tags.includes('运动'));
assert.ok(mixed.tags.includes('餐饮'));
assert.ok(mixed.tags.includes('练习'));
assert.equal(mixed.segments.length, 3, '逗号分隔的多项活动应形成三个建议片段');

const workStress = classifyOne('今天项目工作压力很大');
assert.ok(!workStress.domains.includes('body'), '工作压力不能仅凭“压力”一词误归身体领域');
assert.ok(!workStress.tags.includes('主观状态'), '工作压力不应生成健康主观状态标签');

const measuredStress = classifyOne('今天压力评分8分，精力评分3分');
assert.ok(measuredStress.domains.includes('body'), '明确的主观健康观测应归入身体领域');

const skill = classifyOne('我想学习Python并每天练习30分钟');
assert.ok(skill.domains.includes('skill'));
const research = classifyOne('阅读论文，研究国家系统论并整理证据');
assert.ok(research.domains.includes('mind'));
const relation = classifyOne('下午回访客户并约见同事');
assert.ok(relation.domains.includes('relation'));
const insurance = classifyOne('购买保险并核对受益人信息');
assert.ok(insurance.domains.includes('legacy'));
assert.ok(insurance.domains.includes('money'));

console.log('XUCHENG offline classifier tests passed');
