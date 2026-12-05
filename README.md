# 序程 XUCHENG OS 5.0

**Forest Atelier — 生活有序，让心有余地。**

序程是本地优先的个人与家庭生活操作系统。它把记录、目标、行动、项目、资产、档案、密码、知识与 AI 辅助组织在同一套可追溯的个人系统中。

## 5.0 设计方向
- 墨绿、暖纸白、苔色与克制黄铜色构成 Forest Atelier 设计语言。
- 今日首页优先呈现日期、当前空间、今日焦点、七大生活领域、进行中项目和最近记录。
- 输入优先自然语言与语音；先保留原话和情境，再由系统提出整理建议。
- 一物一源、多处呈现；真实数据优先，不制造虚假生活评分。
- AI 不覆盖原始表达，重要变更由用户确认。

## 七大生活领域
BodyFix（身体与健康）、MoneyFlow（经济与财务）、Legacy（人生连续性）、HomeFlow（家庭与居所）、SkillGarden（技能成长）、MindForge（认知与知识）、Relation（社会关系）。

## 兼容与安全
保持 Android Application ID `com.xucheng.os3`，versionCode `500000`。不更改业务加密备份 envelope 和独立密码保险库格式，不新增破坏性数据迁移。附件原始文件继续独立管理，不加入加密数据备份。

## 文档
- `xucheng-android/README.md`
- `docs/XUCHENG-OS-5.0-DESIGN-SYSTEM.md`
- `docs/XUCHENG-OS-5.0-ARCHITECTURE.md`
- `docs/XUCHENG-OS-5.0-QUALITY-GATES.md`
- `xucheng-android/CHANGELOG-5.0.0.md`

自动化测试、CI 编译和荣耀设备真机验收是三个不同层级；未完成真机验收前，不宣称手机端全部功能已经验证。
