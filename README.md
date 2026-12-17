# TG-PrivateBot

Cloudflare Workers + D1 Telegram 双向私聊机器人。当前 alpha.2，未生产验收，请勿直接覆盖线上服务。

## 配置
真实配置仅设置于 Cloudflare Worker 变量及 Secrets，数据库绑定 TG_BOT_DB；仓库仅保留空变量示例和数据库占位符。ENV_BOT_TOKEN、ENV_BOT_SECRET、ENV_ADMIN_UID、ENV_CONTROL_TOKEN、TURNSTILE_SITE_KEY、TURNSTILE_SECRET_KEY、ENV_PUBLIC_URL 均需配置。ENABLE_CAS=true 可选，开启后向 CAS 发送用户 UID。Turnstile 主机名必须与 ENV_PUBLIC_URL 一致；使用 HTTPS Telegram WebApp。

## 迁移
先备份并核对旧库实际结构，再在测试 D1 执行 migrations/0001_legacy.sql 和 0002_security.sql。旧数学验证不会自动获得新版信任。保留原 blocks、msg_map、user_first、fraud 等表。Cron 每日清理过期安全记录。先使用测试机器人和独立测试库验收。

## 管理
引用转发或资料卡回复；/block /unblock /checkblock /trust /untrust /reset /info；/spam 查看拦截记录，/release ID 补发，/discard ID 丢弃，/stats 统计。拦截箱仅保存 Telegram 消息引用，原消息被删除或不可转发时无法补发。

## 安全限制
验证后请重新发送原消息；CAS 可选且故障时继续本地检查；观察期拦截外链及本地诈骗名单；每分钟限流；Webhook 去重采用先占位策略，处理故障可能丢消息，需后续完善可靠投递。旧回调按钮尚未迁移，消息编辑不处理。暂未实现完整内容风控、重复广告识别、图形管理菜单和自动发布。

## 开发
Node 22+：npm test；npm run check。设计参考 [rose-panel-bot](https://github.com/mango0114/rose-panel-bot)，本实现独立编写。
