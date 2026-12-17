# TG-PrivateBot

基于 Cloudflare Workers + D1 的 Telegram 双向私聊机器人。

当前为开发阶段，尚未发布可部署版本。

## 兼容性
保留 ENV_BOT_TOKEN、ENV_BOT_SECRET、ENV_ADMIN_UID、TG_BOT_DB 和 /endpoint。原有数据库仅增量迁移，不删除历史记录。真实密钥仅保存在 Cloudflare Secrets。

## 开发路线
- alpha.1：双向聊天基础、数据库兼容、安全入口。
- alpha.2：Turnstile 与 Telegram Mini App 身份绑定。
- alpha.3：CAS、限流及内容风控。
- alpha.4：观察期、可恢复拦截箱。
- beta：管理菜单、自动化测试与升级回滚文档。

设计参考：[rose-panel-bot](https://github.com/mango0114/rose-panel-bot)。
