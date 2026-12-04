# مزرعتي — مشروع HTML لإدارة مزارع الدواجن

## محتويات الملف
- `index.html`: واجهة عربية متجاوبة للموبايل والكمبيوتر.
- `styles.css`: التصميم الكحلي والذهبي.
- `app.js`: وظائف تسجيل الدخول وإدارة البيانات.
- `config.js`: مكان إعداد اتصال Supabase.
- `schema.sql`: قاعدة البيانات وسياسات العزل والصلاحيات.
- `manifest.webmanifest` و`sw.js`: أساس تثبيت الموقع كتطبيق ويب PWA.
- `assets/logo.svg`: شعار مبدئي بصيغة SVG.

## مهم قبل التشغيل
هذا مشروع ويب متصل بقاعدة بيانات سحابية، وليس ملف HTML يعمل وحده. يلزم إنشاء مشروع Supabase وربط بياناته ثم رفع الملفات على استضافة HTTPS مثل Cloudflare Pages أو Netlify.

### 1) إنشاء قاعدة البيانات
1. أنشئ مشروعاً في Supabase.
2. افتح SQL Editor.
3. انسخ محتوى `schema.sql` كاملاً وشغّله.
4. من Project Settings ثم API انسخ Project URL و anon/public key.
5. ضع القيمتين في `config.js`.
6. لا تضع `service_role` key في ملفات الموقع مطلقاً.

### 2) إنشاء حساب المدير الرئيسي
1. ارفع الموقع وشغّله على استضافة HTTPS.
2. أنشئ حسابك من شاشة «إنشاء حساب» باستخدام بريدك.
3. من Supabase افتح SQL Editor وشغّل الأمر التالي بعد استبدال البريد:
```sql
update public.profiles
set role='platform_admin'
where id=(select id from auth.users where email='YOUR_EMAIL_HERE');

insert into public.subscriptions(user_id,plan_name,starts_at,ends_at,is_active)
select id,'مالك النظام',current_date,current_date+3650,true
from auth.users where email='YOUR_EMAIL_HERE';
```
4. سجّل الخروج ثم الدخول مجدداً.

### 3) تفعيل اشتراك عميل
بعد إنشاء العميل حسابه، فعّل له الاشتراك من SQL Editor بصلاحية المالك:
```sql
insert into public.subscriptions(user_id,plan_name,starts_at,ends_at,is_active)
select id,'شهري',current_date,current_date+30,true
from auth.users where email='customer@example.com';
```
للتجديد أضف سجلاً جديداً بتاريخ انتهاء جديد. لا تمنح أي عميل صلاحية `platform_admin`.

## النشر
ارفع محتويات المجلد كما هي إلى استضافة مواقع ثابتة تدعم HTTPS. لا ترفع ملف SQL إلى مجلد عام على أنه صفحة. نفّذ SQL داخل Supabase فقط.

## حدود النسخة الحالية
- النسخة تتضمن تسجيل دخول ومخطط قاعدة بيانات وسياسات RLS لعزل سجلات المزارع، لكن يجب اختبارها بحسابين منفصلين قبل إدخال بيانات حقيقية.
- شاشة إدارة العملاء توضيحية؛ إدارة وتفعيل الاشتراكات في هذه النسخة يتم من لوحة Supabase SQL، وليس من زر داخل الواجهة.
- إضافة العمال تحتاج إنشاء حساب العامل ثم ربطه بالمزرعة في جدول `farm_members`، مثلاً:
```sql
insert into public.farm_members(farm_id,user_id,member_role)
values('FARM_UUID','WORKER_AUTH_USER_UUID','worker');
```
- لا يوجد حتى الآن دفع إلكتروني تلقائي، ولا فواتير ضريبية، ولا رسائل تذكير آلية.
- لا تضع بيانات حساسة أو مفاتيح إدارية داخل HTML/JavaScript.
- راجع الإعدادات وسياسات قاعدة البيانات مع مطور قبل التشغيل التجاري. احتفظ بنسخ احتياطية منتظمة واختبر استعادتها.
- البرنامج أداة إدارية ولا يقدم وصفات علاجية أو قرارات بيطرية.

## تثبيت على شاشة الموبايل
افتح رابط الموقع في Chrome على أندرويد ثم قائمة المتصفح ثم «إضافة إلى الشاشة الرئيسية» أو «تثبيت التطبيق» إذا ظهرت.
