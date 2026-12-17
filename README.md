# TG-PrivateBot

基于 Cloudflare Workers 和 D1 的 Telegram 双向私聊机器人。将机器人作为公开联系方式，陌生人无需知道管理员的私人账号即可发起咨询；管理员在机器人私聊中引用消息回复。通过身份验证、反垃圾检测和人工审核减少广告骚扰。

[下载发布版本](https://github.com/O96u/TG-PrivateBot/releases) · [部署教程](docs/DEPLOY.md) · [更新日志](CHANGELOG.md) · [MIT License](LICENSE)

> 当前为 Beta 预发布版本，尚未完成真实 Telegram、D1 和 Turnstile 联调。建议先使用测试机器人及空白数据库。

## 功能

- 双向私聊：访客消息转发给管理员，管理员引用回复；首次联系显示用户资料卡。
- 可选人机验证：Telegram Mini App 身份签名 + Cloudflare Turnstile 服务端校验；验证有效期 30 天，挑战有效期 15 分钟，最多 5 次尝试。
- 防骚扰：黑名单、可选 CAS 联防、消息限流、24 小时新用户观察期、广告文字归一化、跨账号重复广告检测、编辑消息复查。
- 拦截箱：查看可疑消息摘要、手动放行或丢弃，默认保留 30 天。
- 管理中心：Telegram 内置按钮、信任用户、重新验证、统计和安全开关。
- 可靠性：D1 持久化入站队列、去重、投递记录、429 有限重试及异常审核。

## 一键部署

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/O96u/TG-PrivateBot)

支持 Cloudflare Workers Builds 连接 GitHub，自动配置 D1 绑定、Cron 并执行数据库迁移。首次部署后仅需设置 Bot Token 和管理员 UID，然后在浏览器打开 Worker 地址的 /start，输入管理凭据并点击初始化。无需执行命令。Turnstile 可选。请使用自己的仓库分支（Fork）进行持续部署，先在测试 Bot 验收。

## 快速部署

1. 在 [BotFather](https://t.me/BotFather) 创建机器人，获取 Token；准备管理员 Telegram 数字 UID。
2. 创建 Cloudflare Worker、全新 D1 数据库；需要人机验证时再创建 Turnstile。
3. 从 Releases 下载 worker.js 和 0001_initial.sql，将 SQL 导入 D1，并将数据库绑定为 TG_BOT_DB。
4. 将 Worker 源码替换为 worker.js；配置环境变量和 Secrets；添加每分钟 Cron（* * * * *）。
5. 部署后打开 Worker HTTPS 地址的 /start 页面，输入 Bot Token（或已配置的独立管理密钥），点击初始化；管理员随后在 Telegram 私聊发送 /start。

详细的配置字段、控制台部署、Wrangler 部署、注册命令及验收流程见 [完整部署教程](docs/DEPLOY.md)。

## 管理命令

| 命令 | 用途 |
| --- | --- |
| /start、/settings、/help | 管理菜单 |
| 引用用户消息回复 | 双向聊天 |
| /block、/unblock、/checkblock | 引用消息管理黑名单 |
| /trust、/untrust、/reset、/info | 引用消息管理信任和验证状态 |
| /spam | 查看拦截记录 |
| /release ID、/discard ID | 放行或丢弃 |
| /stats | 待审核统计 |
| /delivery | 查看异常投递任务 |

## 隐私与限制

真实 Token、管理员 UID、域名、数据库 ID 等配置不提交到仓库。D1 保存用户标识、消息映射、安全状态、待处理消息及拦截摘要；开启 CAS 后会向外部服务发送访客 UID。管理员可以读取访客发给机器人的内容，访客不会因此获得管理员私人账号。此服务不是端到端加密聊天。

验证不能保证完全阻止自动化骚扰；风险规则可能误拦。开启验证时，验证前的消息需要重新发送；原消息删除或不可转发时可能无法补发。Telegram API 无严格 exactly-once 保证，结果不确定的投递需要人工核对；编辑撤回受 Telegram 限制。

## 开发

需要 Node.js 22+。执行 npm install、npm run check、npm test、npm run build。构建产物为 dist/worker.js。main 分支的 CI 通过后，若 package.json 版本尚未发布，将自动创建对应 GitHub Release；带预发布后缀的版本标记为 Pre-release。PR 仅测试和构建，不发布。

## 许可证

[MIT](LICENSE)。
