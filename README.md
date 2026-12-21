# TG-PrivateBot

基于 Cloudflare Workers + D1 的轻量 Telegram 双向私聊机器人。将机器人作为公开联系方式，访客可以直接来信，管理员在 Telegram 内引用回复，不必公开私人账号。

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/O96u/TG-PrivateBot)

[下载发布版本](https://github.com/O96u/TG-PrivateBot/releases) · [问题反馈](https://github.com/O96u/TG-PrivateBot/issues) · [MIT License](LICENSE)

## 功能特点

- **双向私聊**：支持文字、图片、文件等 Telegram 可转发消息；首次来信附用户资料，管理员引用回复。
- **人机验证**：未配置 Turnstile 时使用内置随机水果图片题；完整配置后自动优先 Turnstile，也可手动关闭。
- **个人面板**：Telegram Mini App 内直接验证、查看状态和来信礼仪；首次发送消息也可触发验证。
- **防广告**：黑名单、信任名单、消息限流、广告关键词、重复推广检测、编辑消息复查及人工审核。
- **管理中心**：用户搜索、拉黑、信任、重置验证、拦截箱及系统设置。
- **轻量部署**：一个 Worker、一个 D1，无需 VPS、Docker 或独立 Pages；前端已打包。

## 快速部署

### 1. 准备

通过 [@BotFather](https://t.me/BotFather) 的 /newbot 创建机器人，保存 Bot Token，并准备管理员自己的 Telegram 数字 UID（不是用户名）。使用测试机器人或独立 D1 进行首次验收。

### 2. 部署 Worker

**方式 A：GitHub 自动部署（推荐）**

Fork 本仓库，在 Cloudflare Workers & Pages 连接自己的仓库，或点击上方 Deploy to Cloudflare。

| 配置项 | 值 |
| --- | --- |
| 应用名称 | tg-privatebot |
| 根目录 | 仓库根目录 |
| 生产分支 | main |
| 构建命令 | npm run build |
| 部署命令 | npm run deploy |
| 预览构建 | 建议关闭 |
| Cloudflare Access | 关闭，Webhook 与小程序必须公开可达 |

一键部署表单只需填写 Bot Token 和管理员 UID，数据库位置保持 Automatic 即可，读取复制不必启用。仓库的 Wrangler 配置包含 D1 绑定及每分钟 Cron。首次部署可自动创建 D1，部署命令随后执行迁移；使用已有 D1 时请确认实际绑定指向原库。自动创建失败时，手动创建并绑定数据库，或使用下方本地配置方式。确保 Worker 的 workers.dev HTTPS 地址或自定义域名已启用。

**方式 B：控制台手动部署**

1. 从 [Releases](https://github.com/O96u/TG-PrivateBot/releases) 下载 worker.js 和 0001_initial.sql。
2. 创建 Worker，将 worker.js 上传或完整复制至编辑器并部署。
3. 创建 D1，添加名为 TG_BOT_DB 的绑定；初始化网页会创建缺失表，也可先执行 SQL。
4. 添加 Cron 触发器：* * * * *，用于补偿消息队列与过期数据清理。

### 3. 设置变量

一键部署只需填写以下两项。手动部署时，在 Worker 的「设置 → 变量和密钥」添加：

| 名称 | 说明 |
| --- | --- |
| `ENV_BOT_TOKEN` | BotFather 提供的 Token（Secret） |
| `ENV_ADMIN_UID` | 管理员数字 UID |

D1 绑定名称为 `TG_BOT_DB`。Webhook 密钥由程序首次初始化时随机生成并持久化，Worker 地址自动记录，无需自行填写。管理网页默认使用 Bot Token 鉴权。Turnstile 为可选功能，部署后在管理网页配置即可。

<details>
<summary>高级配置（通常不需要）</summary>

已有部署的自定义 ENV_BOT_SECRET、ENV_CONTROL_TOKEN、ENV_PUBLIC_URL、TURNSTILE_SITE_KEY 和 TURNSTILE_SECRET_KEY 仍受支持，不会在一键部署表单中要求输入。若已经使用这些变量，不要直接删除正在使用的 Webhook 密钥或管理密钥；修改后应重新检查初始化状态。

</details>

### 4. 初始化机器人

打开自己的 Worker HTTPS 地址（根路径会跳转至 /start）。

1. 输入 Bot Token；如果配置了 ENV_CONTROL_TOKEN，则输入独立管理密钥。
2. 点击「检查运行状态」，确认 D1 与 Telegram API 正常。
3. 点击「初始化 / 注册 Webhook」，自动创建缺失表、生成 Webhook 密钥并注册；已有其他 Webhook 时须确认切换。
4. 回到 Telegram，管理员发送 /start，使用另一账号完成验证并测试双向聊天。

只需首次初始化一次。一般升级无需重新注册或清空 D1；更换域名或 Token 时须重新检查注册状态。若菜单未出现，发送 /start 即可重新设置。

## 人机验证

自动模式为默认配置：未填写 Turnstile 密钥使用内置图片题，填写完整后优先使用 Turnstile。密钥配置不完整时不会自动放行。管理员可在「系统设置 → 人机验证」切换自动、图片或关闭模式；默认有效期 30 天，可调整为 7、90、365 天或长期有效。

访客有两种入口，均使用相同验证状态：

| 入口 | 行为 |
| --- | --- |
| 聊天底部个人面板 | 打开直接验证，成功后原地显示状态 |
| 首次发送消息 | 机器人提供验证按钮，通过后小程序自动关闭 |

验证前只暂存第一条来信，最长 15 分钟。通过后重新经过广告检测并自动投递；可疑消息进入拦截箱。额外发送的未验证消息不保证保留，过期后请重新发送。未验证消息不直接转发。

### 配置 Turnstile（可选）

在 Cloudflare Turnstile 创建 Managed 小组件，将 Worker 的实际主机名加入 Hostname Management，例如 example.workers.dev（不包含协议或路径）。

在 Worker 的 /start 网页输入管理凭据，保存 Site Key 和 Secret Key；也可通过环境变量配置。环境变量整组优先，网页保存的 Secret 使用 Bot Token 派生密钥加密。更换 Token 后需重新保存网页密钥。

Turnstile 只在 Telegram Mini App 内完成正式验证；后端校验 Telegram 签名、一次性挑战以及 Siteverify 返回的 hostname、action 和 cdata。没有浏览器备用验证。内置图片验证仅提供基础防护，无法保证拦截高级自动化。

## 使用说明

管理员发送 /start 打开管理中心。引用访客消息或其资料卡发送文字或媒体，即可回复对应用户。

| 菜单 | 功能 |
| --- | --- |
| 用户管理 | 用户列表、搜索、详情、黑名单、信任名单 |
| 拦截箱 | 查看疑似广告、放行、丢弃、拉黑 |
| 系统设置 | 验证模式、有效期、Turnstile 配置、广告开关和关键词 |
| 使用帮助 | 查看常用指令 |

<details>
<summary>管理员快捷命令</summary>

| 命令 | 用途 |
| --- | --- |
| /start、/settings、/help | 管理中心 |
| /block、/unblock、/checkblock | 引用消息操作黑名单 |
| /trust、/untrust、/reset、/info | 引用消息管理信任、验证和用户信息 |
| /spam、/stats | 拦截记录和数量 |
| /release ID、/discard ID | 放行或丢弃拦截消息 |
| /delivery | 查看异常消息或审核投递 |

</details>

## 常见问题

| 问题 | 处理方法 |
| --- | --- |
| 机器人没有回复 | 检查 /start 网页的 Webhook、D1、变量、公开 HTTPS 地址及 Cron；查看 /delivery |
| Turnstile 110200 | 在 /start 检查实际 Site Key 和验证域名，到对应小组件授权主机名 |
| Turnstile 加载失败 | 检查客户端访问 challenges.cloudflare.com；使用 /turnstile-test 和 /turnstile-test?key=configured 对比测试 |
| 验证过期或次数用完 | 重新打开小程序；等待当前挑战过期，或由管理员重置验证 |
| 配置保存但未生效 | 检查是否存在优先级更高的环境变量；确认选择自动验证 |
| 返回聊天无响应 | 使用 Telegram 小程序顶部关闭按钮 |
| 403 / 503 | 检查管理凭据、签名身份或必填变量与 D1 绑定 |

诊断页仅检查组件加载，不提交验证 Token，也不改变用户状态。如果 Turnstile 无法使用，管理员可以在系统设置主动切换图片验证。

## 更新与开发

更新前备份 D1，保留原有绑定、变量和 Webhook。GitHub Release 并不等于已部署 Cloudflare；已连接 Workers Builds 的仓库会按其配置自动部署。部署后迁移失败时检查实际 Worker 版本和数据库状态，必要时回滚。

<details>
<summary>本地开发与 Wrangler 部署</summary>

需要 Node.js 22+。克隆仓库后：

~~~bash
npm install
npm run check
npm test
npm run build
~~~

产物为 dist/worker.js，包含 React、Telegram SDK 和 Turnstile 前端资源。

复制 wrangler.example.toml 为 wrangler.local.toml，填写自己的 Worker 名称及 D1 名称、ID。不要提交本地配置。

~~~bash
npx wrangler login
npx wrangler d1 migrations apply TG_BOT_DB --remote --config wrangler.local.toml
npx wrangler deploy --config wrangler.local.toml
~~~

变量和机密在控制台设置，或使用 wrangler secret put。首次完成后在 /start 初始化。

main 分支通过 CI 检查、测试及构建后，仅自动发布 package.json 中尚未发布的正式版本。Release 包含 Worker、初始化 SQL、校验和及许可证。PR 仅检查和构建。

</details>

## 隐私与限制

D1 存储用户标识、验证状态、消息映射、待处理消息及拦截摘要；成功处理的队列正文会清空，拦截摘要默认保留 30 天。管理员可读取访客发送给机器人的内容；这不是端到端加密聊天。不要公开 Bot Token、管理密钥或原始请求数据。

广告规则可能误判；被拦截消息可人工审核。原消息删除或不可转发时可能无法补发。Telegram API 不提供严格的 exactly-once 投递保证，结果不确定时进入人工核对，而非盲目重试。图片验证不等同于强人机识别。正式使用前请在自己的 Telegram 客户端测试验证、聊天、审核、拉黑及回复。

## 许可证

[MIT](LICENSE)

## NodeSeek 新帖提醒

部署后，管理员私聊机器人发送 /ns surge 开启监听。发送 /ns surge, VPS, 拼车 替换全部关键词（最多 30 个，支持中英文逗号）。发送 /ns 查看配置，/ns off 关闭。默认关闭。

每次设置成功后从当前最新帖开始，每分钟检查 https://rss.nodeseek.com/ ，按递增帖子编号判断新帖。标题包含任一关键词就推送给管理员，忽略大小写。RSS 延迟、乱序或中断可能导致延迟或漏报。复用现有 D1 和 Cron，无需新增表。
RSS 不可用时自动尝试 NodeSeek 首页（仅覆盖首页可见帖子）。两个来源均失败时仍保存关键词，每分钟重试，首次成功读取时建立起点。发送 /ns 查看最近检查状态。

## ⭐ 多站新帖订阅

管理员私聊发送 /star，或在 /start 点击「⭐ 新帖订阅」。选择 NodeSeek、SB.SB、V2EX、LowEndTalk、NodeLoc、LINUX DO，可多选。点击添加或删除关键词后，直接回复机器人的提问。也可发送 /star surge, 拼车 添加，或 /star del surge 删除。全部站点共享关键词，匹配标题，忽略大小写。

每分钟检查已选站点。每站首次成功读取时只记录最新编号，暂停后重新开启会重新建立起点。旧 /ns 配置自动保留，多站模式请使用 /star。公开列表可能受缓存、访问限制和排序影响，编号较小的延迟收录帖可能漏报。点击刷新状态可查看各站最近检查结果。
网页管理：打开 Worker 的 /start 页面，输入管理凭据，在「多站新帖订阅」点击「读取订阅与站点状态」，勾选站点，填写共享关键词后点击「保存订阅」。网页和机器人共用同一份配置。
