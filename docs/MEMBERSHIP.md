# 会员、优惠码和支付

LernSelf 保留现有 FastAPI 账号体系，不引入 Open SaaS 的 Wasp 运行时。会员状态由服务器维护，支付由 Stripe Checkout 和签名 Webhook 维护。

## 两种状态

- `free`：默认状态，核心课程、练习和单词功能可用。
- `premium`：`promo_until` 或 `paid_until` 仍在未来时有效。优惠码默认给 365 天；Stripe 订阅由 Webhook 更新周期截止时间。

会员状态接口是 `/api/family/membership`。目前会员状态和支付页面已经接入，具体哪些 AI 功能需要会员由产品定价决策控制，代码没有偷偷关闭现有学习功能。

## 生成德国推广优惠码

在服务器容器内运行：

```bash
docker compose exec lernself python -m lernself promo-code 20 30 1
```

参数依次是：数量、优惠码有效期天数（`0` 表示不设过期时间）、每个代码最多兑换次数。命令只输出新代码；代码只保存在服务器数据库中，不写入 Git。

代码格式类似 `LS-40C5122436`。兑换后每个家庭获得 365 天会员权益，同一家庭重复提交同一代码会返回当前状态，不能重复延长时间；代码达到最大兑换次数后失效。

## Stripe 测试模式

在 Stripe Dashboard 的 Test mode 创建 recurring Price，然后配置：

```dotenv
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRICE_ID=price_...
STRIPE_SUCCESS_URL=https://learn.example.de/
STRIPE_CANCEL_URL=https://learn.example.de/
MEMBERSHIP_PRICE_LABEL=例如 6,99 € / Monat
```

Stripe Webhook 需要发送到：

```text
https://learn.example.de/api/billing/webhook
```

至少订阅这些事件：

- `checkout.session.completed`
- `customer.subscription.created`
- `customer.subscription.updated`
- `customer.subscription.deleted`

支付密钥只放服务器 `deploy/.env`。未配置 Stripe 时，优惠码仍然可用，支付按钮显示明确的未配置提示，不会伪造成功订单。


## Rabattcodes mit Stripe (empfohlen)

Stripe prüft alle Regeln selbst (Anzahl Einlösungen, Ablauf, nur Erstkäufer, Dauer). Im Checkout ist das Feld für Rabattcodes eingeschaltet (`allow_promotion_codes`). Kunden geben den Code beim Bezahlen ein.

Codes anlegen (auf dem Server, mit `STRIPE_SECRET_KEY`):

```bash
# 5 Codes, 20 % für die ersten 3 Monate, je Code 1 Einlösung, 30 Tage gültig, nur Erstkäufer
docker compose exec lernself python -m lernself stripe-promo --percent 20 --months 3 --count 5 --max 1 --days 30 --first-time
# 100 % einmalig (z. B. Presse), ein bestimmter Code
docker compose exec lernself python -m lernself stripe-promo --percent 100 --code PRESSE2026 --max 10
```

Regeln und Grenzen laut Stripe: [Coupons und Promotion Codes](https://docs.stripe.com/billing/subscriptions/coupons).
- Der Mindestbetrag gilt nur für die erste Zahlung.
- Ein Code ist nach Ablauf oder letzter Einlösung dauerhaft inaktiv.
- Bei `forever` behält der Kunde den Rabatt auch nach Ablauf des Codes.

Der alte eigene Code (`promo-code`, Eingabefeld "Code einlösen") bleibt vorerst für Freitage ohne Zahlung. Er ist veraltet und wird nicht erweitert. Neue Aktionen laufen über Stripe.

## Stripe einrichten

1. Produkt mit wiederkehrendem Preis anlegen, `STRIPE_PRICE_ID` setzen.
2. Webhook-Endpunkt `https://<PUBLIC_URL>/api/billing/webhook` mit diesen Ereignissen: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`. Signaturgeheimnis in `STRIPE_WEBHOOK_SECRET`.
3. Kundenportal (Einstellungen, Billing, Customer portal) aktivieren: Kündigen, Zahlungsart ändern, Rechnungen. Das Portal ist die Kündigungsmöglichkeit nach § 312k BGB (zusätzlich ein "Verträge hier kündigen"-Hinweis in der App, siehe Checkliste 10.3).
4. Smart Retries und E-Mails bei fehlgeschlagener Zahlung in Stripe (Billing, Revenue recovery) einschalten.
5. Stripe Tax und Rechnungen einschalten, Preise inklusive Steuer.

## Zahlungsstatus (Regeln in `lernself/billing_rules.py`)

- `active`, `trialing`: Zugang bis zum Periodenende.
- `past_due`: Zugang noch 7 Tage nach Periodenende (Schonfrist, Stripe bucht erneut ab). In der App erscheint ein Hinweis.
- `canceled`, `unpaid`, `incomplete*`, `paused`: kein Zugang.
- Das Periodenende steht in der aktuellen Stripe-API an den Abo-Positionen (`items.data[].current_period_end`). Ältere Versionen liefern es am Abo. Beides wird gelesen. Frühere Versionen dieser Anwendung lasen nur das alte Feld, dann wäre kein Zugang freigeschaltet worden.
- Jedes Ereignis wird nur einmal verarbeitet (Tabelle `payment_events`).

## App Store und Google Play (RevenueCat)

1. In RevenueCat ein Entitlement `premium` und die Produkte aus beiden Stores anlegen.
2. In der App RevenueCat mit der Familien-ID als App-User-ID konfigurieren.
3. Webhook `https://<PUBLIC_URL>/api/billing/revenuecat`, Autorisierungsheader-Wert in `REVENUECAT_WEBHOOK_AUTH` (in RevenueCat unter Integrationen, Webhooks eintragen; vor dem Start in der aktuellen RevenueCat-Dokumentation prüfen).
4. Ereignisse: Kauf, Verlängerung, Ablauf, Abrechnungsproblem. Eine Kündigung lässt den Zugang bis zum Ablauf bestehen.
5. Käufe über die Stores nutzen Apple Offer Codes und Google-Promocodes. Das Stripe-Feld gilt nur im Web.

Die Anbindung des RevenueCat-SDK in der Capacitor-App ist noch offen (braucht Store-Konten und Produkte). Der Server ist vorbereitet und getestet.
