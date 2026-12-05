# tauapi-fe API 需求文档

本文列出当前 `tauapi-fe` 主应用所需的 **47 个 HTTP 方法与路径组合，涉及 43 个不同路径**，供后端开发人员核对鉴权、请求参数及响应结构。同一方法与路径下的查询参数和鉴权变体合并计数。

## 通用约定

- 请求使用同源相对路径 `/api/...`，浏览器设置 `credentials: 'include'`。有 JSON 请求体时发送 `Content-Type: application/json`。
- 表中的「JWT」表示前端发送 `Authorization: Bearer <access_token>`。「公开」表示前端调用时省略该头。「刷新 Cookie」表示使用登录后由服务端设置、浏览器随同源请求发送的 HttpOnly Cookie。刷新和退出的 `X-Auth-Session` 由前端按当前会话状态附带。
- 表中的「安全证明」表示除 JWT 外，还发送 `X-Security-Proof: <proof_token>`。证明由 `POST /api/verify` 签发，与具体操作绑定。
- 通用成功响应为 JSON 对象 `{"success":true,"data":...}`。表中响应字段默认位于 `data`，标明「顶层」的字段与 `data` 同级。「成功标记」表示前端只检查请求成功。Stripe 报价和支付接口还兼容省略 `success`、使用顶层 `message: "success"` 的成功响应。
- 通用分页 `data` 包含 `page`、`page_size`、`total`、`items`。前端接受 `items: null` 并按空数组处理。VIP 成长记录位于 `data.records`，使用 `items` 和 `total`。
- `:id` 和 `:sid` 为路径参数。`/api/token/` 的末尾斜杠按前端请求原样保留。表中 `—` 表示前端未传参数。
- 侧栏链接被鼠标悬停 80 ms 或获得键盘焦点时，前端提前发送目标页面首屏的 GET 请求，参数与打开页面时相同，30 秒内进入页面不再重复请求。用户最终未进入页面时，这些请求同样会发生。用量合计、仪表板 Token 趋势和活动热力图需要全量扫描，不预取。

## 登录、注册与找回密码（9 个）

| 方法 | 路径 | 鉴权 | 前端请求参数 | 前端使用的响应 |
| --- | --- | --- | --- | --- |
| GET | `/api/user/login/encryption-key` | 公开 | — | `enabled`、`kid`、`public_key` |
| POST | `/api/user/login` | 公开 | 查询 `turnstile`（启用时）。请求体 `username`，以及 `password` 或 `password_encrypted`、`encryption_key_id` | 登录凭据，或验证挑战 `require_verification`、`flow_token`、`methods`、`expires_at` |
| POST | `/api/user/login/verify` | 公开 | 请求体 `flow_token`、`method: "2fa"`、`code` | 登录凭据 |
| POST | `/api/user/auth/refresh` | 刷新 Cookie | 可附带 `X-Auth-Session` | 登录凭据 |
| POST | `/api/user/auth/logout` | 刷新 Cookie，前端有会话时同时发送 JWT | 可附带 `X-Auth-Session` | 成功标记 |
| GET | `/api/verification` | 公开 | 查询 `email`，启用时传 `turnstile` | 成功标记，发送注册验证码 |
| POST | `/api/user/register` | 公开 | 查询 `turnstile`（启用时）。请求体 `username`、`password`，按流程传 `email`、`verification_code`、`aff_code` | 成功标记 |
| GET | `/api/reset_password` | 公开 | 查询 `email`，启用时传 `turnstile` | 成功标记，发送密码重置邮件 |
| POST | `/api/user/reset` | 公开 | 请求体 `email`、`token` | 重置成功后返回的新密码字符串 |

登录凭据包含 `access_token`、`token_type`、`access_expires_at`、`session.sid`、`user`。密码加密配置同时用于登录和 `POST /api/verify` 的密码验证。登录完成后，刷新 Cookie 应支持页面重新加载时恢复会话。退出后，当前会话应失效。

同一浏览器的多个标签页共享刷新 Cookie。前端通过 `BroadcastChannel` 和 Web Locks 同步登录状态，浏览器不支持时各标签页独立运行：

- 登录（含 2FA 验证）、刷新和退出在所有标签页间串行执行，同一时刻最多一个请求使用刷新 Cookie。
- 某个标签页登录后，其他标签页（包括未登录的）立即调用一次刷新接口，不附带 `X-Auth-Session`，改用 Cookie 对应的会话。
- 某个标签页应用轮换凭据后，同一会话的其他标签页在下一次 JWT 请求前先调用刷新接口，附带 `X-Auth-Session`。
- 某个标签页的刷新被拒绝后，其他已登录的标签页各调用一次刷新接口确认会话状态，不附带 `X-Auth-Session`。
- 某个标签页退出后，其他标签页直接清除内存中的会话，不发送请求。

## 个人资料与安全（14 个）

本节接口均发送 JWT。标有「安全证明」的操作还需要 `X-Security-Proof`。

| 方法 | 路径 | 前端请求参数 | 前端使用的响应 |
| --- | --- | --- | --- |
| GET | `/api/user/self` | — | 用户资料，包括 `id`、`username`、`display_name`、`email`、`quota`、`used_quota`、`group`、`vip_level`、`pebble` |
| PUT | `/api/user/self` | 修改显示名传 `display_name`。修改头像传 `pebble`，值为 `null` 时恢复默认。修改密码传 `password`、`original_password` 并附安全证明 | 资料修改读取成功标记。密码修改读取轮换凭据和可选的 `notification_warning` |
| GET | `/api/user/sessions` | — | 会话数组，使用 `sid`、`current`、`login_method`、`ip`、`user_agent`、`created_at`、`last_active_at`、`expires_at` |
| DELETE | `/api/user/sessions/:sid` | 路径参数 `sid` | 成功标记 |
| GET | `/api/verify/methods` | 查询 `scope` | `methods`（条目包含 `method`、`available`、`reason`）及可选的 `password_encryption_enabled` |
| POST | `/api/verify` | 请求体 `scope`、`method`，按方式附密码字段或 `code`。绑定邮箱时附 `context: { provider: "email", email }` | 一次性 `proof_token` |
| POST | `/api/oauth/email/bind/start` | 请求体 `email`，附安全证明 | 邮箱绑定流程信息 |
| POST | `/api/oauth/email/bind/resend` | 请求体 `flow_token` | 邮箱绑定流程信息 |
| POST | `/api/oauth/email/bind` | 请求体 `flow_token`、`new_code`、`old_code`，无需旧邮箱验证码时传空字符串 | 成功标记 |
| GET | `/api/user/2fa/status` | — | `enabled`、`locked`、`backup_codes_remaining` |
| POST | `/api/user/2fa/setup` | 安全证明 | `secret`、`qr_code_data`、`backup_codes`、`flow_token`、`expires_at` |
| POST | `/api/user/2fa/enable` | 请求体 `flow_token`、`code` | 轮换凭据 |
| POST | `/api/user/2fa/disable` | 安全证明 | 轮换凭据 |
| POST | `/api/user/2fa/backup_codes` | 安全证明 | `backup_codes` 和轮换凭据 |

- 前端使用的 `scope` 为 `account.password.change`、`account.binding.bind`、`2fa.setup`、`2fa.disable`、`2fa.backup_codes.regenerate`。安全验证提交的 `method` 为 `password` 或 `2fa`。
- 邮箱绑定流程信息包含 `flow_token`、`email`，可附带 `current_email`、`old_email_required`、`expires_at`、`resend_at`、`notification_warning`。
- 轮换凭据包含 `access_token`、`token_type`、`access_expires_at`、`session.sid`。前端无法应用轮换凭据时调用刷新接口。头像对象使用 `trait`、`eyes`、`palette`、`blush`。

## API Key（6 个）

本节接口均发送 JWT。

| 方法 | 路径 | 前端请求参数 | 前端使用的响应 |
| --- | --- | --- | --- |
| GET | `/api/token/` | 查询 `p`、`page_size` | 分页 Key 列表，含 `id`、`name`、`status`、额度、分组和遮罩预览 |
| GET | `/api/token/:id` | 路径参数 `id` | Key 详情，包含编辑表单使用的配置 |
| POST | `/api/token/` | 请求体为 Key 配置 | 成功标记 |
| PUT | `/api/token/` | 更新配置时传 `id` 和 Key 配置。切换状态时查询传 `status_only=true`，请求体传 `id`、`status`（`1` 启用，`2` 停用） | 成功标记 |
| DELETE | `/api/token/:id` | 路径参数 `id` | 成功标记 |
| POST | `/api/token/:id/key` | 路径参数 `id`，由用户查看或复制动作触发 | `key`（完整密钥） |

Key 配置包含 `name`、`expired_time`、`remain_quota`、`unlimited_quota`、`model_limits_enabled`、`model_limits`、`group`，可附带 `allow_ips`、`cross_group_retry`、`allow_user_quota_query`、`auto_groups`。`expired_time: -1` 表示永不过期。

## 站点与模型（5 个）

| 方法 | 路径 | 鉴权 | 前端请求参数 | 前端使用的响应 |
| --- | --- | --- | --- | --- |
| GET | `/api/status` | 公开 | — | 站点公告、`quota_per_unit`、注册和登录开关、`turnstile_check`、`turnstile_site_key`、日志区间限制、VIP 等级和 Stripe 单价等 |
| GET | `/api/pricing` | JWT 和公开各请求一次 | — | JWT 请求读取 `data` 的模型定价，以及顶层 `vendors`、`group_ratio`、`usable_group`、`supported_endpoint`。匿名请求读取基础 `group_ratio` |
| GET | `/api/perf-metrics/summary` | JWT | 查询 `hours=24` | `summary`、`models`、`window_start`、`window_end`。指标包括 `success_rate`、`avg_latency_ms`、`avg_tps` |
| GET | `/api/user/models` | JWT | 当前页面省略查询参数。请求封装支持可选 `group` | 可用模型名称数组 |
| GET | `/api/user/self/groups` | JWT | — | 按组名索引的对象，组内包含 `desc`、`ratio` |

匿名定价请求用于读取基础分组倍率。该请求失败时，前端仍可用 JWT 请求返回的目录展示定价。

## 用量与活动（3 个）

本节接口均发送 JWT。

| 方法 | 路径 | 前端请求参数 | 前端使用的响应 |
| --- | --- | --- | --- |
| GET | `/api/log/self` | 查询 `p`、`page_size`、`type`、`start_timestamp`、`end_timestamp`、`model_name`、`token_name`。公共筛选封装还支持 `group` | 分页日志，包括 `created_at`、`type`、`model_name`、`token_name`、`quota`、`prompt_tokens`、`completion_tokens`、`request_id` 和 JSON 字符串 `other` |
| GET | `/api/log/self/stat` | 同一筛选参数，省略 `p`、`page_size` | `quota`、`rpm`、`tpm` |
| GET | `/api/data/self` | 查询 `start_timestamp`、`end_timestamp` | 聚合记录数组，前端读取 `created_at`、`token_used` 来生成活动热力图 |

时间筛选值为 Unix 秒。用量页和钱包页以当前分钟的最后一秒作为「现在」计算时间区间，`end_timestamp` 可能比服务器当前时间晚最多 59 秒，后端应正常查询，不应拒绝。用量合计和仪表板的 Token 趋势通过分页读取 `/api/log/self` 在前端汇总。活动热力图按 `/api/status` 的 `log_max_range_days` 分段请求 `/api/data/self`。

## 钱包、充值与 VIP（6 个）

本节接口均发送 JWT。

| 方法 | 路径 | 前端请求参数 | 前端使用的响应 |
| --- | --- | --- | --- |
| GET | `/api/user/topup/info` | — | `topup_link`、`enable_stripe_topup`、`stripe_min_topup`、`amount_options`、`stripe_service_fee` |
| POST | `/api/user/stripe/amount` | 请求体 `amount`（充值数量） | `data` 为两位小数的实付总额字符串，另读取顶层 `subtotal`、`service_fee`、`currency` |
| POST | `/api/user/stripe/pay` | 请求体 `amount`、`payment_method: "stripe"` | `pay_link`（HTTPS Stripe Checkout 链接） |
| GET | `/api/user/topup/self` | 固定查询 `p=1&page_size=10` | 分页订单，读取 `id`、`money`、`payment_provider`、`payment_method`、`create_time`、`status` |
| POST | `/api/user/topup` | 请求体 `key`（兑换码） | 到账额度，数值类型 |
| GET | `/api/user/self/growth` | 查询 `p`、`page_size` | `window_days`、`amount`、`level`、`next`、`records.items`、`records.total` |

`stripe_service_fee` 可为 `null`，启用时包含 `enabled`、`amount`、`currency`、`waiver_amount`、`waiver_inclusive`。其中 `waiver_amount` 与报价请求的 `amount` 使用同一充值数量单位。支付页面以报价返回的总额为准。

## 邀请与返利（4 个）

本节接口均发送 JWT。

| 方法 | 路径 | 前端请求参数 | 前端使用的响应 |
| --- | --- | --- | --- |
| GET | `/api/user/referral/permissions` | — | `invitation_enabled`、`rebate_enabled`、`rate_bps` |
| GET | `/api/user/aff` | — | 邀请码字符串 |
| GET | `/api/user/referral/invitees` | 查询 `p`、`page_size` | 分页受邀用户，读取 `id`、`username`、`email`（脱敏） |
| GET | `/api/user/referral/rebates` | 查询 `p`、`page_size` | 分页返利记录，读取 `record_type`、`paid_amount`、`paid_currency`、`rate_bps`、`rebate_quota`、`created_at`、`credited_at` 等 |

`rate_bps` 使用基点，`750` 表示 `7.5%`。返利记录类型为 `invitation_reward` 或 `topup_rebate`。前端读取分页记录后在本地按类型筛选。
