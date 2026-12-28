// ══════════════════════════════════════════════════════
// EcomModa — Order Cancel Tool Worker
// TOOL_VERSION: v2.17.0  (كان v2.0.0 مسوّدة · المنشور على كلاودفلير كان v1.0.3)
// skills: worker-builder v4.6.1 · html-builder v6.0.0 · constants v6.5.0 ·
//         shopify-graphql-helper v3.4.0 · order-lifecycle v1.17.0 — 28-12-2026
////
// CHANGELOG v2.17.0:  (28-12-2026 — مطابقة ecommoda-worker-builder v4.6.1)
//   ⚠️ صفر تعديل في منطق الإلغاء (lookup_order · cancel_order) — مراقبة وحراسة بس.
//   🔴 [إصلاح] getLogs: `ORDER BY timestamp DESC` الحرفي → `orderByClause(sortBy, sortDir)`
//       بقايمة بيضاء + كاسر تعادل `id`. من غير باراميترات = `timestamp DESC, id DESC`
//       (نفس ترتيب النهارده). get_logs بيقبل `sortBy`/`sortDir` اختياري — أي قيمة برّه
//       القايمة بترجع للافتراضي من غير خطأ. التصدير والعدّ ماتغيّروش.
//   🔴 [إصلاح] get_logs: `limit`/`offset` بـ parseInt + Number.isFinite + clamp
//       (limit 1..100 · offset ≥ 0) — كان `limit=-1` بيوصل لـ D1 كـ `LIMIT -1` = كل الصفوف.
//   🟡 [حارس] WORKER_SECRET الغايب → 500 `step:'env'` قبل فحص الـ Bearer (Step 8).
//   🟡 [تحسين] getAccessToken: retry/backoff بـ OAUTH_MAX_ATTEMPTS = 3 (⑯ ②).
//   🟡 [قياس] shopifyGQL بتلتقط `extensions.cost` (actualQueryCost + throttleStatus — ⑮)،
//       و`diag` بقى فيه `checks[]` (إضافة — المفاتيح القديمة زي ما هي): سطر التطبيق
//       وسطر الـ API version (المطلوب · الفعلي) من `diagShopifyApp` + سطرين معلومة للتكلفة.
//   ⚪ check-log-values.mjs → v3.2.
//
// CHANGELOG v2.16.0:  (27-12-2026)
//   🟡 [تغيير] Shopify Admin API `2026-01` → `2026-10` (`API_VERSION`) —
//       ecommoda-constants v6.5.0 §1. كل مستندات الـ GraphQL اتفحصت على schema
//       2026-10 (probe) — الإصلاحات المطلوبة نزلت قبلها في v2.15.0.
//
// CHANGELOG v2.15.0:  (27-12-2026 — تحضير Admin API 2026-10، لسه شغّال على 2026-01)
//   🟡 [تنظيف] `orderCancel` كانت بتطلب `userErrors` جنب `orderCancelUserErrors` —
//       الحقل ده **deprecated** في `OrderCancelPayload` على 2026-10 (لسه موجود — اتأكد
//       من الـ schema 27-12-2026، والـ Shopify MCP بيرفض أي استعلام فيه). اتشال من
//       الميوتيشن، والأخطاء بتتقرا من `orderCancelUserErrors` بس (موجودة على 2026-01).
//   🔴 [إصلاح] gate حالة الشحن (shopify-graphql-helper §1B-هـ): `UNFULFILLED` **أو**
//       `FULFILLMENT_NOT_REQUIRED` بشرط `fulfillmentsCount === 0`. على 2026-10 الأوردر
//       المفتوح اللي اتشالت كل بنوده بـ orderEdit (حالة `VOIDED` بتاعة v2.12.0) بيرجّع
//       FNR وكان هيترفض. الملغي فعلاً بيترفض بـ `cancelledAt` قبل الفحص زي ما هو.
//       `canCancelByFulfillment()` بقت المصدر الوحيد (mapOrderNode + handleCancelOrder)،
//       ورسالة الرفض بتتبني من الـ Set (`allowedFulfillmentStatusText()`)، و
//       `FULFILLMENT_STATUS_AR` فيها `FULFILLMENT_NOT_REQUIRED: "لا يتطلب شحن"`.
//   🟡 [إصلاح] مهلة التحقق بعد الإلغاء ≈٦ → ≈١٢ ثانية (`VERIFY_DELAYS_MS`): على 2026-10
//       `cancelledAt` بيتسجّل بعد ~٦–١٠ ثواني، فالسقف القديم كان هيقلب إلغاء ناجح لأصفر.
//   🟡 [جديد] `explainCancelRejection()` — رسالة عربي واضحة لرفض شوبيفاي
//       «outstanding fulfillments» و«Cannot cancel an order that has returns»
//       (الرسالة الأصلية بتفضل في الآخر). مفيش retry في الحالتين.
//
// CHANGELOG v2.14.0:
//   🟡 [إصلاح] صف `metafields_change` بتاع الأداة بقى بنفس شكل `order_status`
//       وباقي الكتّاب: `extra.sourceTool = 'order_cancel'` + `metafieldKey` +
//       `newValue` + `workerTimestamp` في أول مستوى. قبل كده الصف كان من غير
//       `sourceTool`، فقاعدة 9 (order-lifecycle) كانت بتعدّيه كأنه صف Flow
//       وبتعد الإلغاء الواحد مرتين (3,985 صف 01-09 → 14-12-2026).
//       `source` و`orderGid` و`reasonLabel` و`metafield{}` فضلوا زي ما هم
//       (توافق رجوعي)، و`employee` و`value_before`/`value_after` ما اتغيّروش.
//       الصفوف القديمة بتتصحّح بـ UPDATE واحد — `fix-order-cancel-sourcetool.sql`.
//
// CHANGELOG v2.13.1:
//   🟢 [مراقبة] استبدال `check-log-values.mjs` بالنسخة المصلَّحة (v3.1) —
//       بتمسك object shorthand (`{ tool, type }`) و`['type']:` محسوب و
//       `const type = …` محلي، مش بس `type:` بنقطتين. الفحص على الكود
//       الحالي رجّع نضيف: الخمس قيم (`login`/`logout`/`cancel`/`cancel_failed`/
//       `update`) كلها بمفتاح `type:` صريح أصلاً — صفر shorthand، صفر قيم
//       ديناميكية. `log-values.json` اتحدّث بحقل `tool: "metafields_change"`
//       على `update` (كانت بتتكتب تحته فعليًا زي ما موثّق في CLAUDE.md، بس
//       من غير الحقل — تصحيح توثيقي بلا أثر على الفحص).
//   🟢 [مراقبة] تنفيذ الطبقة ٥ — الحارس الديناميكي وقت التشغيل
//       (`ecommoda-worker-builder` Step 7-ج): `LOG_REGISTRY` (§LOG-REG) +
//       `noteUnregisteredLogValues` + UPSERT في `log_value_alerts`
//       (الجدول مشترك، مفيش CREATE) داخل `writeLog` نفسها. مفيش رفض كتابة
//       أبدًا — قيمة غير مسجّلة بتتكتب عادي + `extra._unregistered = true`.
//       الأداة عندها Anchor واحد بس (`writeLog` — لا `writeLogsBatch` ولا
//       أنكور تاني في الملف)، فالحارس اتحط فيه بس.
//
// CHANGELOG v2.13.0:
//   🟡 [تغيير] `WhatsApp-Confirmed` بقت حالة S1 **مسموح الإلغاء منها** — قرار
//       أحمد 15-09-2026. `ALLOWED_MANUAL_STATUS` بقت
//       `New Order · WhatsApp-Confirmed · WhatsApp-CANCELLED · Confirmed ·
//       Pending Edit · Ready`.
//       السبب: الحالة دي (order-lifecycle §الحالات بند ٣) معناها إن **أتمتة
//       الواتساب** أكّدت الأوردر مبدئيًا، وخدمة العملاء لازم تراجع العنوان
//       والتليفون قبل ما تحوّلها لـ `Confirmed` — لسه مش تأكيد نهائي. الانتقال
//       `WhatsApp-Confirmed → Cancelled` كان **شرعي أصلاً** في
//       `CAN_TRANSITION_TO_CANCELLED` (order-lifecycle §جدول الانتقالات:
//       `WhatsApp-Confirmed` → `Confirmed` · `Cancelled`)، فالرفض كان في بوابة
//       الأداة بس مش في دورة حياة الأوردر — نفس فجوة "أوردر ملغي ≠ اتلغى بالأداة
//       دي" الموثّقة في CLAUDE.md كانت بتتكرر مع الحالة دي كمان.
//   ⚪ [قرار] الحالة **ما اتضافتش** لـ `WAREHOUSE_ACK_STATUSES` — نفس معاملة
//       `WhatsApp-CANCELLED`. الأوردر في `WhatsApp-Confirmed` **لسه ما اتأكدش
//       أصلاً** (بتيجي قبل `Confirmed`)، يعني ما اتطبعش وما اتجهّزش وما وصلش
//       للمخزن — فمفيش حد يتبلّغ. أي تغيير في القرار ده لازم يبقى صريح ومكتوب،
//       مش تعديل صامت.
//
// CHANGELOG v2.12.0:
//   🟡 [تغيير] `VOIDED` بقت حالة دفع **مسموح الإلغاء منها** — قرار أحمد
//       10-09-2026. `ALLOWED_FINANCIAL_STATUS` بقت `PENDING · VOIDED`.
//       السبب: تعديل الأوردر (Order Edit) اللي بيشيل كل الأصناف — أو بيودّي
//       الإجمالي لصفر — بيخلّي شوبيفاي **تـ void الـ transaction بتاعة الـ COD
//       تلقائيًا**، فحالة الدفع بتبقى `VOIDED` والأوردر **لسه حي** (`cancelledAt
//       = null`). ده بالظبط اللي بيحصل في `Pending Edit` لما العميل يرفض
//       التعديل: الحالة مسموح الإلغاء منها من v2.10.0، بس بوابة حالة الدفع
//       كانت لسه بترفض — فالموظف بيروح يلغي من داشبورد شوبيفاي والإلغاء
//       **مالوش صف في D1** (نفس فجوة "أوردر ملغي ≠ اتلغى بالأداة دي").
//       ⚠️ مفيش خطر فلوس: `VOIDED` معناها الـ authorization **اتلغت**، مش
//       اتحصّلت — والـ void والـ capture متنافيين على نفس الـ transaction.
//       متأكَّد على `#53640` (10-09-2026): `SALE/PENDING` + `VOID/SUCCESS`،
//       و`totalOutstanding = 0` و`totalRefunded = 0`. فـ
//       `originalPaymentMethodsRefund: false` فاضلة صح زي ما هي.
//       ✅ وشوبيفاي نفسها مابترفضش الحالة دي: شروط `orderCancel` في التوثيق هي
//       "مش ملغي قبل كده · مفيش pending payment authorizations · مفيش returns
//       شغّالة · مفيش fulfillments ما ينفعش تتلغي" — والـ `VOIDED` **مستوفية
//       الشرط التاني بشكل أوضح من `PENDING`** أصلاً (الحجز اتلغى خلاص).
//   🔴 [فخ] **`VOIDED` هي كمان حالة الدفع الطبيعية لأوردر اتلغى خلاص** — بعد
//       أي إلغاء `PENDING → VOIDED` (موثّق في CLAUDE.md §خط الأساس). يعني من
//       بعد التغيير ده، اللي بيفرّق بين "اتلغى خلاص" و"الدفع اتلغى والأوردر
//       لسه حي" هو **`cancelledAt` بس ولا حاجة تانية**. فحص `alreadyCancelled`
//       (في `mapOrderNode` وفي `handleCancelOrder`) بقى **حامل الحِمل الوحيد**
//       هنا — ممنوع يتشال أو يتخفّف تحت أي ظرف.
//       جرد 10-09-2026: كل أوردرات المتجر بحالة `VOIDED` **ماعدا ٦** عندها
//       `cancelledAt` مليان؛ الستة دول هم الحالة المستهدفة (٤ منهم
//       `UNFULFILLED` والاتنين الباقيين `FULFILLED` — وبيتمنعوا ببوابة الشحن
//       زي ما هي، من غير أي تغيير).
//   ⚪ [تغيير] رسالة رفض حالة الدفع بقت **بتتبني من `ALLOWED_FINANCIAL_STATUS`
//       نفسها** (بالعربي + الإنجليزي من `FINANCIAL_STATUS_AR`) بدل نص
//       `"المسموح فقط: PENDING"` المكتوب بالإيد. نفس علاج رسالة
//       `manual_status` في v2.10.0 — القايمة كانت مكرّرة في الـ Worker
//       والواجهة، وأي توسيع كان هيسيب واحدة منهم بتكدب على الموظف.
//
// CHANGELOG v2.11.0:
//   🟡 [تغيير] `WhatsApp-CANCELLED` بقت حالة S1 **مسموح الإلغاء منها** — قرار
//       أحمد 08-09-2026. `ALLOWED_MANUAL_STATUS` بقت
//       `New Order · WhatsApp-CANCELLED · Confirmed · Pending Edit · Ready`.
//       السبب: الحالة دي (order-lifecycle §الحالات بند ٤) معناها إن **أتمتة
//       الواتساب** ألغت الأوردر مبدئيًا، وخدمة العملاء بتكلّم العميل تعرف السبب
//       قبل ما تثبّت الإلغاء نهائيًا — يعني الإلغاء اليدوي هو **بالظبط** الخطوة
//       اللي الحالة دي مستنياها. الانتقال `WhatsApp-CANCELLED → Cancelled` كان
//       **شرعي أصلاً** في `CAN_TRANSITION_TO_CANCELLED` (order-lifecycle
//       §جدول الانتقالات)، فالرفض كان في بوابة الأداة بس مش في دورة حياة
//       الأوردر — والنتيجة العملية إن الموظف كان بيلغي من داشبورد شوبيفاي،
//       والإلغاء ده **مالوش صف في D1** (نفس الفجوة الموثّقة في CLAUDE.md:
//       "أوردر ملغي ≠ اتلغى بالأداة دي").
//   ⚪ [قرار] الحالة **ما اتضافتش** لـ `WAREHOUSE_ACK_STATUSES` — عكس
//       `Pending Edit`. الأوردر في `WhatsApp-CANCELLED` **لسه ما اتأكدش أصلاً**
//       (الحالة بتيجي من `New Order` قبل `Confirmed`)، يعني ما اتطبعش وما
//       اتجهّزش وما وصلش للمخزن — فمفيش حد يتبلّغ. نفس منطق `New Order` بالظبط.
//       أي تغيير في القرار ده لازم يبقى صريح ومكتوب، مش تعديل صامت.
//
// CHANGELOG v2.10.0:
//   🟡 [تغيير] `Pending Edit` بقت حالة S1 **مسموح الإلغاء منها** — قرار أحمد
//       07-09-2026. `ALLOWED_MANUAL_STATUS` بقت
//       `New Order · Confirmed · Pending Edit · Ready`.
//       السبب: `Pending Edit` معناها (order-lifecycle §الحالات بند 6) إن صنف
//       طلع **مش متوفر وقت التجهيز** واتخصم من الأوردر، وخدمة العملاء بتتابع
//       العميل لحد ما يوافق على التعديل. لو العميل رفض التعديل، الإلغاء هو
//       النهاية الطبيعية للحالة دي — وقبل كده الأداة كانت بترفضه فالموظف
//       بيروح يلغي من داشبورد شوبيفاي يدويًا، والإلغاء ده **مالوش صف في D1**
//       (نفس الفجوة الموثّقة في CLAUDE.md: "أوردر ملغي ≠ اتلغى بالأداة دي").
//       الانتقال `Pending Edit → Cancelled` كان **شرعي أصلاً** في
//       `CAN_TRANSITION_TO_CANCELLED` (order-lifecycle §جدول الانتقالات)،
//       يعني الرفض كان في بوابة الأداة بس مش في دورة حياة الأوردر.
//   🔴 [جديد] `Pending Edit` اتضافت لـ `WAREHOUSE_ACK_STATUSES` كمان — الأوردر
//       في الحالة دي **متحجوز فعليًا في المخزن** (الحالة جاية من المخزن نفسه
//       أثناء الـ picking/packing)، فالإلغاء من غير إبلاغ مسئول الشحن/المخزن
//       بيسيب طرد متجهّز جزئيًا من غير ما حد يعرف إنه اتلغى. الإقرار إلزامي
//       زي `Confirmed`/`Ready` بالظبط.
//   ⚪ [تغيير] رسالة رفض `manual_status` بقت بتتبني من `ALLOWED_MANUAL_STATUS`
//       نفسها بدل قايمة مكتوبة بالإيد في نص الرسالة — القايمة كانت مكرّرة في
//       مكانين، وأي إضافة جاية كانت هتسيب الرسالة بتقول حاجة والكود بيعمل
//       حاجة تانية.
//
// CHANGELOG v2.9.0 (مزامنة مع ecommoda-worker-builder v2.0.0):
//   🟡 [تغيير] كتلة السجل في §SHARED رجعت **مطابقة للنسخة القياسية** في
//       `references/shared-functions.md` بعد ما المهارة تبنّت الامتداد نفسه في
//       v2.0.0. اللي اتغيّر: `buildLogFilterSQL(select, filters)` بتاخد الـ
//       SELECT كباراميتر بدل `SELECT_PLACEHOLDER` اللي كان بيتبدّل بـ replace
//       على نص الـ SQL · قبول `employee`/`type` المفردين كمان (توافق رجوعي) ·
//       سقف التصدير بقى **باراميتر مربوط** (`LIMIT ?`) مش رقم مدموج في نص
//       الاستعلام · `logParamsFrom(url, tool)` بتاخد الأداة كباراميتر.
//       ⚠️ الفرق الوحيد الباقي عن النسخة القياسية بقى `reasons` بس — وهو
//       البند ٣ في `SKILL-FIXES.md`، ومعلّم صراحةً جوّه الكود.
//   🟡 [تغيير] `waitForCancelConfirmation` اتفكّت لـ `waitForJobConfirmation`
//       العامة (Step 5A ③ بالنسخة الحرفية من المهارة) + غلاف محلي رفيع بيحدّد
//       المورد (`getOrderById`) وشرط التأكيد (`cancelledAt`). السلوك **مطابق
//       بالحرف** — نفس الـ backoff ونفس المهلة — واللي اتغيّر إن الدالة بقت
//       قابلة لإعادة الاستخدام على أي ميوتيشن بترجّع Job.
//   🔴 [إصلاح] فشل الكتابة في D1 في **مسار الفشل** كان `.catch(() => {})` —
//       بيبلع الخطأ تمامًا. النتيجة: محاولة إلغاء فشلت **وما اتسجّلتش**
//       بتختفي من السجل بلا أي أثر، وأي جرد للمحاولات الفاشلة بيطلع ناقص من
//       غير ما حد يعرف. دلوقتي في `try/catch` وبيرجّع `logged:false` +
//       `logError` زي مسار النجاح بالظبط (Step 5A ⑦ — "فشل D1 بيرجع
//       logged:false"، وده كان منفَّذ في مسار النجاح بس).
//   🟡 [جديد] `assertEnv(env, "shopify")` قبل أي مسار بيلمس شوبيفاي
//       (`lookup_order` · `cancel_order` · `diag`). من غيره، غياب `SHOP_DOMAIN`
//       بيدّي `"error code: 1003" is not valid JSON` — رسالة مابتدلش على السبب
//       خالص. الأداة دي بتعمل فعل لا رجعة فيه، فمتغيّر ناقص لازم يوقفها
//       برسالة واضحة **قبل** ما تبدأ.
//
// CHANGELOG v2.8.0:
//   🟡 [جديد] فلتر **سبب الإلغاء** في السجل — باراميتر `reasons` (قايمة) على
//       التلات endpoints (`get_logs` · `get_logs_count` · `get_logs_export`).
//       الفلترة server-side زي باقي الفلاتر — `json_extract(extra,'$.reasonLabel')`
//       — عشان عدّاد "النتائج" والترقيم والتصدير يقولوا نفس الرقم. أي فلترة
//       client-side على الصفحة المحمّلة كانت هتخلي التلاتة يكدبوا.
//   🟡 [جديد] endpoint `get_log_reasons` — قايمة الأسباب المتاحة في السجل
//       (DISTINCT من D1، مش من شوبيفاي). السبب إنها من D1: الفلتر بيفلتر
//       **اللي اتسجّل فعلاً**، فسبب اتشال من تعريف الميتافيلد لازم يفضل
//       قابل للفلترة، وسبب جديد لسه ما اتستخدمش مالوش لازمة في القايمة.
//       ⚠️ الأسباب دي **مش** متفلترة بباقي الفلاتر المختارة — القايمة ثابتة
//       زي قايمة الموظفين، عشان الخيارات ما تختفيش وأنت بتفلتر.
//
// CHANGELOG v2.7.0:
//   🔴 [إصلاح] `get_logs_export` كان بيقص عند 2000 صف **في السكوت** — الواجهة
//       بتقول "تم تصدير 2000 عملية ✓" والملف ناقص، والموظف يفتكره كامل.
//       دلوقتي الرد بيشيل `cap` و`total` و`truncated`، والواجهة بتحذّر بالرقمين.
//       السقف بقى ثابت `LOG_EXPORT_MAX` بدل رقم مدفون في نص الـ SQL.
//
// CHANGELOG v2.6.0:
//   🟡 [جديد] الأداة بقت بتكتب حالة الأوردر S1 (custom.manual_status) =
//       "Cancelled" مع كل إلغاء — أكشن جديد بطلب أحمد 01-09-2026.
//       النوع متأكَّد من التعريف الحي (single_line_text_field) و"Cancelled"
//       موجودة حرفيًا في الـ choices. الانتقال بيتفحص الأول
//       (order-lifecycle قاعدة 10) وبيترفض ويتسجّل لو غير شرعي — مايتكتبش
//       في السكوت. الميوتيشن بتعدّي التلات فحوصات (Step 5A ②).
//       ⚠️ بتتكتب **بعد التأكيد بس**: لو الإلغاء لسه مش مؤكَّد ما بنكتبش
//       الحالة — "S1 = Cancelled" لازم توصف إلغاء حصل فعلاً. (الـ Flow
//       الحالي بيكتبها كمان بعد ~15 ثانية، فالحالة مش هتضيع.)
//   🟡 [جديد] صف D1 تاني مع كل تغيير حالة: tool = 'metafields_change' /
//       type = 'update' بالقيمة قبل وبعد (order-lifecycle قاعدة 9). السجل ده
//       هو المصدر الوحيد لأي KPI عن زمن الدورة أو عدد المحاولات.
//   🔴 [إصلاح] فشل الكتابة في D1 كان بيتحوّل لـ "فشل الإلغاء" (500) والأوردر
//       اتلغى فعلاً — كذب على فعل لا رجعة فيه. دلوقتي في try/catch محلي
//       وبيرجّع logged:false + logError زي ما Step 5A ⑦ بيفرض.
//   🟡 [جديد] actions[] بتتملي أول بأول وبترجع في الرد وفي extra — الواجهة
//       بتعرض "ما تم فعليًا" منها (html-builder Step 3C). وبترجع كمان في حالة
//       الفشل، عشان يبان اللي تم قبل ما يقع.
//   ⚪ [جديد] الرد بيشيل status ("success" | "warning" | "error") صراحةً بدل
//       ما الواجهة تشتقه.
//
// CHANGELOG v2.5.0:
//   🟡 [جديد] get_logs_count و get_logs_export — التلاتة اللي معيار الـ Log Tab
//       بيفرضهم بقوا موجودين. get_logs اتحدّث للنسخة القياسية: استبعاد
//       login/logout في SQL (كان مش موجود خالص) وسقف 100 صف للصفحة بدل 500.
//   🟡 [جديد] فلاتر السجل بقت بتاخد قوايم: employees / types + dateFrom/dateTo —
//       امتداد مقصود على النسخة القياسية عشان الفلاتر multi-select اللي
//       data-table-standard بيفرضها. من غير الامتداد ده الفلترة كانت هتبقى
//       client-side على الصفحة الحالية، وعدّاد "النتائج" والترقيم يكدبوا.
//   ⚪ [جديد] extra.result في صفوف D1 ("success" | "warning" | "error") — عمود
//       "النتيجة" في تاب السجل بيقراه (html-builder Step 3C). الصفوف الأقدم
//       من النسخة دي مالهاش الحقل، والواجهة بتعرضها "—" مش "✓".
//
// CHANGELOG v2.4.0:
//   🔴 [إصلاح] "لسه قيد التأكيد" كانت بتظهر على إلغاء ناجح ١٠٠% تقريبًا في كل
//       مرة. التحقق البعدي كان موجود من v2.0.0 بس **من غير أي انتظار**: بيقرا
//       الأوردر تاني بعد أجزاء من الثانية من الميوتيشن، و orderCancel ميوتيشن
//       غير متزامنة (بترجّع Job وشوبيفاي بتنفّذ بعدين) — فـ cancelledAt يبقى
//       لسه null والأداة تقول "مش مؤكَّد" وهي مش عارفة.
//       دلوقتي waitForCancelConfirmation بتستنى الـ Job نفسه (job(id){done})
//       بـ backoff متصاعد 400→2200ms (≈٦ ثوانٍ بحد أقصى) وبتوقف أول ما
//       cancelledAt يتأكد — مفيش نوم ثابت غير مشروط.
//       ⚠️ الحالة الصفراء لسه ليها معنى: لو عدّت الـ٦ ثوانٍ من غير تأكيد،
//       دي "ما قدرناش نتأكد" مش "تم" ومش "فشل" — والواجهة بتدي زرار تحقق يدوي.
//   ⚪ [جديد] رد cancel_order بيشيل verify { jobDone, attempts, waitedMs }
//       وبيتسجّل في extra في D1 — عشان لو الحالة الصفراء رجعت نبقى عارفين
//       استنينا قد إيه وإن كان الـ Job خلص ولا لأ.
//
// CHANGELOG v2.3.0:
//   🔴 [إصلاح] البحث برقم الأوردر الطويل (Order ID زي 7186861523266) كان
//       بيرجّع "لم يتم العثور على الأوردر". parseOrderInput كانت بتعتبر أي رقم
//       مجرّد **اسم أوردر** وتدوّر بـ name:#7186861523266 — والرابط الكامل بس
//       هو اللي كان بيشتغل لأن الـ regex بتاعه بيستخرج الـ ID صراحةً. دلوقتي
//       الدالة بترجّع **قايمة محاولات مرتّبة** (ID الأول لو الرقم ≥ 10 خانات،
//       الاسم الأول لو أقصر) والـ handler بيجرّبهم بالترتيب.
//   🔴 [جديد] شرط رابع للإلغاء: displayFulfillmentStatus لازم UNFULFILLED.
//       قبل كده الأداة كانت بتقرا الحقل ومش بتستخدمه خالص، فأوردر متشحن
//       (Ready + Fulfilled — وضع شرعي حسب order-lifecycle قاعدة 5) كان ينفع
//       يتلغي منها، والنتيجة بتتصنّف RTO في كل تقارير الستاك مش إلغاء
//       (order-lifecycle قاعدة 2). الشرط بيتفحص في lookup_order وتاني في
//       cancel_order قبل التنفيذ.
//   🟡 [جديد] إقرار إبلاغ الشحن/المخزن (warehouseNotified) إلزامي لما
//       manual_status = Confirmed أو Ready. الواجهة بتعرضه كـ checkbox في نافذة
//       التأكيد وبتقفل زرار التنفيذ من غيره، والـ Worker بيرفض الطلب لو الإقرار
//       ناقص (دفاع تاني، نفس منطق إعادة فحص manual_status). القيمة بتتسجّل في
//       extra في D1 مع fulfillmentStatusBefore.
//   ⚪ [جديد] financialStatusAr / fulfillmentStatusAr — ترجمة الحالات للعربي
//       عشان الواجهة تعرضها في الـ chips من غير ما تخترع قاموس تاني.
//   ⚪ [جديد] lookup_order بيرجّع matchedBy ("id" | "name").
//
// CHANGELOG v2.2.0:
//   🟡 [تغيير] REASON_ENUM_MAP اتشال بالكامل. كل إلغاء بيترفع لشوبيفاي بـ
//       OTHER — الحالي وأي سبب جديد. قرار أحمد 01-09-2026.
//       الدافع: التصنيف كان تقارير خشنة بس، وكان بيحمل فخ صامت (أي سبب
//       جديد على شوبيفاي بيقع على OTHER من غير خطأ ولا تحذير). شيل الجدول
//       بيشيل الفخ من أصله ويخلي السلوك متوقع دايمًا.
//       ⚠️ الأثر: تقرير أسباب الإلغاء في شوبيفاي بقى كله "Other" بلا تقسيم.
//       أي تحليل للأسباب مصدره custom.cancel_manual_reason أو D1.
//
// CHANGELOG v2.1.1:
//   🟡 [تغيير] REASON_ENUM_MAP اتراجع واتأكد من أحمد (01-09-2026) — بقى
//       تصنيف مُقرّ مش تخمين. الأسماء الـ14 اتقارنت بالقائمة الحية على
//       شوبيفاي وطابقت حرفيًا (نفس النص ونفس الترتيب، صفر اختلاف).
//       التعديلات: "لا يوجد سبب" OTHER→CUSTOMER · "رقم غير صحيح"
//       STAFF→CUSTOMER · "المنتج غير أصلي" OTHER→CUSTOMER · "أوردر مكرر
//       وتم دمجه" STAFF→OTHER. مفيش STAFF ولا DECLINED مستخدمين خالص —
//       DECLINED معناها في شوبيفاي "الدفع اترفض" وده مستحيل هنا لأن
//       الأداة بتشتغل على PENDING (COD ملهاش تحصيل).
//
// CHANGELOG v2.1.0 (أول نشر من git):
//   🔴 [إصلاح] endpoint `get_employees` كان **ناقص تمامًا** — الواجهة بتناديه
//       في loadEmployeesList() عشان تملا قائمة الموظفين في شاشة الدخول، والـ
//       Worker كان بيرد "Not found" (404). النتيجة: مفيش موظف يقدر يسجّل دخول
//       والأداة كانت هتطلع لايف معطّلة بالكامل. اتضاف بالنسخة الحرفية من
//       ecommoda-worker-builder → references/auth-endpoints.md.
//   🟡 [إصلاح] writeLog جوه verify_employee و log_logout بقى في try/catch
//       محلي وبيرجّع logged:false بدل ما فشل D1 يرمي 500 عام ويمنع دخول
//       نجح فعلاً (auth-endpoints.md §D1 Write-Failure Handling).
//   ⚪ [تغيير] رقم النسخة بقى const WORKER_VERSION واحد بدل نصّين مكرّرين
//       في handleDiag و handleGetConfig.
//
// CHANGELOG v2.0.0 (تغيير كاسر — مسوّدة، ما اتنشرتش):
//   🔴 [جديد] قائمة أسباب الإلغاء بقت بتتقرا لايف من ميتافيلد شوبيفاي
//       (custom.cancel_manual_reason choices) بدل قائمة مخترعة في الكود.
//   🔴 [إصلاح] تحقق فعلي بعد orderCancel: بنعيد قراءة الأوردر ونتأكد
//       إن cancelledAt اتسجّل قبل ما نقول "تم" — النسخة القديمة كانت
//       بترجع نجاح بمجرد استلام job من غير تأكيد.
//   🟡 [إصلاح] shopifyGQL اتبدّلت بالنسخة الكاملة (retry + معالجة أخطاء
//       شاملة) بدل نسخة v1.0.3 اللي كانت resp.json() مباشرة.
//   🟡 [إصلاح] ALLOWED_ORIGINS اتنضّفت من ecommoda24.github.io القديم.
//   🟡 [جديد] دعم إدخال رابط الأوردر الكامل من داشبورد شوبيفاي (مش رقم/اسم بس).
//   ⚪ [تغيير] ?action=diag و ?action=get_config اتضافوا.
//   🟡 [جديد] shippingAddress بقت بترجع مع الأوردر (اسم/عنوان/مدينة/محافظة/
//       كود بريدي/دولة/تليفون) — عشان واجهة الأداة تقدر تعرض تفاصيل العنوان.
//
// ⚠️ manual_status المسموح: New Order/WhatsApp-Confirmed/WhatsApp-CANCELLED/
//     Confirmed/Pending Edit/Ready — `Pending Edit` اتضافت في v2.10.0،
//     `WhatsApp-CANCELLED` في v2.11.0، و`WhatsApp-Confirmed` في v2.13.0
//     (قرارات أحمد 07 و08 و15-09-2026)، والباقي زي ما كان.
// ⚠️ سبب الإلغاء المرفوع لشوبيفاي ثابت OTHER دايمًا — شوف v2.2.0 فوق.
// ══════════════════════════════════════════════════════

// ══════════════════════════════════════════════════════
// §CONSTANTS
// ══════════════════════════════════════════════════════
const TOOL_NAME = "order_cancel";
const WORKER_VERSION = "2.17.0";
const API_VERSION = "2026-10";   // ← مصدر واحد: shopifyGQL و diagShopifyApp الاتنين بيقروه (Step 5A ⑨)

const ALLOWED_ORIGINS = [
  "https://ecommoda-dev.github.io",
];

// ⚠️ الترتيب هنا هو ترتيب دورة الحياة — رسالة الرفض اللي بيشوفها الموظف بتتبني
// من الـ Set دي مباشرة، فأي إضافة جديدة بتظهر في الرسالة من غير تعديل تاني.
// `Pending Edit` مسموحة من v2.10.0: صنف طلع مش متوفر وقت التجهيز واتخصم، ولو
// العميل رفض التعديل يبقى الإلغاء هو النهاية الطبيعية للحالة (قرار أحمد
// 07-09-2026). الانتقال منها لـ Cancelled شرعي أصلاً في دورة حياة الأوردر.
// `WhatsApp-CANCELLED` مسموحة من v2.11.0 (قرار أحمد 08-09-2026): أتمتة الواتساب
// ألغت الأوردر مبدئيًا وخدمة العملاء بتتأكد من السبب قبل التثبيت — فالإلغاء
// اليدوي هو الخطوة اللي الحالة مستنياها، وانتقالها لـ Cancelled شرعي كمان.
// ⚠️ الاسم بحروفه: `WhatsApp-CANCELLED` كابيتال بالكامل بعد الشرطة
// (order-lifecycle Step 2 — حرف واحد غلط = الحالة مش هتتطابق وهي موجودة).
// `WhatsApp-Confirmed` مسموحة من v2.13.0 (قرار أحمد 15-09-2026): أتمتة الواتساب
// أكّدت الأوردر مبدئيًا بس خدمة العملاء لسه لازم تراجع العنوان والتليفون قبل
// التحويل لـ Confirmed — وانتقالها لـ Cancelled شرعي أصلاً في دورة حياة الأوردر.
// ⚠️ الاسم بحروفه: `WhatsApp-Confirmed` — كابيتال أول حرف بس بعد الشرطة، عكس
// `WhatsApp-CANCELLED` اللي فوقها (كابيتال بالكامل).
const ALLOWED_MANUAL_STATUS = new Set([
  "New Order", "WhatsApp-Confirmed", "WhatsApp-CANCELLED", "Confirmed", "Pending Edit", "Ready",
]);
// حالات الدفع المسموح الإلغاء منها.
// `PENDING` = الحالة الطبيعية لأوردر COD لسه ملهوش تحصيل.
// `VOIDED` مسموحة من v2.12.0 (قرار أحمد 10-09-2026): تعديل الأوردر اللي بيشيل
// كل الأصناف أو بيودّي الإجمالي لصفر بيخلّي شوبيفاي تعمل void للـ transaction
// تلقائيًا، فالأوردر بيقعد **حي** بحالة دفع `VOIDED` ومحتاج إلغاء يدوي.
// مفيش خطر فلوس: void معناها الحجز اتلغى، مش اتحصّل — والـ void والـ capture
// متنافيين على نفس الـ transaction، فمفيش حاجة تترد.
// 🔴 `VOIDED` هي **كمان** حالة الدفع بتاعة أوردر اتلغى خلاص (`PENDING → VOIDED`
// بعد أي إلغاء). يعني الفرق الوحيد بين الاتنين هو `cancelledAt` — وفحص
// `alreadyCancelled` بقى حامل الحِمل الوحيد هنا. ممنوع يتشال.
const ALLOWED_FINANCIAL_STATUS = new Set(["PENDING", "VOIDED"]);

// شرط رابع — الأوردر لازم يكون لسه ما اتشحنش.
// السبب مش شكلي: ecommoda-order-lifecycle قاعدة 2 بتقول إن
//   cancelledAt ≠ null + displayFulfillmentStatus = UNFULFILLED → CANCELLED
//   cancelledAt ≠ null + displayFulfillmentStatus = FULFILLED   → RTO
// يعني إلغاء أوردر متشحن بيتحوّل في كل تقارير الستاك لـ RTO مش إلغاء، وده رقم
// تاني تمامًا (بضاعة اتحركت وراجعة، مش أوردر مات في المخزن). وقاعدة 5 بتقول إن
// Ready + Fulfilled وضع شرعي (محاولة تسليم مُعادة) — يعني manual_status لوحده
// مش كافي يمنع الحالة دي. الشرط ده هو اللي بيمنعها.
// 🔴 من Worker v2.15.0 (تحضير Admin API 2026-10 — shopify-graphql-helper §1B-هـ):
// أوردر مفيش عليه كمية متبقية للشحن بقى بيرجّع `FULFILLMENT_NOT_REQUIRED` بدل
// `UNFULFILLED` — وأهمه أوردر مفتوح اتشالت كل بنوده بـ orderEdit (حالة `VOIDED`
// اللي v2.12.0 اتعملت عشانها). الحالة دي مسموحة **بس لو مفيش ولا fulfillment
// متسجّل على الأوردر** (`fulfillmentsCount === 0`) — الشرط ده جوّه
// `canCancelByFulfillment()` تحت، مش في الـ Set. والملغي فعلاً (اللي برضه بيرجّع
// FULFILLMENT_NOT_REQUIRED) بيترفض بـ `cancelledAt` **قبل** الفحص ده.
const FULFILLMENT_NOT_REQUIRED = "FULFILLMENT_NOT_REQUIRED";
const ALLOWED_FULFILLMENT_STATUS = new Set(["UNFULFILLED", FULFILLMENT_NOT_REQUIRED]);

// gate الشحن الكامل — UNFULFILLED، أو FULFILLMENT_NOT_REQUIRED من غير أي fulfillment.
function canCancelByFulfillment(displayFulfillmentStatus, fulfillmentsCount) {
  if (!ALLOWED_FULFILLMENT_STATUS.has(displayFulfillmentStatus)) return false;
  if (displayFulfillmentStatus === FULFILLMENT_NOT_REQUIRED) return fulfillmentsCount === 0;
  return true;
}

// الحالات اللي الأوردر فيها بيبقى اتأكد أو اتجهّز في المخزن — الإلغاء فيها لازم
// يكون مسبوق بإبلاغ مسئول الشحن/المخزن. New Order لسه ما وصلش لحد.
// ⚠️ `Pending Edit` جوّه القايمة دي (من v2.10.0) لأن الحالة **مصدرها المخزن**
// أثناء التجهيز والأوردر متحجوز فيه فعلاً — يعني أخطر من Confirmed مش أقل.
// ⚠️ و`WhatsApp-CANCELLED` **برّه القايمة عن قصد** (v2.11.0): الأوردر فيها لسه
// ما اتأكدش (بتيجي من New Order قبل Confirmed) فما اتطبعش وما اتجهّز وما وصلش
// للمخزن — مفيش حد يتبلّغ. طلب إقرار على حالة مالهاش مخزن بيعلّم الموظف يدوس
// على الـ checkbox من غير ما يقرا، فيضيع معناه في الحالات اللي محتاجاه فعلاً.
// ⚠️ و`WhatsApp-Confirmed` **برّه القايمة كمان عن قصد** (v2.13.0) — نفس السبب
// بالحرف: الحالة دي كمان بتيجي قبل Confirmed، فالأوردر ما وصلش المخزن.
const WAREHOUSE_ACK_STATUSES = new Set(["Confirmed", "Pending Edit", "Ready"]);

// الحالات المسموحة بالعربي — الواجهة بتعرضها في الـ chips وفي أسباب الرفض
const FINANCIAL_STATUS_AR = {
  PENDING:             "غير مدفوع",
  AUTHORIZED:          "محجوز",
  PARTIALLY_PAID:      "مدفوع جزئيًا",
  PAID:                "مدفوع",
  PARTIALLY_REFUNDED:  "مسترجع جزئيًا",
  REFUNDED:            "مسترجع بالكامل",
  VOIDED:              "ملغي",
  EXPIRED:             "منتهي",
};

const FULFILLMENT_STATUS_AR = {
  UNFULFILLED:         "لم يتم الشحن",
  PARTIALLY_FULFILLED: "تم شحن جزء منه",
  FULFILLED:           "تم الشحن",
  RESTOCKED:           "رجع للمخزن",
  ON_HOLD:             "موقوف مؤقتًا",
  SCHEDULED:           "مجدول للشحن",
  IN_PROGRESS:         "جارٍ التجهيز للشحن",
  OPEN:                "مفتوح",
  PENDING_FULFILLMENT: "في انتظار الشحن",
  FULFILLMENT_NOT_REQUIRED: "لا يتطلب شحن",
};

// نص الحالات المسموحة — بيتبني من الـ Set نفسها مش مكتوب بالإيد، عشان أي توسيع
// جاي يظهر في رسالة الرفض تلقائيًا. نفس علاج رسالة manual_status في v2.10.0.
function allowedFinancialStatusText() {
  return Array.from(ALLOWED_FINANCIAL_STATUS)
    .map(st => `${FINANCIAL_STATUS_AR[st] || st} (${st})`)
    .join(" / ");
}

// كل الإلغاءات بتترفع لشوبيفاي بسبب واحد ثابت: OTHER.
// قرار أحمد 01-09-2026 — جدول التصنيف (REASON_ENUM_MAP) اتشال بالكامل.
// السبب التجاري الحقيقي بيتكتب كامل بالعربي في custom.cancel_manual_reason
// وفي سجل D1، وهما مصدر أي تحليل لأسباب الإلغاء — مش تقارير شوبيفاي.
const SHOPIFY_CANCEL_REASON = "OTHER";

// نفس الفكرة لرسالة رفض حالة الشحن — بتتبني من الـ Set + شرط الـ fulfillments.
function allowedFulfillmentStatusText() {
  return Array.from(ALLOWED_FULFILLMENT_STATUS)
    .map(st => `${FULFILLMENT_STATUS_AR[st] || st} (${st})` +
      (st === FULFILLMENT_NOT_REQUIRED ? " بشرط مفيش أي شحنة متسجّلة على الأوردر" : ""))
    .join(" / ");
}

// ── حالة الأوردر S1 (custom.manual_status) ──
// النوع متأكَّد من التعريف الحي على شوبيفاي 01-09-2026: single_line_text_field،
// و"Cancelled" موجودة حرفيًا في قائمة الـ choices. metafieldsSet بترفض الكتابة
// كلها لو الـ type مش مطابق بالحرف.
const S1_METAFIELD = { namespace: "custom", key: "manual_status", type: "single_line_text_field" };
const S1_CANCELLED = "Cancelled";

// ecommoda-order-lifecycle قاعدة 10: أي Worker بيكتب manual_status لازم يتحقق
// من شرعية الانتقال الأول ويرفض ويسجّل القفزات غير الشرعية — مايكتبش في السكوت.
// المصدر: references/state-machines.md §جدول الانتقالات (الحالات اللي منها
// الانتقال لـ Cancelled شرعي).
const CAN_TRANSITION_TO_CANCELLED = new Set([
  "New Order", "WhatsApp-Confirmed", "WhatsApp-CANCELLED",
  "Confirmed", "Confirmed + Edit", "Pending Edit", "Ready",
]);

// ══════════════════════════════════════════════════════
// §CORS
// ══════════════════════════════════════════════════════
function getCORS(request) {
  const origin = request.headers.get("Origin") || "";
  if (origin && !ALLOWED_ORIGINS.includes(origin)) return null;
  return {
    "Access-Control-Allow-Origin": origin || ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Vary": "Origin",
  };
}

// ══════════════════════════════════════════════════════
// §HELPERS
// ══════════════════════════════════════════════════════
function json(body, status = 200, request = null) {
  const cors = request ? getCORS(request) : {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Vary": "Origin",
  };
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...(cors || {}), "Content-Type": "application/json; charset=utf-8" },
  });
}

function badRequest(message, request) {
  return json({ ok: false, error: message }, 400, request);
}

// ─── §HELPERS::assertEnv ───
// ⚠️ متغيّر ناقص من غير الفحص ده بيدّي خطأ مبهم: غياب `SHOP_DOMAIN` بيخلي
// الـ fetch يروح لدومين فاضي والرد بيرجع `"error code: 1003" is not valid JSON`،
// وده مش بيدل على السبب خالص. الفحص بيتنادى **قبل أي قراءة أو كتابة**.
const ENV_REQUIRED = {
  shopify: ["SHOP_DOMAIN", "CLIENT_ID", "CLIENT_SECRET"],
};

function assertEnv(env, ...groups) {
  const missing = [];
  for (const g of groups) {
    for (const key of (ENV_REQUIRED[g] || [])) {
      if (env[key] === undefined || env[key] === null || String(env[key]).trim() === "") missing.push(key);
    }
  }
  if (!env.DB) missing.push("DB (D1 binding)");
  if (missing.length) {
    throw new Error(
      `متغيرات ناقصة في الـ Worker: ${missing.join("، ")} — ضِفها من ` +
      `Dashboard → Settings → Variables ثم Promote النسخة. (شغّل ?action=diag)`
    );
  }
}

// ══════════════════════════════════════════════════════
// §LOG-REG — الحارس الديناميكي لقيم اللوج (الطبقة ٥)
// ══════════════════════════════════════════════════════
// قطعة الأداة دي بس من log-values.json اللي جنبها — بتتحدّث معاه في نفس
// الـ commit (ecommoda-worker-builder Step 7-ج). ممنوع شحن سجل الـ٣٢ أداة هنا.
const LOG_REGISTRY = {
  order_cancel:      new Set(["login", "logout", "cancel", "cancel_failed"]),
  metafields_change: new Set(["update"]),
};

const isRegisteredLogValue = (tool, type) => !!LOG_REGISTRY[tool]?.has(type);

// UPSERT على (source_tool, tool, type) — صف واحد لكل قيمة، hits بيعدّ.
// الحدث الكامل مش بيضيع: الصف الأصلي موجود في logs وعليه _unregistered،
// والجدول ده فهرس مش سجل تاني — عشان كده dedupe مش صف لكل حدث.
const LOG_ALERT_SQL = `
  INSERT INTO log_value_alerts
    (source_tool, tool, type, first_seen, last_seen, hits,
     worker_version, sample_order_name, sample_employee, sample_notes)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(source_tool, tool, type) DO UPDATE SET
    last_seen         = excluded.last_seen,
    hits              = log_value_alerts.hits + excluded.hits,
    worker_version    = excluded.worker_version,
    sample_order_name = excluded.sample_order_name,
    sample_employee   = excluded.sample_employee,
    sample_notes      = excluded.sample_notes,
    status            = CASE WHEN log_value_alerts.status = 'ignored'
                             THEN 'ignored' ELSE 'open' END
`;

// فشل التنبيه ممنوع يأثر على أي حاجة — try/catch صامت. بتجمّع التكرار جوّه
// نفس الدفعة في صف واحد (hits) قبل ما تكتب.
async function noteUnregisteredLogValues(db, entries) {
  const byPair = new Map();
  for (const e of entries) {
    const key = `${e.tool}\u0000${e.type}`;
    const acc = byPair.get(key);
    if (acc) { acc.hits++; continue; }
    byPair.set(key, { entry: e, hits: 1 });
  }
  const now = new Date().toISOString();
  for (const { entry, hits } of byPair.values()) {
    try {
      await db.prepare(LOG_ALERT_SQL).bind(
        TOOL_NAME, entry.tool ?? "(بدون tool)", entry.type ?? "(بدون type)",
        now, now, hits, WORKER_VERSION ?? null,
        entry.orderName ?? null, entry.employee ?? null,
        entry.notes ? String(entry.notes).slice(0, 200) : null,
      ).run();
    } catch (e) { /* متعمّد: التنبيه فهرس، وفشله أهون من تعطيل الأداة */ }
  }
}

// ══════════════════════════════════════════════════════
// §SHARED — copy verbatim — never modify
// ══════════════════════════════════════════════════════
async function verifyEmployee(db, username, pin) {
  const row = await db.prepare(
    "SELECT display_name, is_active FROM employees WHERE username = ? AND pin = ?"
  ).bind(username, pin).first();
  if (!row) return null;
  if (!row.is_active) throw new Error("الحساب موقوف — تواصل مع المسؤول");
  db.prepare("UPDATE employees SET last_login = ? WHERE username = ?")
    .bind(new Date().toISOString(), username).run().catch(() => {});
  return row.display_name;
}

async function checkEmployee(db, username) {
  const row = await db.prepare(
    "SELECT is_active, pin FROM employees WHERE username = ?"
  ).bind(username).first();
  if (!row) return { exists: false, hasPin: false, isActive: false };
  return { exists: true, hasPin: !!row.pin, isActive: !!row.is_active };
}

async function registerPin(db, username, pin) {
  const row = await db.prepare(
    "SELECT pin, is_active FROM employees WHERE username = ?"
  ).bind(username).first();
  if (!row) throw new Error("اسم المستخدم غير موجود");
  if (!row.is_active) throw new Error("الحساب موقوف — تواصل مع المسؤول");
  if (row.pin) throw new Error("هذا المستخدم مسجّل بالفعل — تواصل مع المسؤول لإعادة الضبط");
  await db.prepare("UPDATE employees SET pin = ? WHERE username = ?").bind(pin, username).run();
  return true;
}

async function writeLog(db, entry) {
  // الطبقة ٥ (Step 7-ج) — قيمة (tool, type) مش مسجّلة في LOG_REGISTRY
  // ما بترفضش الكتابة أبدًا: الصف بيتكتب عادي + extra._unregistered = true،
  // والتنبيه بيتبعت **بعد** الكتابة جوّه try/catch صامت.
  const unregistered = !isRegisteredLogValue(entry.tool, entry.type);
  const extra = unregistered
    ? { ...(entry.extra || {}), _unregistered: true }
    : entry.extra;

  await db.prepare(`
    INSERT INTO logs
      (timestamp, tool, type, employee, order_id, order_name,
       sku, product_title, delta, value_before, value_after, notes, extra)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    entry.timestamp ?? new Date().toISOString(),
    entry.tool, entry.type, entry.employee ?? null,
    entry.orderId ?? null, entry.orderName ?? null,
    entry.sku ?? null, entry.productTitle ?? null,
    entry.delta ?? null, entry.valueBefore ?? null, entry.valueAfter ?? null,
    entry.notes ?? null, extra ? JSON.stringify(extra) : null
  ).run();

  if (unregistered) await noteUnregisteredLogValues(db, [entry]);
}

const LOG_EXPORT_MAX = 2000;   // سقف التصدير — بيرجع للواجهة كـ `cap`

/**
 * بنّاء شرط الفلترة الموحّد للسجل — التلات دوال تحته بتستخدمه، فمفيش SQL مكرر
 * يتعتّق في واحدة منهم ويسيب التانية.
 *
 * كل الباراميترات **اختيارية**، والسلوك من غيرها **مطابق للنسخة القياسية
 * بالحرف** — الإضافة متوافقة رجوعيًا ١٠٠٪:
 *   employees[] / types[]  → قوايم. multi-select إلزامي في أي شاشة فيها جدول
 *                            (`ecommoda-html-builder` → data-table-standard.md
 *                            بند ٢١)، والسجل بقى جدول (بند ٢٦).
 *   employee / type        → قيمة واحدة — متسابة للتوافق مع واجهات قديمة.
 *   dateFrom / dateTo      → بيتقارنوا بـ substr(timestamp,1,10) — يعني **UTC**،
 *                            والعرض بتوقيت القاهرة (UTC+3). فرق التلات ساعات
 *                            ممكن يحط عملية بعد ٩ مساءً بتوقيت القاهرة في يوم
 *                            UTC اللي بعده. مقبول لفلتر بالأيام — **بس مكتوب**،
 *                            عشان مايتكتشفش كباج بعدين.
 * login/logout مستثنيين في SQL دايمًا — مش client-side.
 *
 * ⚠️ **امتداد محلي واحد بس على النسخة القياسية:** `reasons` (قايمة) — سبب
 * الإلغاء متخزّن جوّه `extra` كـ JSON مش عمود مستقل، و`json_extract` هي الطريقة
 * الوحيدة نفلتر بيه في SQL. البديل (فلترة في الواجهة على الصفحة المحمّلة) بيخلي
 * عدّاد "النتائج" والترقيم والتصدير تلاتتهم يكدبوا. الامتداد ده مرشّح يترفع
 * للمهارة نفسها (`SKILL-FIXES.md` بند ٣) — لحد ساعتها هو الفرق الوحيد بين
 * الكتلة دي والنسخة القياسية.
 */
function buildLogFilterSQL(select, {
  tool      = null,
  employee  = null, employees = null,
  type      = null, types     = null,
  reasons   = null,
  search    = null,
  dateFrom  = null, dateTo    = null,
} = {}) {
  let sql = `${select} FROM logs WHERE type NOT IN ('login','logout')`;
  const b = [];

  const emps = Array.isArray(employees) && employees.length ? employees : (employee ? [employee] : []);
  const typs = Array.isArray(types)     && types.length     ? types     : (type     ? [type]     : []);

  if (tool) { sql += ' AND tool = ?'; b.push(tool); }
  if (emps.length) {
    sql += ` AND employee IN (${emps.map(() => '?').join(',')})`; b.push(...emps);
  }
  if (typs.length) {
    sql += ` AND type IN (${typs.map(() => '?').join(',')})`; b.push(...typs);
  }
  // ← الامتداد المحلي (شوف التعليق فوق)
  if (Array.isArray(reasons) && reasons.length) {
    sql += ` AND json_extract(extra, '$.reasonLabel') IN (${reasons.map(() => '?').join(',')})`;
    b.push(...reasons);
  }
  if (search) {
    sql += ' AND (order_name LIKE ? OR notes LIKE ?)';
    b.push(`%${search}%`, `%${search}%`);
  }
  if (dateFrom) { sql += ' AND substr(timestamp, 1, 10) >= ?'; b.push(dateFrom); }
  if (dateTo)   { sql += ' AND substr(timestamp, 1, 10) <= ?'; b.push(dateTo); }

  return { sql, b };
}

/**
 * Fetch logs from D1 with server-side filtering + pagination.
 * Used for paginated display in the log tab (100 rows per page).
 * Max limit per page: 100 (enforced server-side).
 *
 * ⚠️ Do NOT use this for XLSX export — use getLogsExport() instead.
 */
async function getLogs(db, { limit = 100, offset = 0, sortBy, sortDir, ...filters } = {}) {
  const { sql, b } = buildLogFilterSQL('SELECT *', filters);
  const q = sql + orderByClause(sortBy, sortDir) + ' LIMIT ? OFFSET ?';
  return (await db.prepare(q)
    .bind(...b, Math.min(Number(limit) || 100, 100), Math.max(Number(offset) || 0, 0)).all()).results;
}

// ⚠️ قائمة **مقفولة** — القيمة جاية من العميل وبتتلزق في نص SQL مباشرةً
//    (ORDER BY مابيقبلش bind). أي قيمة بره القايمة بترجع للافتراضي بدون خطأ.
// ⚠️ المفاتيح مطابقة لـ `data-sort-key` في الواجهة حرفيًا (date · time · employee ·
//    orderName · type · result · reason). الواجهة لسه بترتّب client-side ومش
//    بتبعت sortBy — فالافتراضي هو اللي شغّال لحد ما تتعدّل.
const LOG_SORT_COLUMNS = {
  date: 'timestamp', time: 'timestamp', employee: 'employee', orderName: 'order_name',
  type: 'type',
  result: `json_extract(extra, '$.result')`,
  reason: `json_extract(extra, '$.reasonLabel')`,   // ← امتداد محلي، نفس مصدر فلتر reasons
};

function orderByClause(sortBy, sortDir) {
  const key = String(sortBy || '');
  // hasOwnProperty مش `in`/الفهرسة المباشرة: `sortBy=constructor` كان هيرجّع دالة من الـ prototype
  const col = Object.prototype.hasOwnProperty.call(LOG_SORT_COLUMNS, key) ? LOG_SORT_COLUMNS[key] : 'timestamp';
  const dir = String(sortDir || '').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  // 🔴 كاسر تعادل إلزامي (id): من غيره صفوف نفس القيمة بترتيب عشوائي بين الصفحات.
  //    الافتراضي (من غير باراميترات) = timestamp DESC, id DESC — نفس ترتيب ما قبل v2.17.0.
  return col === 'timestamp' ? ` ORDER BY timestamp ${dir}, id ${dir}`
                             : ` ORDER BY ${col} ${dir}, timestamp DESC, id DESC`;
}

/**
 * Count total matching log rows.
 * Call in parallel with getLogs() (pagination UI) — and with getLogsExport()
 * (عشان الواجهة تعرف إن التصدير اتقص).
 */
async function getLogsCount(db, filters = {}) {
  const { sql, b } = buildLogFilterSQL('SELECT COUNT(*) as total', filters);
  const row = await db.prepare(sql).bind(...b).first();
  return row?.total ?? 0;
}

/**
 * Fetch all matching logs for XLSX export — up to LOG_EXPORT_MAX rows.
 * Never use getLogs() for export — it's limited to 100 rows per page.
 *
 * ⚠️ الدالة دي **بتقص في السكوت** بطبيعتها. المسؤولية اللي جنبها إلزامية:
 * الـ endpoint لازم يرجّع `cap` و`total` و`truncated` كمان.
 */
async function getLogsExport(db, filters = {}) {
  const { sql, b } = buildLogFilterSQL('SELECT *', filters);
  const q = sql + ' ORDER BY timestamp DESC LIMIT ?';
  return (await db.prepare(q).bind(...b, LOG_EXPORT_MAX).all()).results;
}

/**
 * بيقرا فلاتر السجل من الـ query string — CSV للقوايم
 * (employees=ahmed,sara · types=cancel,cancel_failed · reasons=السعر غالي,…).
 * الاسم المفرد لسه مقبول للتوافق الرجعي.
 * ⚠️ الفاصل فاصلة في الطرفين — أي قيمة فيها فاصلة هتتقسّم لقيمتين ومش هتطابق
 * أي صف. مفيش سبب حالي فيه فاصلة (متأكَّد من D1 01-09-2026)، ولو اتضاف واحد
 * لازم الفاصل يتغيّر في الواجهة والـ Worker **مع بعض**.
 */
function logParamsFrom(url, tool) {
  const csv = (k) => (url.searchParams.get(k) || '')
    .split(',').map(v => v.trim()).filter(Boolean);
  const employees = csv('employees'), types = csv('types'), reasons = csv('reasons');
  return {
    tool,
    employees: employees.length ? employees : null,
    employee:  url.searchParams.get('employee') || null,
    types:     types.length ? types : null,
    type:      url.searchParams.get('type')     || null,
    reasons:   reasons.length ? reasons : null,
    search:    url.searchParams.get('search')   || null,
    dateFrom:  url.searchParams.get('dateFrom') || null,
    dateTo:    url.searchParams.get('dateTo')   || null,
  };
}

// ══════════════════════════════════════════════════════
// §SHOPIFY
// ══════════════════════════════════════════════════════
// §SHOPIFY::getAccessToken — التوكن مشترك بين الـ Workers (worker-builder ⑯)، فالفشل
// العابر (429/5xx/شبكة) لازم يتعافى بدل ما يتحوّل لفشل كامل على الشاشة كلها.
const OAUTH_MAX_ATTEMPTS = 3;

async function getAccessToken(env) {
  let lastErr = null;
  for (let attempt = 1; attempt <= OAUTH_MAX_ATTEMPTS; attempt++) {
    try {
      const resp = await fetch(`https://${env.SHOP_DOMAIN}/admin/oauth/access_token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: env.CLIENT_ID,
          client_secret: env.CLIENT_SECRET,
          grant_type: "client_credentials",
        }),
      });
      if (!resp.ok) {
        const retriable = resp.status === 429 || resp.status >= 500;
        lastErr = new Error(`OAuth failed: ${resp.status}`);
        if (retriable && attempt < OAUTH_MAX_ATTEMPTS) { await new Promise(r => setTimeout(r, 700 * attempt)); continue; }
        throw lastErr;
      }
      const data = await resp.json();
      if (!data.access_token) throw new Error("No access_token in OAuth response");
      return data.access_token;
    } catch (e) {
      lastErr = e;
      if (attempt < OAUTH_MAX_ATTEMPTS) { await new Promise(r => setTimeout(r, 400 * attempt)); continue; }
      throw lastErr;
    }
  }
  throw lastErr || new Error("OAuth: unknown failure");
}

// النسخة الكاملة — بترمي على HTTP status و data.errors والرد الفاضي،
// وبتعمل retry على THROTTLED/429/5xx. راجع shopify-graphql-helper Step 1.
// ⚠️ تكلفة الاستعلام (worker-builder ⑮) — الرصيد المتبقي و«النداء ده كلّف كام» رقمان
//    مختلفان. للقياس بس — بيظهروا في `diag`، ومفيش أي منطق بيعتمد عليهم.
let _lastThrottle = null, _lastQueryCost = null;

async function shopifyGQL(env, token, query, variables = {}, opName = "shopify", costLog = null) {
  const MAX_ATTEMPTS = 3;
  let lastErr = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let resp, text;
    try {
      resp = await fetch(`https://${env.SHOP_DOMAIN}/admin/api/${API_VERSION}/graphql.json`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
        body: JSON.stringify({ query, variables }),
      });
      text = await resp.text();
    } catch (e) {
      lastErr = new Error(`${opName}: network failure — ${e.message}`);
      if (attempt < MAX_ATTEMPTS) { await new Promise(r => setTimeout(r, 400 * attempt)); continue; }
      throw lastErr;
    }

    if (!resp.ok) {
      const retriable = resp.status === 429 || resp.status >= 500;
      lastErr = new Error(`${opName}: Shopify HTTP ${resp.status} — ${text.slice(0, 180)}`);
      if (retriable && attempt < MAX_ATTEMPTS) { await new Promise(r => setTimeout(r, 700 * attempt)); continue; }
      throw lastErr;
    }

    let data;
    try { data = JSON.parse(text); }
    catch { throw new Error(`${opName}: non-JSON response — ${text.slice(0, 180)}`); }

    if (Array.isArray(data.errors) && data.errors.length) {
      const codes = data.errors.map(e => e?.extensions?.code).filter(Boolean);
      lastErr = new Error(
        `${opName}: ${data.errors.map(e => e.message).join(" | ")}` +
        (codes.length ? ` [${codes.join(",")}]` : "")
      );
      if (codes.includes("THROTTLED") && attempt < MAX_ATTEMPTS) {
        await new Promise(r => setTimeout(r, 1200 * attempt)); continue;
      }
      throw lastErr;
    }

    if (!data.data) throw new Error(`${opName}: response has no data — ${text.slice(0, 180)}`);

    if (data.extensions?.cost) {
      const c = data.extensions.cost;
      if (c.throttleStatus) _lastThrottle = c.throttleStatus;
      _lastQueryCost = { op: opName, requested: c.requestedQueryCost ?? null, actual: c.actualQueryCost ?? null };
      if (costLog) costLog.push({ op: opName, requested: c.requestedQueryCost ?? null, actual: c.actualQueryCost ?? null });
    }
    return data;
  }
  throw lastErr || new Error(`${opName}: unknown failure`);
}

// ─── §DIAG::shopifyApp — سطرين إلزاميين في `?action=diag` (worker-builder Step 5A ⑨) ───
// ① أنهي Custom App الـ Worker واخد منه صلاحياته ② الإصدار المطلوب ↔ اللي شوبيفاي نفّذت بيه فعلًا.
// منسوخة من templates/worker-skeleton.js كما هي. مستقلة بنداءها، ومابترميش — الفشل سطر أحمر لوحده.
async function diagShopifyApp(env, token, apiVersion) {
  const A = 'تطبيق شوبيفاي (Custom App)', V = 'شوبيفاي API version';
  try {
    const resp = await fetch(`https://${env.SHOP_DOMAIN}/admin/api/${apiVersion}/graphql.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
      body: JSON.stringify({ query: '{ currentAppInstallation { app { title apiKey } } }' }),
    });
    const served = resp.headers.get('X-Shopify-API-Version');
    const version = {
      ok: served === apiVersion, label: V,
      detail: served
        ? `المطلوب ${apiVersion} · الفعلي ${served}` + (served === apiVersion ? '' : ' — الأداة شغّالة على إصدار غير المكتوب في الكود')
        : `المطلوب ${apiVersion} · شوبيفاي ما رجّعتش الهيدر X-Shopify-API-Version`,
    };
    const data = await resp.json().catch(() => null);
    const app = data?.data?.currentAppInstallation?.app;
    const why = data?.errors?.map?.(e => e.message).join(' | ') || `HTTP ${resp.status}`;
    return [
      { ok: !!app?.title, label: A, detail: app?.title ? `${app.title} · Client ID ${app.apiKey}` : `تعذّر — ${why}` },
      version,
    ];
  } catch (e) {
    return [{ ok: false, label: A, detail: e.message }, { ok: false, label: V, detail: `المطلوب ${apiVersion} · ${e.message}` }];
  }
}

// معلومة (ℹ️) — من غير `ok` (worker-builder ⑨ قاعدة ok)
const diagInfo = (label, detail) =>
  ({ label, detail: Array.isArray(detail) ? detail.join(', ') : String(detail) });

// سطرين معلومة للتكلفة (⑮) — من آخر نداء shopifyGQL في نفس الطلب
function diagCostRows() {
  const t = _lastThrottle, c = _lastQueryCost;
  return [
    diagInfo('Shopify throttleStatus',
      t ? `متاح ${t.currentlyAvailable} من ${t.maximumAvailable} · استعادة ${t.restoreRate}/ث` : 'غير متاح — مفيش نداء رجّع extensions.cost'),
    diagInfo('Shopify actualQueryCost',
      c ? `${c.op}: الفعلي ${c.actual ?? '—'} · المطلوب ${c.requested ?? '—'}` : 'غير متاح — مفيش نداء رجّع extensions.cost'),
  ];
}

function normalizeOrderName(input) {
  const raw = String(input || "").trim();
  if (!raw) return "";
  const cleaned = raw.replace(/\s+/g, "");
  return cleaned.startsWith("#") ? cleaned : `#${cleaned}`;
}

function numericOrderIdFromGid(gid) {
  return String(gid || "").split("/").pop() || null;
}

function moneyText(set) {
  const amount = set?.shopMoney?.amount;
  const currency = set?.shopMoney?.currencyCode;
  if (amount == null || !currency) return "";
  return `${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

// ─── §CANCEL::parseOrderInput ───
// بيرجّع **قايمة محاولات مرتّبة** — مش محاولة واحدة.
// السبب: "53032" و"7186861523266" الاتنين أرقام مجرّدة، بس الأول اسم أوردر
// والتاني Order ID. الفارق الوحيد المتاح قبل ما نسأل شوبيفاي هو الطول، فبنرتّب
// المحاولات بالأرجح وبنجرّب التانية لو الأولى ما لقتش — مفيش تخمين صامت ومفيش
// إدخال صحيح بيرجع "لم يتم العثور على الأوردر".
//   بيقبل: 12345 · #12345 · 7186861523266 · رابط أدمن كامل (…/orders/7186861523266)
const ORDER_ID_MIN_DIGITS = 10;   // أسماء الأوردرات هنا 5 أرقام · الـ IDs 13

function parseOrderInput(raw) {
  const val = String(raw || "").trim();
  if (!val) return null;

  // رابط أدمن — الرقم اللي بعد /orders/ هو الـ ID دايمًا، مفيش لبس
  const urlMatch = val.match(/\/orders\/(#?\d+)/i);
  if (urlMatch) {
    return { input: val, candidates: [{ type: "id", value: urlMatch[1].replace(/^#/, "") }] };
  }
  if (/^https?:\/\//i.test(val)) return null; // رابط مش متعرّف عليه

  const cleaned = val.replace(/\s+/g, "");

  // الـ # تصريح صريح إن ده اسم أوردر — مش محتاج تخمين
  if (cleaned.startsWith("#")) {
    return { input: val, candidates: [{ type: "name", value: normalizeOrderName(cleaned) }] };
  }

  if (/^\d+$/.test(cleaned)) {
    const asId   = { type: "id",   value: cleaned };
    const asName = { type: "name", value: normalizeOrderName(cleaned) };
    return {
      input: val,
      candidates: cleaned.length >= ORDER_ID_MIN_DIGITS ? [asId, asName] : [asName, asId],
    };
  }

  return { input: val, candidates: [{ type: "name", value: normalizeOrderName(cleaned) }] };
}

function mapOrderNode(order) {
  const manualStatus = order?.manualStatus?.value || "";
  const cancelManualReason = order?.cancelManualReason?.value || "";
  const openReturns = (order?.returns?.nodes || []).filter(
    r => !["CANCELED", "DECLINED", "CLOSED"].includes(r.status)
  );
  const fulfillmentsCount = Array.isArray(order.fulfillments) ? order.fulfillments.length : 0;

  return {
    id: order.id,
    numericId: numericOrderIdFromGid(order.id),
    name: order.name,
    createdAt: order.createdAt,
    cancelledAt: order.cancelledAt,
    closed: !!order.closed,
    displayFinancialStatus: order.displayFinancialStatus || "",
    displayFulfillmentStatus: order.displayFulfillmentStatus || "",
    totalPrice: moneyText(order.totalPriceSet),
    totalOutstanding: moneyText(order.totalOutstandingSet),
    customerName: order.customer?.displayName || order.shippingAddress?.name || "",
    customerPhone: order.customer?.phone || order.shippingAddress?.phone || order.phone || "",
    shippingAddress: order.shippingAddress ? {
      name: order.shippingAddress.name || "",
      address1: order.shippingAddress.address1 || "",
      address2: order.shippingAddress.address2 || "",
      city: order.shippingAddress.city || "",
      province: order.shippingAddress.province || "",
      zip: order.shippingAddress.zip || "",
      country: order.shippingAddress.country || "",
      phone: order.shippingAddress.phone || "",
    } : null,
    manualStatus,
    cancelManualReason,
    canCancelByManualStatus: ALLOWED_MANUAL_STATUS.has(manualStatus),
    canCancelByFinancialStatus: ALLOWED_FINANCIAL_STATUS.has(order.displayFinancialStatus),
    canCancelByFulfillmentStatus: canCancelByFulfillment(order.displayFulfillmentStatus, fulfillmentsCount),
    financialStatusAr: FINANCIAL_STATUS_AR[order.displayFinancialStatus] || "",
    fulfillmentStatusAr: FULFILLMENT_STATUS_AR[order.displayFulfillmentStatus] || "",
    hasOpenReturn: openReturns.length > 0,
    alreadyCancelled: !!order.cancelledAt,
    fulfillmentsCount,
  };
}

const ORDER_FIELDS = `
  id
  name
  createdAt
  cancelledAt
  closed
  displayFinancialStatus
  displayFulfillmentStatus
  phone
  totalPriceSet { shopMoney { amount currencyCode } }
  totalOutstandingSet { shopMoney { amount currencyCode } }
  customer { displayName phone }
  shippingAddress {
    name address1 address2 city province zip country phone
  }
  manualStatus: metafield(namespace: "custom", key: "manual_status") { value type }
  cancelManualReason: metafield(namespace: "custom", key: "cancel_manual_reason") { value type }
  fulfillments(first: 10) { id status displayStatus }
  returns(first: 5) { nodes { status } }
`;

async function findOrderByName(env, token, orderName) {
  const query = `query FindOrder($q: String!) {
    orders(first: 1, query: $q) { edges { node { ${ORDER_FIELDS} } } }
  }`;
  const data = await shopifyGQL(env, token, query, { q: `name:${orderName}` }, "findOrderByName");
  const node = data?.data?.orders?.edges?.[0]?.node;
  return node ? mapOrderNode(node) : null;
}

async function getOrderById(env, token, orderId) {
  const query = `query GetOrder($id: ID!) {
    order: node(id: $id) { ... on Order { ${ORDER_FIELDS} } }
  }`;
  const data = await shopifyGQL(env, token, query, { id: orderId }, "getOrderById");
  const node = data?.data?.order;
  return node ? mapOrderNode(node) : null;
}

// ─── §CANCEL::fetchCancelReasons ───
// بيقرا choices اللايف من تعريف الميتافيلد على شوبيفاي — مصدر الحقيقة الوحيد.
async function fetchCancelReasons(env, token) {
  const query = `query CancelReasonDef {
    metafieldDefinitions(first: 1, ownerType: ORDER, namespace: "custom", key: "cancel_manual_reason") {
      nodes { validations { name value } }
    }
  }`;
  const data = await shopifyGQL(env, token, query, {}, "fetchCancelReasons");
  const def = data?.data?.metafieldDefinitions?.nodes?.[0];
  const choicesRaw = def?.validations?.find(v => v.name === "choices")?.value;
  if (!choicesRaw) throw new Error("تعريف ميتافيلد custom.cancel_manual_reason مش موجود أو مالوش choices");
  try {
    const list = JSON.parse(choicesRaw);
    if (!Array.isArray(list) || !list.length) throw new Error("empty");
    return list;
  } catch {
    throw new Error("فشل قراءة قائمة أسباب الإلغاء من شوبيفاي — الصيغة مش JSON صالح");
  }
}

// ─── §CANCEL::cancelOrderInShopify ───
async function cancelOrderInShopify(env, token, { orderId, notifyCustomer, restock, shopifyReason, staffNote }) {
  const mutation = `mutation OrderCancel(
    $orderId: ID!, $notifyCustomer: Boolean,
    $refundMethod: OrderCancelRefundMethodInput!,
    $restock: Boolean!, $reason: OrderCancelReason!, $staffNote: String
  ) {
    orderCancel(
      orderId: $orderId, notifyCustomer: $notifyCustomer,
      refundMethod: $refundMethod, restock: $restock,
      reason: $reason, staffNote: $staffNote
    ) {
      job { id done }
      orderCancelUserErrors { field message code }
    }
  }`;
  // 🟡 `userErrors` على `OrderCancelPayload` deprecated في 2026-10 (البديل
  // `orderCancelUserErrors`، والـ MCP بيرفض المستند اللي فيه الحقل القديم) — اتشال
  // من الـ selection. `orderCancelUserErrors` موجودة على 2026-01 كمان.

  const variables = {
    orderId,
    notifyCustomer: !!notifyCustomer,
    // COD-آمن: مفيش transaction مقبوضة أصلاً — لا في PENDING (لسه ملهاش تحصيل)
    // ولا في VOIDED (الحجز اتلغى، والـ void والـ capture متنافيين على نفس الـ
    // transaction). فمفيش حاجة نرجّعها على وسيلة الدفع الأصلية في الحالتين.
    refundMethod: { originalPaymentMethodsRefund: false },
    restock: !!restock,
    reason: shopifyReason,
    staffNote,
  };

  const data = await shopifyGQL(env, token, mutation, variables, "orderCancel");
  const payload = data?.data?.orderCancel;
  const errors = payload?.orderCancelUserErrors || [];
  if (errors.length) {
    const raw = errors.map(e => `${e.code ? e.code + ": " : ""}${e.message}`).join(" | ");
    throw new Error(explainCancelRejection(raw));
  }

  // Step 1B ③ — job.id لوحده مش دليل كافي. لازم نتأكد إن الـ job اتقبل على الأقل.
  if (!payload?.job?.id) throw new Error("orderCancel: شوبيفاي ما رجّعتش job — العملية مش مؤكَّدة");
  return payload.job;
}

// ─── §CANCEL::explainCancelRejection ───
// رفض شوبيفاي نفسها (shopify-graphql-helper §1B-هـ) — الكود `INVALID` مش بيفرّق،
// فالتعرّف بنص الرسالة. الرسالة الأصلية بتفضل في الآخر للتشخيص. مفيش retry في
// الحالتين: ده قرار عملي مش عطل مؤقت.
function explainCancelRejection(raw) {
  if (/outstanding fulfillments/i.test(raw)) {
    return "شوبيفاي رفضت الإلغاء: الأوردر عليه شحنة (fulfillment) مفتوحة — لازم الشحنة " +
      "تتلغي الأول، وغالبًا ده RTO مش إلغاء (ecommoda-order-lifecycle قاعدة 2). " +
      `[شوبيفاي: ${raw}]`;
  }
  if (/cannot cancel an order that has returns/i.test(raw)) {
    return "شوبيفاي رفضت الإلغاء: الأوردر عليه طلب استرجاع/استبدال (Return) — حتى لو " +
      "مقفول — والأوردر ده مايتلغيش أبدًا، مفيش طريق برمجي. " +
      `[شوبيفاي: ${raw}]`;
  }
  return raw;
}

// ─── §CANCEL::writeManualStatusCancelled ───
// بتكتب custom.manual_status = "Cancelled" بعد ما الإلغاء يتأكد.
// بتتحقق من شرعية الانتقال الأول (قاعدة 10)، وبتعدّي التلات فحوصات بتاعة أي
// ميوتيشن (worker-builder Step 5A ②): خطأ علوي → userErrors → تأكيد الـ payload.
async function writeManualStatusCancelled(env, token, orderId, statusBefore) {
  if (statusBefore === S1_CANCELLED) {
    return { skipped: true, reason: "الحالة كانت Cancelled بالفعل", statusBefore };
  }
  if (!CAN_TRANSITION_TO_CANCELLED.has(statusBefore)) {
    // مايتكتبش في السكوت — يترفض ويترجع بسبب واضح يتسجّل في D1
    return { skipped: true, reason: `انتقال غير شرعي: "${statusBefore || "فارغ"}" → "${S1_CANCELLED}"`, statusBefore };
  }

  const mutation = `mutation SetManualStatus($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      metafields { id namespace key value type updatedAt }
      userErrors { field message code }
    }
  }`;
  const variables = {
    metafields: [{
      ownerId: orderId,
      namespace: S1_METAFIELD.namespace,
      key: S1_METAFIELD.key,
      type: S1_METAFIELD.type,
      value: S1_CANCELLED,
    }],
  };

  const data = await shopifyGQL(env, token, mutation, variables, "setManualStatus");
  const payload = data?.data?.metafieldsSet;
  const errs = payload?.userErrors || [];
  if (errs.length) {
    throw new Error("setManualStatus: " + errs.map(e => `${e.code ? e.code + ": " : ""}${e.message}`).join(" | "));
  }
  const written = payload?.metafields?.[0];
  // الفحص التالت — userErrors فاضية معناها "مفيش اعتراض" مش "اتنفّذت"
  if (!written?.id || written.value !== S1_CANCELLED) {
    throw new Error("setManualStatus: شوبيفاي ما أكّدتش كتابة الحالة");
  }
  return { skipped: false, statusBefore, statusAfter: S1_CANCELLED, metafield: written };
}

// ─── §SHARED::waitForJobConfirmation ───
// لأي ميوتيشن بترجّع Job. `orderCancel` ميوتيشن **غير متزامنة**: شوبيفاي بترجّع
// Job وبتنفّذ الإلغاء بعدين. النسخة القديمة كانت بتقرا الأوردر تاني **فورًا**
// (بعد أجزاء من الثانية) — فـ `cancelledAt` يبقى لسه null دايمًا تقريبًا والأداة
// تقول "لسه قيد التأكيد" على إلغاء ناجح ١٠٠%. التحقق كان موجود بس من غير صبر،
// والنتيجة إن الأصفر بقى الحالة الافتراضية والموظف اتعوّد يتجاهله.
//
// الحل: انتظار بـ backoff متصاعد + فحص الـ Job نفسه، وبيوقف أول ما التأكيد يحصل.
// ⛔ مفيش `await sleep(N)` ثابت غير مشروط.
// ⏱️ من v2.15.0 اتمدّت لـ ≈ ١٢ ثانية: على 2026-10 `cancelledAt` بيتسجّل بعد ~٦–١٠ ثواني
// (shopify-graphql-helper §1B-هـ) — سقف الـ ٦ ثواني كان هيقلب إلغاء ناجح لأصفر.
// الحلقة بتوقف أول ما التأكيد يحصل، فالإلغاء السريع مابيستناش أكتر.
const VERIFY_DELAYS_MS = [400, 700, 1100, 1600, 2200, 3000, 3000];   // ≈ ١٢ ثانية بحد أقصى

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// بترجّع true/false، أو null لو معرفناش (فشل الاستعلام نفسه) — والفرق مهم:
// null معناها "كمّل واقرا المورد"، مش "الـ Job لسه شغال".
async function isJobDone(env, token, jobId) {
  try {
    const data = await shopifyGQL(
      env, token,
      `query JobStatus($id: ID!) { job(id: $id) { id done } }`,
      { id: jobId }, "jobStatus"
    );
    const done = data?.data?.job?.done;
    return typeof done === "boolean" ? done : null;
  } catch {
    return null;
  }
}

async function waitForJobConfirmation(env, token, jobId, readResource, isConfirmed) {
  let jobDone = null, waitedMs = 0, attempts = 0, resource = null;

  for (const delay of VERIFY_DELAYS_MS) {
    await sleep(delay);
    waitedMs += delay;
    attempts++;

    // لسه الـ job شغال؟ ماتضيّعش نداء على قراءة المورد
    if (jobId && jobDone !== true) {
      jobDone = await isJobDone(env, token, jobId);
      if (jobDone === false) continue;
    }

    resource = await readResource();
    if (isConfirmed(resource)) {
      return { confirmed: true, jobDone: true, attempts, waitedMs, resource };
    }
  }

  return { confirmed: false, jobDone, attempts, waitedMs, resource };
}

// ─── §CANCEL::waitForCancelConfirmation ───
// التخصيص المحلي للدالة العامة فوق: المورد = الأوردر، والتأكيد = `cancelledAt`.
async function waitForCancelConfirmation(env, token, orderId, jobId) {
  const r = await waitForJobConfirmation(
    env, token, jobId,
    () => getOrderById(env, token, orderId),
    (order) => !!order?.cancelledAt
  );
  return { ...r, order: r.resource };
}

async function writeCancelReasonMetafield(env, token, orderId, reasonLabel) {
  const mutation = `mutation SetCancelReason($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      metafields { id namespace key value type updatedAt }
      userErrors { field message code }
    }
  }`;
  const variables = {
    metafields: [{
      ownerId: orderId, namespace: "custom", key: "cancel_manual_reason",
      type: "single_line_text_field", value: reasonLabel,
    }],
  };
  const data = await shopifyGQL(env, token, mutation, variables, "writeCancelReasonMetafield");
  const payload = data?.data?.metafieldsSet;
  if (payload?.userErrors?.length) {
    throw new Error(payload.userErrors.map(e => `${e.code ? e.code + ": " : ""}${e.message}`).join(" | "));
  }
  const mf = payload?.metafields?.[0];
  if (!mf || mf.value !== reasonLabel) {
    throw new Error("metafieldsSet: القيمة المكتوبة ما اتأكدتش تطابق السبب المُختار");
  }
  return mf;
}

// ══════════════════════════════════════════════════════
// §CANCEL — route handlers
// ══════════════════════════════════════════════════════

// ─── §CANCEL::handleLookupOrder ───
async function handleLookupOrder(request, env) {
  const url = new URL(request.url);
  const orderInput = url.searchParams.get("order") || "";
  const parsed = parseOrderInput(orderInput);
  if (!parsed) return badRequest("اكتب رقم الأوردر، أو #الرقم، أو رابط الأوردر من داشبورد شوبيفاي", request);

  assertEnv(env, "shopify");
  const token = await getAccessToken(env);

  // بنجرّب المحاولات بالترتيب — أول واحدة بترجّع أوردر هي اللي بتتعرض.
  // ما بنوقفش عند أول فشل: "7186861523266" ممكن يكون ID، و"53032" ممكن يكون اسم،
  // والاتنين أرقام مجرّدة شكلًا.
  let order = null, matchedBy = null;
  for (const cand of parsed.candidates) {
    order = cand.type === "id"
      ? await getOrderById(env, token, `gid://shopify/Order/${cand.value}`)
      : await findOrderByName(env, token, cand.value);
    if (order) { matchedBy = cand.type; break; }
  }
  if (!order) return json({ ok: false, error: `لم يتم العثور على الأوردر` }, 404, request);

  let cancelReasons = [];
  try {
    cancelReasons = await fetchCancelReasons(env, token);
  } catch (e) {
    // فشل قراءة القائمة الحية = خطأ يوقف العملية، مش يرجع لقائمة قديمة مختلفة
    return json({ ok: false, error: `تعذّر قراءة قائمة أسباب الإلغاء من شوبيفاي: ${e.message}` }, 502, request);
  }

  return json({
    ok: true,
    order,
    matchedBy, // "id" | "name" — إزاي الأداة لقت الأوردر من اللي المستخدم كتبه
    allowedManualStatuses: Array.from(ALLOWED_MANUAL_STATUS),
    allowedFinancialStatuses: Array.from(ALLOWED_FINANCIAL_STATUS),
    allowedFulfillmentStatuses: Array.from(ALLOWED_FULFILLMENT_STATUS),
    cancelReasons, // array of strings — مش object زي القديم
  }, 200, request);
}

// ─── §CANCEL::handleCancelOrder ───
async function handleCancelOrder(request, env) {
  const body = await request.json().catch(() => null);
  if (!body) return badRequest("Body غير صالح", request);

  const { orderId, reasonLabel, restock = true, notifyCustomer = false, employee,
          warehouseNotified = false } = body;

  if (!employee) return badRequest("بيانات الموظف ناقصة — اعمل Login مرة أخرى", request);
  if (!orderId || !String(orderId).startsWith("gid://shopify/Order/")) {
    return badRequest("Order ID غير صالح", request);
  }
  if (!reasonLabel) return badRequest("سبب الإلغاء غير مُختار", request);

  // فحص المتغيّرات قبل أي فعل — الأداة دي بتعمل فعل لا رجعة فيه، فمتغيّر ناقص
  // لازم يوقفها برسالة واضحة قبل ما تبدأ، مش وسط المسار برسالة مبهمة.
  assertEnv(env, "shopify");
  const token = await getAccessToken(env);

  // تحقق من القائمة الحية وقت الإلغاء — مش وقت الـ lookup فقط (تجنّب فرق التوقيت)
  const liveReasons = await fetchCancelReasons(env, token);
  if (!liveReasons.includes(reasonLabel)) {
    return badRequest(`سبب الإلغاء "${reasonLabel}" مش موجود في القائمة الحالية على شوبيفاي`, request);
  }

  const orderBefore = await getOrderById(env, token, orderId);
  if (!orderBefore) return json({ ok: false, error: "الأوردر غير موجود" }, 404, request);

  if (orderBefore.alreadyCancelled) {
    return badRequest(`الأوردر ${orderBefore.name} ملغي بالفعل`, request);
  }
  if (!ALLOWED_MANUAL_STATUS.has(orderBefore.manualStatus)) {
    return badRequest(
      `غير مسموح بإلغاء الأوردر لأن manual_status = "${orderBefore.manualStatus || "فارغ"}". ` +
      `المسموح: ${Array.from(ALLOWED_MANUAL_STATUS).join(" / ")}`,
      request
    );
  }
  if (!ALLOWED_FINANCIAL_STATUS.has(orderBefore.displayFinancialStatus)) {
    return badRequest(
      `غير مسموح بإلغاء الأوردر لأن financial status = "${orderBefore.displayFinancialStatus || "فارغ"}". ` +
      `المسموح: ${allowedFinancialStatusText()}`,
      request
    );
  }
  if (!orderBefore.canCancelByFulfillmentStatus) {
    return badRequest(
      `غير مسموح بإلغاء الأوردر لأن حالة الشحن = "${orderBefore.displayFulfillmentStatus || "فارغ"}"` +
      `${orderBefore.fulfillmentsCount ? ` وعليه ${orderBefore.fulfillmentsCount} شحنة متسجّلة` : ""}. ` +
      `المسموح: ${allowedFulfillmentStatusText()} — الأوردر اللي اتشحن فعلاً إلغاؤه بيتسجّل RTO مش إلغاء ` +
      `(ecommoda-order-lifecycle قاعدة 2)`,
      request
    );
  }
  // Confirmed / Pending Edit / Ready = الأوردر اتأكد أو اتجهّز في المخزن فعلاً. الإلغاء من غير
  // إبلاغ مسئول الشحن/المخزن بيسيب قطعة متجهّزة تتشحن بعد الإلغاء. الواجهة بتمنعها
  // بـ checkbox، والفحص ده هو الدفاع التاني — نفس منطق فحص manual_status فوق.
  if (WAREHOUSE_ACK_STATUSES.has(orderBefore.manualStatus) && !warehouseNotified) {
    return badRequest(
      `الأوردر في حالة "${orderBefore.manualStatus}" — لازم تأكيد إبلاغ مسئول الشحن/المخزن قبل الإلغاء`,
      request
    );
  }

  // دفاع إضافي — عمليًا مستحيل يحصل على أوردر لسه ما اتوصلش لـ Delivered،
  // لكن شوبيفاي نفسها كمان بترفض orderCancel لو فيه return شغّال.
  if (orderBefore.hasOpenReturn) {
    return badRequest(`الأوردر ${orderBefore.name} عليه طلب استرجاع/استبدال مفتوح`, request);
  }

  const shopifyReason = SHOPIFY_CANCEL_REASON;
  const staffNote = `Cancelled from EcomModa Order Cancel Tool by ${employee}. Manual reason: ${reasonLabel}`.slice(0, 255);

  let job = null, metafield = null, confirmed = false, verify = null, s1 = null;
  // ⚠️ المصفوفة دي بتتملي **أول بأول** مش في الآخر (worker-builder Step 5A ⑤):
  // مسار الإلغاء لا رجعة فيه، فأوردر اتلغى وفشلت كتابة حالته لازم يبان في
  // السجل إنه اتلغى فعلاً — مش "ما حصلش حاجة".
  const actions = [];

  try {
    job = await cancelOrderInShopify(env, token, { orderId, notifyCustomer, restock, shopifyReason, staffNote });
    actions.push(restock ? "إلغاء الأوردر على شوبيفاي + استرجاع المخزون" : "إلغاء الأوردر على شوبيفاي");

    metafield = await writeCancelReasonMetafield(env, token, orderId, reasonLabel);
    actions.push(`كتابة سبب الإلغاء: ${reasonLabel}`);

    // تحقق فعلي بعد التنفيذ — بانتظار الـ Job، مش قراءة فورية
    verify = await waitForCancelConfirmation(env, token, orderId, job?.id);
    confirmed = verify.confirmed;
    if (confirmed) actions.push("تأكيد الإلغاء من شوبيفاي (cancelledAt)");

    // ── حالة الأوردر S1 → Cancelled ──
    // بتتكتب **بعد التأكيد بس**: "S1 = Cancelled" لازم توصف إلغاء حصل فعلاً،
    // ولو كتبناها على إلغاء لسه مش مؤكَّد ممكن نوسم أوردر لسه حي.
    if (confirmed) {
      try {
        s1 = await writeManualStatusCancelled(env, token, orderId, orderBefore.manualStatus);
        actions.push(s1.skipped
          ? `حالة الأوردر S1 ما اتغيّرتش — ${s1.reason}`
          : `تحديث حالة الأوردر S1: "${s1.statusBefore || "فارغ"}" → "${S1_CANCELLED}"`);
      } catch (e) {
        // فشل كتابة الحالة **مايلغيش** إن الأوردر اتلغى فعلاً — يتسجّل ويتعرض
        s1 = { failed: true, error: e.message, statusBefore: orderBefore.manualStatus };
        actions.push(`⚠️ فشل تحديث حالة الأوردر S1 — ${e.message}`);
      }
    } else {
      s1 = { skipped: true, reason: "الإلغاء لسه مش مؤكَّد من شوبيفاي", statusBefore: orderBefore.manualStatus };
      actions.push("حالة الأوردر S1 ما اتغيّرتش — الإلغاء لسه مش مؤكَّد");
    }

    const status = confirmed ? (s1?.failed ? "warning" : "success") : "warning";

    // ⚠️ فشل D1 مايتحوّلش لفشل العملية (Step 5A ⑦) — الأوردر اتلغى فعلاً،
    // فبنرجّع logged:false عشان الواجهة تحذّر بدل ما نقول "فشل الإلغاء" كذبًا.
    let logged = true, logError = null;
    try {
      await writeLog(env.DB, {
        tool: TOOL_NAME, type: "cancel", employee,
        orderId: orderBefore.numericId, orderName: orderBefore.name,
        notes: `تم إلغاء الأوردر — السبب: ${reasonLabel}${confirmed ? "" : " (لسه مش مؤكَّد من شوبيفاي)"}`,
        extra: {
          orderGid: orderId, manualStatusBefore: orderBefore.manualStatus,
          reasonLabel, shopifyReason, restock: !!restock, notifyCustomer: !!notifyCustomer,
          warehouseNotified: !!warehouseNotified,
          fulfillmentStatusBefore: orderBefore.displayFulfillmentStatus,
          job, metafield, confirmed, s1, actions,
          result: status,   // Step 3C — عمود النتيجة في تاب السجل
          verify: verify && { jobDone: verify.jobDone, attempts: verify.attempts, waitedMs: verify.waitedMs },
        },
      });

      // ecommoda-order-lifecycle قاعدة 9 + Step 5B قاعدة 3: كل تغيير حالة
      // يتسجّل تحت tool = 'metafields_change' / type = 'update' بالقيمة قبل وبعد.
      // السجل ده هو **المصدر الوحيد** لأي KPI عن زمن الدورة أو عدد المحاولات —
      // كتابة ناقصة = فجوة دائمة في الأرقام دي.
      if (s1 && !s1.skipped && !s1.failed) {
        await writeLog(env.DB, {
          tool: "metafields_change", type: "update", employee,
          orderId: orderBefore.numericId, orderName: orderBefore.name,
          valueBefore: s1.statusBefore || null, valueAfter: S1_CANCELLED,
          notes: `custom.manual_status: "${s1.statusBefore || "فارغ"}" → "${S1_CANCELLED}" (من أداة إلغاء الأوردرات)`,
          // ⚠️ `sourceTool` + `metafieldKey` + `newValue` في أول مستوى — نفس شكل
          // `order_status`. قاعدة 9 بتعتمد على `sourceTool` عشان تفرّق صف الأداة
          // عن صف Flow؛ من غيره الإلغاء بيتعد مرتين. `source` فاضل للتوافق.
          extra: {
            sourceTool: TOOL_NAME,
            metafieldKey: s1.metafield?.key ?? "manual_status",
            newValue: S1_CANCELLED,
            workerTimestamp: new Date().toISOString(),
            orderGid: orderId, source: TOOL_NAME, reasonLabel, metafield: s1.metafield,
          },
        });
      }
    } catch (e) {
      logged = false; logError = e.message;
    }

    return json({
      ok: true,
      status,
      confirmed, logged, logError, actions,
      message: confirmed
        ? `تم إلغاء الأوردر ${orderBefore.name} وتأكيده`
        : `تم إرسال طلب إلغاء الأوردر ${orderBefore.name} — شوبيفاي ما أكّدتش الإلغاء خلال ` +
          `${Math.round((verify?.waitedMs || 0) / 1000)} ثوانٍ. الإلغاء غالبًا هيكمل لوحده — اضغط "تحقق الآن"`,
      order: orderBefore, job, metafield, s1,
      verify: verify && { jobDone: verify.jobDone, attempts: verify.attempts, waitedMs: verify.waitedMs },
    }, 200, request);

  } catch (err) {
    // ⚠️ فشل الكتابة في D1 هنا كان `.catch(() => {})` — بيبلع الخطأ تمامًا،
    // فالواجهة بتعرض سبب الفشل وهي مش عارفة إن العملية أصلاً **ما اتسجّلتش**
    // (Step 5A ⑦: فشل D1 بيرجع `logged:false`، مايتبلعش ومايتحوّلش لفشل عام).
    let logged = true, logError = null;
    try {
      await writeLog(env.DB, {
        tool: TOOL_NAME, type: "cancel_failed", employee,
        orderId: orderBefore.numericId, orderName: orderBefore.name,
        notes: `فشل إلغاء الأوردر — ${err.message}`,
        extra: {
          orderGid: orderId, manualStatusBefore: orderBefore.manualStatus,
          reasonLabel, shopifyReason, restock: !!restock, notifyCustomer: !!notifyCustomer,
          warehouseNotified: !!warehouseNotified,
          fulfillmentStatusBefore: orderBefore.displayFulfillmentStatus,
          result: "error",   // Step 3C
          actions,           // اللي تم فعلاً قبل الفشل — مش قايمة فاضية
          error: err.message,
        },
      });
    } catch (e) {
      logged = false; logError = e.message;
    }
    return json({ ok: false, status: "error", actions, logged, logError, error: err.message }, 500, request);
  }
}

// get_logs — `sortBy`/`sortDir` اختياريين (من v2.17.0). من غيرهم = timestamp DESC, id DESC.
async function handleGetLogs(request, env) {
  const url = new URL(request.url);
  // 🔴 parseInt('abc') → NaN · و`limit=-1` كان بيوصل لـ D1 كـ `LIMIT -1` (= من غير حد).
  //    نفس الافتراضي (100 · 0) ونفس السقف (100) — الحراسة بس اللي اتضافت.
  const limitRaw  = parseInt(url.searchParams.get("limit")  || "100", 10);
  const offsetRaw = parseInt(url.searchParams.get("offset") || "0",   10);
  const limit  = Number.isFinite(limitRaw)  ? Math.min(Math.max(limitRaw, 1), 100) : 100;
  const offset = Number.isFinite(offsetRaw) ? Math.max(offsetRaw, 0) : 0;
  const entries = await getLogs(env.DB, {
    ...logParamsFrom(url, TOOL_NAME),
    limit, offset,
    sortBy:  url.searchParams.get("sortBy"),
    sortDir: url.searchParams.get("sortDir"),
  });
  return json({ ok: true, entries }, 200, request);
}

async function handleGetLogsCount(request, env) {
  const url = new URL(request.url);
  const total = await getLogsCount(env.DB, logParamsFrom(url, TOOL_NAME));
  return json({ ok: true, total }, 200, request);
}

/**
 * ─── §LOG-ENDPOINTS::handleGetLogReasons ───
 * قايمة أسباب الإلغاء المتاحة في **السجل** — مصدرها D1 مش شوبيفاي.
 * السبب: الفلتر بيفلتر اللي اتسجّل فعلاً. سبب اتشال من تعريف الميتافيلد لازم
 * يفضل قابل للفلترة (الصفوف القديمة لسه موجودة)، وسبب جديد لسه ما اتستخدمش
 * مالوش لازمة في القايمة. لو اتقرت من شوبيفاي كانت هتحصل الحاجتين بالعكس.
 * ⚠️ مش متفلترة بباقي الفلاتر — القايمة ثابتة زي قايمة الموظفين، عشان
 * الخيارات ما تختفيش من تحت إيد الموظف وهو بيفلتر.
 */
async function handleGetLogReasons(request, env) {
  const { results } = await env.DB.prepare(`
    SELECT DISTINCT json_extract(extra, '$.reasonLabel') AS reason
    FROM logs
    WHERE tool = ? AND type NOT IN ('login','logout')
      AND json_extract(extra, '$.reasonLabel') IS NOT NULL
      AND json_extract(extra, '$.reasonLabel') != ''
    ORDER BY reason
  `).bind(TOOL_NAME).all();
  return json({ ok: true, reasons: (results || []).map(r => r.reason) }, 200, request);
}

async function handleGetLogsExport(request, env) {
  const url = new URL(request.url);
  const params = logParamsFrom(url, TOOL_NAME);
  // العدّ الحقيقي جنب الصفوف — عشان الواجهة تقدر تقول "2000 من أصل 3500"
  // بدل ما تقول "تم تصدير 2000 ✓" على ملف مقصوص.
  const [entries, total] = await Promise.all([
    getLogsExport(env.DB, params),
    getLogsCount(env.DB, params),
  ]);
  return json({
    ok: true, entries,
    cap: LOG_EXPORT_MAX,
    total,
    truncated: total > LOG_EXPORT_MAX,
  }, 200, request);
}

async function handleDiag(request, env) {
  try {
    assertEnv(env, "shopify");
    const token = await getAccessToken(env);
    const data = await shopifyGQL(env, token, `{ currentAppInstallation { accessScopes { handle } } }`, {}, "diag");
    const scopes = (data?.data?.currentAppInstallation?.accessScopes || []).map(s => s.handle);
    // `checks` إضافة من v2.17.0 (worker-builder ⑨/⑮) — المفاتيح القديمة اللي الواجهة
    // بتقراها (hasWriteOrders · hasReadReturns · hasWriteReturns · version) زي ما هي بالظبط.
    // `ok` العلوي معناه زي الأول (الفحص اشتغل) — حكم كل سطر في `checks[].ok`.
    const checks = [
      ...await diagShopifyApp(env, token, API_VERSION),
      ...diagCostRows(),
    ];
    return json({
      ok: true,
      tool: TOOL_NAME, version: WORKER_VERSION,
      hasWriteOrders: scopes.includes("write_orders"),
      hasReadReturns: scopes.includes("read_returns"),
      hasWriteReturns: scopes.includes("write_returns"),
      checks,
    }, 200, request);
  } catch (e) {
    return json({ ok: false, error: e.message }, 500, request);
  }
}

function handleGetConfig(request) {
  return json({
    ok: true,
    tool: TOOL_NAME, version: WORKER_VERSION,
    allowedOrigins: ALLOWED_ORIGINS,
    allowedManualStatuses: Array.from(ALLOWED_MANUAL_STATUS),
    allowedFinancialStatuses: Array.from(ALLOWED_FINANCIAL_STATUS),
    allowedFulfillmentStatuses: Array.from(ALLOWED_FULFILLMENT_STATUS),
  }, 200, request);
}

// ══════════════════════════════════════════════════════
// §HANDLER
// ══════════════════════════════════════════════════════
export default {
  async fetch(request, env) {
    const cors = getCORS(request);

    if (request.method === "OPTIONS") {
      if (!cors) return new Response("Forbidden origin", { status: 403 });
      return new Response(null, { status: 204, headers: cors });
    }
    if (!cors) return new Response("Forbidden origin", { status: 403 });

    // حارس السر الغايب (worker-builder Step 8) — من غيره `Bearer undefined` بيعدّي.
    if (typeof env.WORKER_SECRET !== "string" || !env.WORKER_SECRET.trim())
      return json({ ok: false, error: "WORKER_SECRET غير مضبوط على الـ Worker", step: "env" }, 500, request);

    const auth = request.headers.get("Authorization");
    if (!auth || auth !== `Bearer ${env.WORKER_SECRET}`) {
      return json({ ok: false, error: "Unauthorized" }, 401, request);
    }

    const url = new URL(request.url);
    const action = url.searchParams.get("action") || "";

    try {
      // ─── §AUTH ────────────────────────────────────────────
      if (action === "check_employee") {
        const username = url.searchParams.get("username");
        const result = await checkEmployee(env.DB, username);
        return json({ ok: true, ...result }, 200, request);
      }
      if (action === "register_pin") {
        if (request.method !== "POST") return badRequest("register_pin يجب أن يكون POST", request);
        const { username, pin } = await request.json();
        await registerPin(env.DB, username, pin);
        return json({ ok: true }, 200, request);
      }
      if (action === "verify_employee") {
        if (request.method !== "POST") return badRequest("verify_employee يجب أن يكون POST", request);
        const { username, pin } = await request.json();
        const displayName = await verifyEmployee(env.DB, username, pin);
        if (!displayName) return json({ ok: false, error: "PIN خطأ" }, 401, request);
        // الدخول نجح فعلاً — فشل الكتابة في D1 يرجع logged:false، مش 500 يمنع الدخول
        let logged = true;
        try {
          await writeLog(env.DB, { tool: TOOL_NAME, type: "login", employee: username, notes: `دخول: ${displayName}` });
        } catch { logged = false; }
        return json({ ok: true, displayName, logged }, 200, request);
      }
      if (action === "log_logout") {
        const username = url.searchParams.get("username");
        let logged = true;
        try {
          await writeLog(env.DB, { tool: TOOL_NAME, type: "logout", employee: username, notes: `خروج: ${username?.replace(/_/g, " ") || ""}` });
        } catch { logged = false; }
        return json({ ok: true, logged }, 200, request);
      }
      // ⭐ get_employees — الواجهة بتملا بيه قائمة الدخول. غيابه = مفيش دخول خالص.
      // نسخة حرفية من ecommoda-worker-builder → references/auth-endpoints.md
      if (action === "get_employees") {
        const { results } = await env.DB.prepare(
          "SELECT username, display_name FROM employees WHERE is_active = 1 ORDER BY display_name"
        ).all();
        return json({ ok: true, employees: results }, 200, request);
      }
      // ──────────────────────────────────────────────────────

      // ─── §CANCEL ──────────────────────────────────────────
      if (action === "lookup_order") return await handleLookupOrder(request, env);
      if (action === "cancel_order") {
        if (request.method !== "POST") return badRequest("cancel_order يجب أن يكون POST", request);
        return await handleCancelOrder(request, env);
      }
      if (action === "diag") return await handleDiag(request, env);
      if (action === "get_config") return handleGetConfig(request);
      // ──────────────────────────────────────────────────────

      // ─── §LOG-ENDPOINTS ───────────────────────────────────
      if (action === "get_logs") return await handleGetLogs(request, env);
      if (action === "get_logs_count") return await handleGetLogsCount(request, env);
      if (action === "get_logs_export") return await handleGetLogsExport(request, env);
      if (action === "get_log_reasons") return await handleGetLogReasons(request, env);
      // ──────────────────────────────────────────────────────

      return json({ ok: false, error: "Not found" }, 404, request);
    } catch (err) {
      return json({ ok: false, error: err.message }, 500, request);
    }
  },
};
