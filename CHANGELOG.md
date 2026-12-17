# Changelog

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
