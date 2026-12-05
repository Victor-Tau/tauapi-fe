# new-api 后端修改需求：Stripe 充值服务费与报价接口

> 提出方：前端（tauapi-fe）钱包页「余额充值」卡片改版
> 涉及后端：`new-api`（当前提交 `ad773821e`）
> 涉及文件：`controller/topup.go`、`controller/topup_stripe.go`、`controller/misc.go`、`setting/payment_stripe.go`

## 背景

前端改版后的充值流程：

1. **充值卡片**：用户选择金额（¥10 / ¥20 / ¥50 / ¥100 / 自定义），卡片上需要实时提示「小额服务费」以及「再充 ¥X 免收」。
2. **确认弹窗**：用户点「去支付」后，调用 `POST /api/user/stripe/amount` 获取报价，以收据形式展示：
   - 充值金额（港币）
   - 小额服务费（港币，或「免收」）
   - 应付金额（港币）
   - 汇率说明：「以港币支付 · ¥1 ≈ HK$1.18」
3. 用户确认后调用 `POST /api/user/stripe/pay` 跳转 Stripe Checkout。

后端已经实现了小额服务费的计算（`stripeSmallTopUpFee`），后台也已经配置了服务费金额和免收门槛（`StripeSmallTopUpFeeSettings`）。但目前**前端拿不到这些配置**，报价接口的返回也和实际扣款存在不一致，具体见下文。

---

## 需求一：`GET /api/user/topup/info` 返回小额服务费配置（必需）

### 现状

`StripeSmallTopUpFeeSettings`（`amount`、`waiver_cny`）只在 `stripeSmallTopUpFee()` 内部使用，没有任何面向用户的接口返回它。报价接口只在**收取服务费时**才在响应里带 `service_fee`。

因此前端：

- 无法在充值卡片上提示「再充 ¥X 免收」，也无法在打开弹窗前预估服务费；
- 报价里没有 `service_fee` 时，分不清是「超过免收门槛」还是「服务费功能未启用」。

### 需要的修改

在 `controller/topup.go` 的 `GetTopUpInfo` 返回的 `data` 中增加一个对象字段 `stripe_service_fee`（仅当 `isStripeTopUpEnabled()` 为 true 时返回，否则返回 `null`）：

```jsonc
{
  "success": true,
  "data": {
    "enable_stripe_topup": true,
    "stripe_min_topup": 1,
    // ……现有字段保持不变……

    "stripe_service_fee": {
      "enabled": true,        // amount > 0 时为 true；为 false 时前端不展示服务费行
      "amount": "2.00",       // 服务费金额，字符串，保留货币精度（与 Stripe 计费币种一致）
      "currency": "HKD",      // 服务费币种 = 后台 StripePriceId 对应 Price 的币种，大写
      "waiver_amount": 50     // 免收门槛，单位与 /api/user/stripe/amount 请求里的 amount 相同（见下）
    }
  }
}
```

### 字段说明

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `enabled` | boolean | `settings.Amount > 0`。 |
| `amount` | string | `settings.Amount`，用字符串避免浮点误差，与报价接口 `service_fee` 的格式一致。 |
| `currency` | string | Stripe Price 的币种（`price.Currency` 转大写）。建议把 `price.Get(StripePriceId)` 的结果做内存缓存（例如 10 分钟，或在后台修改 `StripePriceId` 时失效），避免每次请求 `topup/info` 都调用 Stripe API。 |
| `waiver_amount` | number | **换算成「充值数量」单位**的免收门槛，即前端请求 `/api/user/stripe/amount` 时传的 `amount` 的单位。换算方式必须与 `stripeSmallTopUpFee()` 一致：`waiver_cny / USDExchangeRate`，当 `QuotaDisplayType == TOKENS` 时再乘以 `QuotaPerUnit`。当前线上 `usd_exchange_rate = 1`、展示类型为 CNY，所以 `waiver_amount` 等于 `waiver_cny`（50）。 |

> 建议把换算逻辑抽成一个公共函数，让 `GetTopUpInfo` 和 `stripeSmallTopUpFee()` 共用，避免两边规则跑偏。

### 前端如何使用

- 卡片上，当 `amount` 达不到免收门槛时，提示「小额服务费 HK$2.00 · 再充 ¥(waiver_amount − amount) 免收」。
- 弹窗里最终金额仍然**以报价接口为准**，`topup/info` 只用于提前展示和提示。

---

## 需求二：确认免收门槛的边界（需要产品确认）

### 现状

```go
// controller/topup_stripe.go  stripeSmallTopUpFee()
if principal.GreaterThan(waiver) {
    return decimal.Zero, nil   // 免收
}
return settings.Amount, nil    // 收费
```

也就是说只有**严格大于**门槛才免收：`waiver_cny = 50` 时，**充值 ¥50 仍然收服务费**，充值 ¥51 才免收。

前端设计稿的文案是「满 ¥50 免收」（即 ≥ 50 免收）。

### 需要的修改（二选一，请与产品确认）

- **A（推荐）**：改为 `principal.GreaterThanOrEqual(waiver)`，即「满 X 免收」。
- **B**：保持现状，并告知前端，前端把文案改为「超过 ¥50 免收」，「再充」的计算也相应改为 `waiver_amount − amount + 1`。

无论选哪一个，都请在 `topup/info` 的 `stripe_service_fee` 里体现出来。可以加一个字段 `"waiver_inclusive": true`，也可以在接口文档里写明，确保前端提示和后端计费一致。

---

## 需求三：报价接口与 Checkout 实际扣款保持一致（必需）

### 现状

`StripeAdaptor.RequestAmount`（报价）里有两套计算方式：

| 情况 | 报价算法 | 实际 Checkout 扣款（`genStripeLink → stripeTopUpCheckoutItems`） |
| --- | --- | --- |
| 收服务费 | `stripeTopUpCheckoutItems()`：用 **Stripe Price 对象**的单价 × 数量（VIP 乘以分组倍率）+ 服务费 | 同左 ✅ |
| 不收服务费 | `getStripePayMoney()`：`amount × setting.StripeUnitPrice × topupGroupRatio × AmountDiscount` | Stripe Price 单价 × 数量（VIP 乘以分组倍率） ❌ |

不收服务费时，报价和实际扣款在三个地方不一致：

1. **单价来源不同**：报价用后台配置的 `StripeUnitPrice`（目前线上为 **1.19**），实际扣款用 Stripe Price 对象的单价（**1.18**）。比如充值 ¥100，弹窗显示 HK$119.00，Checkout 实际收 HK$118.00。
2. **金额折扣 `AmountDiscount`**：报价时会打折，但 `stripeTopUpCheckoutItems()` 根本不使用 `AmountDiscount`，所以实际扣款没有折扣。
3. **非 VIP 的自定义分组倍率**：报价乘以 `topupGroupRatio`，但 `RequestPay` 里非 VIP 用户的 `checkoutRatio = 1`（倍率体现在到账额度 `stripeWalletAmount` 上，而不是价格上），所以报价会偏高或偏低。

### 需要的修改

1. `RequestAmount` **不论是否收服务费，都统一调用 `stripeTopUpCheckoutItems()` 计算总价**，并使用和 `RequestPay` 完全一样的 `checkoutRatio` 规则（`VIPLevel == nil` 时取 1）。这样报价就是 Checkout 的实际扣款。
   - 为此 `stripeTopUpCheckoutItems()` 在 `ratio == 1 && fee.IsZero()` 时也需要返回 `subtotal` 和 `currency`（目前这个分支直接返回 `decimal.Zero, ""`），所以需要读取 Price 对象（建议复用需求一里的缓存）。
2. 关于 `AmountDiscount`：要么在 Checkout 里同样应用折扣（例如用 `PriceData` 生成折后单价，或使用 Stripe Coupon），要么在 Stripe 渠道的报价里也去掉折扣。**请与产品确认 Stripe 渠道是否参与金额折扣**，两边保持一致即可。
3. `getStripePayMoney()` 修改后如果没有其他调用方，可以删除。

### 报价接口的返回格式（请固定为以下结构）

`POST /api/user/stripe/amount`，请求体 `{ "amount": 10 }`。

**不论是否收服务费**，都返回完整字段：

```jsonc
// 收服务费（amount = 10，单价 HK$1.18，服务费 HK$2.00）
{
  "message": "success",
  "data": "13.80",          // 应付总额（含服务费），字符串，2 位小数，即 Checkout 实际扣款
  "subtotal": "11.80",      // 新增：不含服务费的充值金额
  "service_fee": "2.00",    // 服务费；不收费时为 "0.00"（目前是不返回这个字段）
  "currency": "HKD"         // 币种，大写；不收费时也要返回（目前不返回）
}

// 不收服务费（amount = 100）
{
  "message": "success",
  "data": "118.00",
  "subtotal": "118.00",
  "service_fee": "0.00",
  "currency": "HKD"
}
```

约束：

- `data = subtotal + service_fee`，三者都是字符串，小数位数等于 `stripeChargeScale(currency)`（HKD 为 2 位）。前端用正则 `^\d+\.\d{2}$` 校验 `data`。
- 前端现在已经兼容 `service_fee` / `currency` 缺失的情况（分别按 `0` 和 `HKD` 处理），所以这项修改**向后兼容**，后端可以先上线。
- 错误响应保持现状（`message: "error"`、`data: "<错误信息>"`），前端已经做了特殊处理，请不要改动。

---

## 需求四：`/api/status` 的 `stripe_unit_price` 与 Stripe Price 保持一致（必需）

### 现状

`controller/misc.go` 返回的 `stripe_unit_price` 取自后台配置 `setting.StripeUnitPrice`，线上为 **1.19**。而 Stripe Price 对象的单价是 **HK$1.18**。前端用这个字段展示汇率「¥1 ≈ HK$1.18」。

### 需要的修改（二选一）

- **A（最简单，可以马上做）**：在后台把 `StripeUnitPrice` 改为 `1.18`。缺点是以后修改 Stripe 价格时需要手动同步。
- **B（推荐）**：`stripe_unit_price` 直接取自 Stripe Price 对象：`unit_amount_decimal`（或 `unit_amount`）除以 `10^stripeChargeScale(currency)`，使用需求一里的缓存。同时增加 `stripe_currency` 字段（例如 `"HKD"`），这样前端不用默认币种是港币。

完成需求三之后，`StripeUnitPrice` 只用于展示，不再参与计费。

---

## 验收用例

假设后台配置：服务费 `amount = 2`、`waiver_cny = 50`，`usd_exchange_rate = 1`，展示类型 CNY，Stripe Price 为 HK$1.18 / 单位，普通用户（无 VIP、默认分组），并且按需求二选了方案 A（满 50 免收）。

| 请求 amount | `topup/info` 前端提示 | 报价 `data` | `subtotal` | `service_fee` | Checkout 实际扣款 |
| --- | --- | --- | --- | --- | --- |
| 10 | 再充 ¥40 免收 | `13.80` | `11.80` | `2.00` | HK$13.80 |
| 49 | 再充 ¥1 免收 | `59.82` | `57.82` | `2.00` | HK$59.82 |
| 50 | 免收 | `59.00` | `59.00` | `0.00` | HK$59.00 |
| 100 | 免收 | `118.00` | `118.00` | `0.00` | HK$118.00 |

另外请验证：

- VIP 用户（有分组倍率）：报价 `data` 等于 Checkout 实际扣款。
- 非 VIP 的自定义分组用户：报价 `data` 等于 Checkout 实际扣款，并且到账额度按 `stripeWalletAmount` 计算。
- 服务费配置 `amount = 0`：`topup/info` 返回 `enabled: false`，报价 `service_fee` 为 `"0.00"`。
- `GET /api/status` 返回 `stripe_unit_price = 1.18`。

---

## 优先级

| 需求 | 优先级 | 不做的影响 |
| --- | --- | --- |
| 三、报价与扣款一致 | **P0** | 弹窗显示的应付金额与用户实际被扣金额不一致（资金展示错误）。 |
| 四、`stripe_unit_price` 一致 | **P0**（方案 A 可以马上做） | 汇率展示为 1.19，与实际 1.18 不符。 |
| 二、免收门槛边界 | **P1** | 「满 ¥50 免收」的文案和实际计费不符（¥50 仍然收费）。 |
| 一、`topup/info` 返回服务费配置 | **P1** | 卡片上无法提示服务费和「再充 ¥X 免收」，只能在弹窗里看到。 |

后端完成需求一以后，请通知前端，前端会在充值卡片上加上服务费提示。
