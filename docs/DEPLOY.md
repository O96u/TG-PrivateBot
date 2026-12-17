# 部署教程

TG-PrivateBot 运行在 Cloudflare Workers + D1，无需额外 VPS、Docker 或 KV。本教程适用于全新安装，不提供旧项目数据库迁移。Beta 尚未完成线上联调，请先使用测试 Bot 和独立空白 D1。

## 1. 准备

- Cloudflare 账号、Telegram 账号。
- 通过 @BotFather 的 /newbot 创建机器人，保存 Token。
- 获取管理员自己的数字 Telegram UID（不要使用用户名）。可使用测试机器人收到 /start 后从 Telegram 更新对象的 message.from.id 确认；不要将 Token 或原始更新公开。
- 准备 Worker HTTPS 地址，例如自己的 workers.dev 地址。

## 2. 选择部署方式

### GitHub 自动部署（推荐）

通过 [Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/O96u/TG-PrivateBot) 或在 Cloudflare Workers & Pages 创建应用、连接 GitHub 仓库。建议公开项目的使用者先 Fork 到自己的账户。

| 字段 | 值 |
| --- | --- |
| 项目名称 | tg-privatebot（可自行修改） |
| 根目录 | 仓库根目录 |
| 构建命令 | npm run build |
| 部署命令 | npm run deploy |
| 生产分支 | main（建议先在测试环境验证） |
| 预览构建 | 关闭 |
| Cloudflare Access | 关闭（Telegram Webhook 和验证页必须可访问） |

仓库自带 wrangler.toml，不包含任何账户专属资源 ID 或真实配置。Wrangler 4.45+ 支持自动创建 D1，并在后续部署中复用已有绑定。部署脚本先部署 Worker 以确保首次数据库资源已创建，再通过绑定名执行 D1 migrations；Cron 也由配置自动设置。首次部署完成前不要注册 Webhook；后续仅允许向后兼容的增量数据库迁移，以避免 Worker 更新和数据库迁移之间出现不兼容窗口。构建服务必须有 Workers 与 D1 所需权限。若 D1 迁移失败，部署任务会失败，但 Worker 版本可能已更新，需检查数据库和 Worker 版本后重试或回滚。

如果使用已有 D1 而非自动创建的新库，请先确认 Cloudflare 部署设置明确指向目标数据库；如不能保证绑定正确，改用下文的本地 Wrangler 配置。不要在公开仓库添加真实 ID。

首次成功后设置两个必填变量，再执行第 6 步注册 Webhook。需要 Turnstile 时才执行第 3 步。不要在尚未验收的生产机器人上启用持续部署。

### 手动部署所需 Worker 和 D1

在 Cloudflare 控制台创建 Worker，并启用其 HTTPS 地址。创建全新的 D1 数据库。在 Worker 的绑定设置添加 D1 绑定（网页初始化可以创建数据表；也可手动执行 0001_initial.sql），变量名必须为 TG_BOT_DB。

## 3. 创建 Turnstile（可选）

进入 Cloudflare Turnstile，新建 Managed 组件，允许的主机名填 Worker 域名（不含 https:// 和路径）。保存 Site Key 和 Secret Key。验证页在 Telegram Mini App 中打开；后端同时验证 Telegram 签名及 Turnstile 结果。

## 4. 设置环境变量

| 名称 | 类型 | 是否必填 | 作用 |
| --- | --- | --- | --- |
| ENV_BOT_TOKEN | Secret | 是 | BotFather 提供的机器人 Token |
| ENV_ADMIN_UID | Text | 是 | 管理员数字 UID |
| ENV_BOT_SECRET | Secret | 否 | Webhook 密钥，默认随机生成并保存到 D1 |
| ENV_CONTROL_TOKEN | Secret | 否 | 独立管理密钥；未配置时注册接口使用 Bot Token 鉴权 |
| TURNSTILE_SITE_KEY | Text | 否 | Turnstile Site Key |
| TURNSTILE_SECRET_KEY | Secret | 否 | Turnstile Secret Key |
| ENV_PUBLIC_URL | Text | 否 | HTTPS 根地址；默认由经过鉴权的注册请求确定并保存 |

D1 绑定 TG_BOT_DB 必须存在。只填写两个必填变量即可使用基础双向聊天；首次仍需完成一次有鉴权的 Webhook 注册，不允许匿名注册。未配置 Turnstile 时默认使用内置图片题；完整配置后自动优先 Turnstile，部分配置时不静默降级。管理员可选择图片验证或关闭。图片题 5 分钟有效，每 5 分钟最多 3 次出题，验证通过默认有效 30 天，可在系统设置调整。关闭验证不会关闭黑名单、内容检测与限流。不要公开真实密钥。

## 5. 部署 Worker

### 方案 A：Cloudflare 控制台（手动）

打开 [Releases](https://github.com/O96u/TG-PrivateBot/releases)，下载对应版本的 worker.js 和 0001_initial.sql。将 worker.js 完整复制到 Worker 编辑器并部署；确认 D1 绑定、变量及机密已经配置。在触发器中添加 Cron 表达式：

```text
* * * * *
```

它用于补偿消息队列及清理过期安全记录。

### 方案 B：Wrangler

在本地安装 Node.js 22+，选择目标版本：

```bash
git clone https://github.com/O96u/TG-PrivateBot.git
cd TG-PrivateBot
npm install
npm test
npm run build
npx wrangler login
cp wrangler.example.toml wrangler.local.toml
```

编辑 wrangler.local.toml，将 Worker 名称、D1 名称及 ID 替换为自己的值。该本地配置文件已被忽略，不应提交。先执行：

```bash
npx wrangler d1 migrations apply TG_BOT_DB --remote --config wrangler.local.toml
npx wrangler deploy --config wrangler.local.toml
```

在控制台配置所有环境变量及 Secrets，或者分别使用 npx wrangler secret put NAME --config wrangler.local.toml 设置机密。确认 Cron 和 D1 绑定正确。不要将真实配置写入公开仓库。

## 6. 浏览器初始化（无需命令行）

确认 Worker 的 workers.dev 地址或自定义域名已启用。打开自己的 Worker HTTPS 地址后加 /start（根路径也会跳转到此页面）。

1. 输入 Bot Token；如果设置了 ENV_CONTROL_TOKEN，则输入独立管理密钥。
2. 点击「检查运行状态」查看 D1、Telegram API 和 Webhook 状态。
3. 点击「初始化 / 注册 Webhook」。程序会创建缺失的数据表、生成并保存随机 Webhook 密钥，并注册当前 HTTPS 地址。
4. 如果 Bot 已绑定其他地址，页面会要求确认是否切换。已有正常注册不会重复创建。
5. 返回 Telegram，给机器人发送 /start，完成实际收发验收。

初始化页面无需额外环境变量。凭据通过 HTTPS 请求头提交，不存储于浏览器，不写入 URL。所有检查和修改操作均要求鉴权。注意：状态检查不能代替实际收发测试。

高级用户仍可使用 POST /registerWebhook 和 POST /unRegisterWebhook，Authorization 头为 Bearer 加管理凭据。请勿在公开渠道发送凭据。

## 7. 验收

管理员系统设置支持通过 /start 安全网页保存 Turnstile Key（Secret 使用 Bot Token 派生密钥加密保存，Token 更换后需重新配置），环境变量优先。支持用户列表、搜索、拉黑、信任、重置验证，拦截箱直接放行或丢弃，广告开关和自定义关键词。

- 管理员私聊 Bot 发送 /start，确认管理菜单出现。
- 使用另一个 Telegram 账号发送 /start，默认先完成图片验证；配置 Turnstile 时先完成 Mini App 验证，随后重新发送测试消息。
- 管理员引用转发内容回复，测试访客是否收到；继续测试图片、文件及拉黑。
- 使用访客发送明显广告，管理员通过 /spam 查看，使用 /release ID 或 /discard ID 审核。
- 测试非法 Webhook 请求被拒绝，以及过期验证链接、重复验证、错误身份无法通过。
- 检查 Worker 日志、D1 状态和 /delivery 异常记录；确认 Cron 正常运行。
- 验收通过后才切换生产 Bot。备份原部署配置及数据库，不删除旧 Worker；回滚时重新注册旧 Webhook。

## 常见问题

- 403：核对 Webhook Secret、Bearer 管理密钥或验证身份；默认管理接口使用 Bot Token，设置独立 ENV_CONTROL_TOKEN 后改用管理密钥。
- 503：检查 Bot Token、管理员 UID 和 D1 绑定。
- 验证失败：检查 Turnstile 主机名、Site Key/Secret Key 是否配对，并从 Telegram 内打开验证页。
- 没有消息：检查 Webhook 注册、D1 初始化、Cron、/delivery；被拦截消息可在 /spam 查询。
- 重复失败或投递结果不确定：人工核对，不要直接重复发送；当前版本尚未提供完整异常任务重放界面。

## 更新

下载对应新版本的 Worker，先阅读更新日志和数据库变更说明。备份 D1 后再更新；不要重复创建或清空正在使用的数据库。GitHub Release 自动构建不等于自动部署到 Cloudflare；只有主动连接 Workers Builds 后，所选分支提交才会触发部署。keep_vars 保留控制台变量，D1 绑定和 Cron 由 Wrangler 配置管理。

### Turnstile 故障排查

验证页会显示 Cloudflare 客户端错误码。110200 表示当前主机名未获授权，200500 表示 iframe 加载失败，请检查网络或代理。环境变量任一存在时整组优先，避免与 D1 密钥混用。若确实无法使用 Turnstile，管理员可主动切换图片验证，访客不能自行降级。保存成功不代表实际验证成功。

聊天中发送 /start 会安装个人面板菜单按钮。面板仅显示当前账号状态，管理员入口需要服务端 Telegram 身份验证。验证弹窗和个人面板均展示来信礼仪及项目链接。若 Telegram SDK 或 Cloudflare 脚本无法联网，验证页会显示对应阶段的超时提示，不会跳过验证。

Mini App 使用打包到同域 JS 的 @twa-dev/sdk 读取 Telegram 签名启动参数，无需运行时加载 telegram.org SDK。Turnstile 仍必须由客户端直接访问 challenges.cloudflare.com；若网络无法访问，管理员可切换图片验证，不自动放行。使用 Telegram SDK 的原生 close 方法关闭 Mini App；部分客户端如未响应，仍可使用 Telegram 自带关闭按钮。

### Telegram Mini App 验证

Turnstile 仅支持从 Telegram 小程序提交签名身份和验证 Token，不提供外部浏览器验证入口。110200 表示当前域名未获授权：在 /start 登录并检查运行状态，核对生效 Site Key 和验证域名，再到对应 Cloudflare Turnstile 小组件的主机名管理中添加该域名（不含协议或路径）。如需暂时恢复聊天，由管理员切换内置图片验证。

### 同域加载诊断

访问 Worker 的 /turnstile-test 测试官方测试 Site Key，再访问 /turnstile-test?key=configured 测试实际 Site Key。诊断页不提交 Token，不改变机器人验证状态。若官方测试 Key 可加载但实际 Key 失败，检查小组件配置和允许主机名；若二者都失败，检查浏览器网络、CSP 或资源拦截。诊断页与正式验证页共用 React Turnstile 组件及来源白名单 CSP。

### React Mini App 构建

依赖安装后执行 npm run build，自动生成前端资源并嵌入 dist/worker.js。Wrangler 自定义构建步骤也会生成前端资源，原有 GitHub 构建和部署命令不变；npm test 会先生成前端资源。无需配置 Pages 或静态资源绑定。前端使用运行时 Site Key，保持现有数据库、API 和验证挑战不变。

个人面板直接执行当前验证方式：Turnstile 复用签名身份及 D1 挑战；图片题复用限流和一次性答案检查。成功后面板原地更新，无需跳回聊天获取验证入口。
