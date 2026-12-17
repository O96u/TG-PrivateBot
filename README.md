# TG-PrivateBot

全新 Cloudflare Workers + D1 双向聊天机器人，beta.1 开发版。无需旧代码或旧数据表。使用空白测试 D1 执行 migrations/0001_initial.sql；不要覆盖旧库。绑定名 TG_BOT_DB，真实配置只放 Cloudflare Secrets/变量。配置项见 .dev.vars.example（全部为空）。ENABLE_CAS=true 会向外部 CAS 发送访客 UID，默认关闭。

## 开发与部署
Node 22+，npm install、npm test、npm run build。复制 wrangler.example.toml 到本地 wrangler.local.toml 并填写真实 D1 配置；该文件被 gitignore 忽略。启用每分钟 Cron，设置 HTTPS ENV_PUBLIC_URL 与 Turnstile 主机名。使用测试 Bot 进行验收后再部署。POST /registerWebhook 需要 Authorization: Bearer 管理密钥。

## 管理
/start、/settings 打开管理菜单；引用用户消息回复，/block /unblock /trust /untrust /reset /info；/spam、/release ID、/discard ID、/delivery、/stats。

## 安全与可靠性边界
Telegram 签名绑定和 Turnstile 双重校验，D1 原子尝试及一次性 nonce，观察期、内容规则与跨用户重复广告检测，编辑风险复查。Webhook 持久化队列并在 Cron 补偿；明确的 429 有限重试；网络结果不确定、租约过期的任务进入人工 review，不声称 exactly-once。拦截箱保存文本摘要和 Telegram 原消息引用，不能保证被删除的媒体可恢复。编辑撤回受 Telegram 权限及时间限制。管理菜单支持 CAS/观察期切换，验证不能关闭。未完成真实 D1/Telegram/Turnstile 联调，不是生产正式版。

设计参考 [rose-panel-bot](https://github.com/mango0114/rose-panel-bot)，独立实现。
