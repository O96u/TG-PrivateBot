# TG-PrivateBot

基于 Cloudflare Workers 和 D1 的 Telegram 双向私聊机器人。将机器人作为公开联系方式，陌生人无需知道管理员的私人账号即可发起咨询；管理员在机器人私聊中引用消息回复。通过身份验证、反垃圾检测和人工审核减少广告骚扰。

[下载发布版本](https://github.com/O96u/TG-PrivateBot/releases) · [部署教程](docs/DEPLOY.md) · [更新日志](CHANGELOG.md) · [MIT License](LICENSE)

> 当前为 Beta 预发布版本，尚未完成真实 Telegram、D1 和 Turnstile 联调。建议先使用测试机器人及空白数据库。

## 功能

- 双向私聊：访客消息转发给管理员，管理员引用回复；首次联系显示用户资料卡。
- 人机验证：默认内置随机水果图片题；配置 Turnstile 后自动优先使用强验证，也可手动关闭。验证有效期默认 30 天，可在系统设置调整。
- 防骚扰：黑名单、消息限流、广告文字归一化、跨账号重复广告检测、编辑消息复查。
- 拦截箱：查看可疑消息摘要、手动放行或丢弃，默认保留 30 天。
- 管理中心：用户列表与搜索、黑名单、信任名单、拦截箱审核、验证方式与有效期、广告开关及关键词。菜单原地更新。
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

真实 Token、管理员 UID、域名、数据库 ID 等配置不提交到仓库。D1 保存用户标识、消息映射、安全状态、待处理消息及拦截摘要。管理员可以读取访客发给机器人的内容，访客不会因此获得管理员私人账号。此服务不是端到端加密聊天。

验证不能保证完全阻止自动化骚扰；风险规则可能误拦。开启验证时，验证前的消息需要重新发送；原消息删除或不可转发时可能无法补发。Telegram API 无严格 exactly-once 保证，结果不确定的投递需要人工核对；编辑撤回受 Telegram 限制。

## 开发

需要 Node.js 22+。执行 npm install、npm run check、npm test、npm run build。构建产物为 dist/worker.js。main 分支的 CI 通过后，若 package.json 版本尚未发布，将自动创建对应 GitHub Release；带预发布后缀的版本标记为 Pre-release。PR 仅测试和构建，不发布。

## 许可证

[MIT](LICENSE)。

### Mini App 前端

使用 React、@twa-dev/sdk 和 @marsidev/react-turnstile，esbuild 将浏览器资源嵌入 Worker 构建产物。无需另建 Pages 或配置前端域名。Site Key 在运行时读取，Secret 只保留在服务端。诊断页 /turnstile-test 使用同一套组件。

Turnstile 验证仅在 Telegram Mini App 内进行。遇到 110200，请在 /start 检查实际生效 Site Key 和验证域名，并在对应小组件授权域名。

未验证访客打开个人面板时直接显示 Turnstile 或内置图片题，验证通过后原地更新状态，无需再次获取验证入口。
