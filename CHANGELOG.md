# Changelog

## 1.0.0-beta.14

- 移除外部浏览器验证按钮、票据接口和相关实现，Turnstile 仅接受 Telegram 签名身份。
- Mini App 同步初始化本地 Telegram SDK，关闭操作不再依赖异步身份状态；保留原生关闭事件回退。
- 个人面板操作成功使用正常提示；Turnstile 110200 显示实际域名，初始化页显示生效 Site Key 和主机名。


## 1.0.0-beta.13

- 重构验证页、个人面板与诊断页为共享 React 前端，使用 @twa-dev/sdk 和 @marsidev/react-turnstile。
- esbuild 打包同域版本化资源并嵌入单一 Worker；保留原部署方式。
- CSP 使用官方来源白名单，保留服务端 Telegram 签名、nonce、hostname、action、cdata 及浏览器票据校验。
- 保留来信礼仪、GitHub 链接、内置图片验证和个人面板入口。


## 1.0.0-beta.12

- Turnstile 采用官方静态脚本及隐式渲染，使用每次响应独立 CSP nonce，恢复仅来源域的 Referrer。
- 新增同域加载诊断页，分别测试官方测试 Site Key 与实际 Site Key，不提交验证 Token、不修改用户状态。
- 保留 Mini App、浏览器签名验证和真实 Siteverify 校验。


## 1.0.0-beta.11

- 新增系统浏览器 Turnstile 验证入口，5 分钟有效签名凭据绑定用户和一次性挑战，不传递 Telegram initData 到外部浏览器。
- 个人面板支持获取验证入口；保留小程序验证和管理员主动切换图片验证。


## 1.0.0-beta.10

- 移除验证页和个人面板对远程 Telegram SDK 的运行依赖，直接读取签名启动参数，仍由服务端校验。
- Cloudflare 脚本失败单独提示，不再混淆 Telegram 和 Turnstile 加载错误。


## 1.0.0-beta.9

- 修复 Telegram SDK 阻塞导致的无限加载，分阶段提示、超时和重试。
- 新增聊天底部个人面板，使用 Telegram 签名鉴权。
- 小程序增加来信礼仪及 GitHub 项目链接。


## 1.0.0-beta.8

- 重做移动端 Turnstile 验证页，适配 Telegram 主题，支持错误码、重试与加载超时提示。
- 修复管理员非引用消息返回旧命令提示的问题，支持带参数的 /start。
- Turnstile 环境变量整组优先，避免混用两组密钥；初始化页显示生效来源及主机名。
- 保持服务端签名、hostname、action、cdata 校验，失败不自动降级。


## 1.0.0-beta.7

- 正式四入口管理菜单、原地编辑、用户列表搜索及详情操作。
- 拦截箱支持分页、放行、丢弃、拉黑。
- 系统设置支持验证有效期、广告开关与关键词、网页 Turnstile 密钥配置。
- 使用现有 D1 表保存用户资料与设置，无新增必填变量。


## 1.0.0-beta.6

- 默认内置水果图片验证，自动优先 Turnstile，可手动关闭。
- 移除 CAS 和观察期运行逻辑，普通链接不再因新用户身份被拦截。
- 图片题使用随机选项、短期一次性挑战及发送限流，不依赖外部图床。
- 管理菜单仅调整必要开关，整体布局待确认。


## 1.0.0-beta.5

- 修复初始化页面内嵌 JavaScript 的换行转义错误，恢复按钮点击。
- 新增实际渲染脚本语法回归测试。


## 1.0.0-beta.4

- 新增 /start 网页初始化和根路径跳转，无需 PowerShell。
- 支持鉴权状态检查、D1 幂等初始化、Webhook 注册和已有地址切换确认。
- 修复空白 D1 时注册路由先读取设置表而失败的问题。
- 默认启用 workers.dev 公网地址。


## 1.0.0-beta.3

- 最小化必填变量：Bot Token、管理员 UID；D1 绑定仍必须存在。
- Turnstile 可选，支持菜单开关，配置不完整时不静默绕过。
- Webhook 随机密钥持久化；注册须使用 Bot Token 或独立管理密钥鉴权，自动记录 HTTPS 地址。
- CAS 菜单独立控制，未开启验证时仍执行本地风控。
- 本次未构建或发布。


## 1.0.0-beta.2

- 新增公开安全的 Wrangler 默认配置、一键部署按钮和 GitHub 自动部署教程。
- 支持 D1 自动资源配置、增量 migrations、Cron 及保留控制台变量。
- 未执行真实 Cloudflare 部署验收。


## 1.0.0-beta.1

- 全新 D1 数据结构，无旧版本兼容层。
- 双向私聊、Telegram Mini App 签名与 Turnstile 验证。
- 持久化消息队列、投递记录、429 重试与异常审核。
- 广告文字归一化、重复广告检测、消息编辑复查。
- 管理菜单、D1 安全设置和广告拦截箱。
- MIT 许可证、完整部署教程、CI 构建及自动 Release。

**Beta 预发布：** 自动化测试通过不代表生产验收，真实 Telegram / D1 / Turnstile 联调仍待完成。
