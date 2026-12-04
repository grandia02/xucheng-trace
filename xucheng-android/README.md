# 序程 XUCHENG OS 1.0.0

序程是本地优先的个人生活操作系统，目标是减少生活管理负担，帮助用户改善身体与生活质量、增强个人能力、管理经济与家庭事务，并保障人生资料可连续交接。

## 产品领域与首屏顺序
1. BodyFix — 身体修复与增强
2. MoneyFlow — 经济收支与资产
3. Legacy — 人生交接与连续性保障
4. HomeFlow — 家庭与行政事务
5. SkillGarden — 兴趣与技能培养
6. MindForge — 认知与知识体系
7. Relation — 社会关系维护

## 1.0 已实现
- 一句话自然语言记录，规则引擎可将一条记录关联多个生活领域和标签。
- 底部中央记录键：点击打开精简录入；长按约 420ms 调用 Android 系统中文语音识别，识别后进入确认界面。界面不再重复提供语音按钮或键盘语音按钮。
- 录入界面采用渐进披露：先表达、再校验领域/标签和记录类型；日期、时间、金额、优先级放入可折叠的补充属性。
- 任务状态、办结回复、办结时间、办结历史和恢复任务。
- 个人空间与家庭空间本机隔离。
- 7/30/90/365 天统计分析、领域分布、收支类别、身体观测、标签频率和数据完整性。
- Android Keystore + BiometricPrompt 生物识别快捷解锁；主密码仍是数据加密根凭据。
- 自动加密快照、WorkManager 定期备份、保留策略、Android 文件夹选择器目标目录。
- 系统通知和主动提醒规则，默认仅重要事项，支持提前提醒与免打扰时段。
- AI Provider 网关：OpenAI-compatible 本地/局域网推理端点或 HTTPS 云端端点；API Key 存在加密保险库；云端需明确授权。
- 旧版 schema 3 迁移到 schema 4，兼容已有 AES-256-GCM 加密备份格式。

## 安全与隐私
- 业务保险库：PBKDF2-HMAC-SHA256（600,000 次迭代）派生 AES-256-GCM 256-bit 密钥；每次保存使用随机 salt/IV。
- 自动备份只复制已经加密的 envelope，不在 Worker 中解密。
- 生物识别仅在 Android Keystore 中保护主密码的本机封装副本；主密码仍可作为恢复路径。重置指纹后快捷解锁可能失效。
- AI 默认关闭。云端模式必须使用 HTTPS 并明确同意；健康、财务、交接类文本还会再次确认。HTTP 仅允许回环/私有局域网地址。
- WebView 只加载 APK 内置 assets；不允许网页任意访问外网。网络权限仅供原生 AI 网关使用。
- Android 系统自动云备份关闭。外部自动备份目录由用户选择；未选择时仅保留应用私有滚动快照。
- 不要在序程中保存明文密码、验证码、完整银行卡号或私钥。生物识别不是法律意义上的遗产释放授权。

## 1.0 能力边界
- 本地 AI 指用户自己部署的 OpenAI-compatible 本机/局域网服务（如 Ollama、LM Studio、vLLM），不是 APK 内置大模型。
- 家庭空间当前为本机逻辑隔离空间，尚未实现多设备同步、远程成员邀请和细粒度协作权限。
- 自动识别保险合同、扫描其他应用文档、OCR、健康传感器后台采集、自动取消订阅、自动办理保险均未启用。序程只根据用户输入和授权数据创建提醒/准备任务；取消订阅和购买行为必须由用户确认。
- WorkManager 提醒受 Android 电池管理和厂商后台策略影响，可能不是秒级准点。
- 本版本没有经过第三方安全审计，不应被视为专业密码管理器或遗嘱/法定继承文件。

## Android build
- JDK 17
- Android SDK Platform 35
- Build Tools 35.0.0
- Gradle 8.9
- Android Gradle Plugin 8.7.3
- minSdk 26 / targetSdk 34
- versionCode 100000 / versionName 1.0.0
- Application ID: `com.xucheng.os`

```bash
./test.sh
gradle --no-daemon clean assembleDebug
```

APK: `app/build/outputs/apk/debug/app-debug.apk`

## 旧版数据迁移
0.3.0 测试版包名为 `com.xucheng.os.debug`；1.0.0 使用正式包名 `com.xucheng.os`，可与旧版并存。请先在旧版导出加密备份，再在 1.0 中导入。不要为了安装 1.0 而先卸载旧版。

## Shared build base
Android SDK、Gradle 和缓存是机器级共享资源；各项目只保留自己的源码、业务资料、签名配置和构建产物。构建脚本复用共享构建基座，不在每个项目重复安装 SDK。
