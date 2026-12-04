# XUCHENG OS 3.0 — 产品与架构基线

## 1. 产品目标
以低操作成本管理个人生活。录入时优先表达，整理时再确认；同一对象只存储一次，通过领域关系、项目关系和文件关系进行多视图呈现。

## 2. 交互骨架
- 首页：生活驾驶舱，显示当前空间的真实数据。
- 收件箱：低置信/未分类记录、未完成事项。
- 中央捕获：点击文本，长按本机离线语音。
- 项目：目标与跨领域项目。
- 领域入口：七大生活领域及其他系统功能。
- 全局搜索：记录、项目、文件、人生交接；明确排除密码凭据。

## 3. 数据模型
现有对象继续保留：items、legacyRecords、spaces、projects、projectGroups、projectNodes、documents、documentFolders、deletedDocuments、passwordVault。
3.0 新增/规范：
- item.triageStatus: pending | filed
- item.triageReason: 用户可读的待确认原因
- relationships: 预留统一对象关系
- customFields/customViews: 预留动态领域扩展
- preferences.ui: 密度和首页布局偏好
Schema version: 6。

## 4. 迁移策略
- 先运行 2.0.1 原迁移，再由 XuchengV3Core.normalizeVault 补齐 3.0 默认值。
- 不改变加密 envelope 的 formatVersion、KDF 或 AES-GCM 参数。
- 不删除旧对象，不覆盖已有 triageStatus。
- general 单领域或分类置信度明确为低的记录标记为 pending；其他记录标记为 filed。
- 文档根目录 root 自动补齐。

## 5. 安全边界
- 全局搜索不得索引 passwordVault。
- 密码保险库锁定时清空密码弹窗与敏感输入字段。
- WebView 页面导航限制在 appassets.androidplatform.net 内。
- 文档索引使用 AtomicFile。
- 原始附件 ZIP 仍是独立的未加密导出包，界面必须提示风险。

## 6. 模块架构演进
3.0 采用 v3-core.js 作为纯数据规范化与查询层，v3.js 作为 UI 体验层，减少领域视图对存储结构的直接假设。此版本尚未完成真正的动态插件加载；后续模块化必须遵循版本化 schema、迁移、权限和卸载保留策略。

## 7. 测试门槛
- JavaScript 语法检查。
- schema 迁移与默认值。
- 多领域关系。
- 项目层级循环检测。
- 搜索隐私边界。
- 旧版加密 envelope 兼容。
- Android APK 版本、签名、包名和 assets 校验。
- 真机验收：指纹、后台锁定、离线语音、文件导入/恢复、主题、底部导航。

## 8. 安装身份与迁移
- 3.0.0 applicationId 为 com.xucheng.os3，与 2.0.1 的 com.xucheng.os 并存。
- 这是有意的安全迁移策略：旧版 debug APK 与新构建的签名证书不同，不能假设可覆盖安装。
- 先从旧版导出加密数据备份，再安装新版并恢复；附件原始包独立导出且不加密。
- CI 使用固定缓存的 debug keystore 保持 3.0 分支后续测试构建签名连续；此密钥不是商店发布密钥。

## 9. 3.0 未承诺
不宣称七个领域已达到完整专业软件深度，不宣称附件全文 OCR、多设备同步、家庭协作或内置大模型已经完成。
