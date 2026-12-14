-- تصحيح مرة واحدة (قرار أحمد 14-12-2026، خيار 2) — صفوف metafields_change القديمة
-- بتاعة order_cancel من غير sourceTool/metafieldKey/newValue.
-- قاعدة البيانات: ecommoda-dev-logs
--
-- الترتيب:
--   ١) انشر Worker v2.14.0 الأول (وإلا صفوف جديدة بالشكل القديم هتتكتب بعد التصحيح).
--   ٢) سجّل Time Travel bookmark:  wrangler d1 time-travel info ecommoda-dev-logs
--   ٣) شغّل الـ SELECT (أ) وتأكد إن العدد ≈ 3,985 + اللي اتضاف من 14-12 لحد النشر.
--   ٤) شغّل الـ UPDATE (ب)، وبعدها (أ) لازم يرجّع 0، و(ج) للتحقق.
--   الـ UPDATE idempotent: شرط sourceTool IS NULL بيمنع تشغيله مرتين على نفس الصف.

-- (أ) عدّ المرشّحين
SELECT COUNT(*) AS candidates
FROM logs
WHERE tool = 'metafields_change'
  AND json_extract(extra, '$.source') = 'order_cancel'
  AND json_extract(extra, '$.sourceTool') IS NULL;

-- (ب) التصحيح
UPDATE logs
SET extra = json_set(
      extra,
      '$.sourceTool',   'order_cancel',
      '$.metafieldKey', json_extract(extra, '$.metafield.key'),
      '$.newValue',     json_extract(extra, '$.metafield.value')
    )
WHERE tool = 'metafields_change'
  AND json_extract(extra, '$.source') = 'order_cancel'
  AND json_extract(extra, '$.sourceTool') IS NULL
  AND json_extract(extra, '$.metafield.key') IS NOT NULL;

-- (ج) تحقق — لازم 0 صف بعد التصحيح
SELECT COUNT(*) AS still_unfixed
FROM logs
WHERE tool = 'metafields_change'
  AND json_extract(extra, '$.source') = 'order_cancel'
  AND (json_extract(extra, '$.sourceTool') IS NULL
       OR json_extract(extra, '$.metafieldKey') IS NULL);
