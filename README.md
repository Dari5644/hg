# MW3 Store — بوت ديسكورد + لوحة تحكم ويب

نظام متكامل لإدارة متجر عبر ديسكورد: بوت مبيعات وتذاكر ولوحة تحكم ويب داكنة باللغة العربية بالكامل.

## 📁 بنية المشروع

```
mw3-store-bot/
├── index.js                  # نقطة الدخول: يشغّل البوت واللوحة معاً
├── package.json
├── Dockerfile
├── .env.example               # انسخه إلى .env واملأ القيم
├── database/
│   ├── db.js                  # طبقة قاعدة البيانات (lowdb)
│   └── data/db.json           # يُنشأ تلقائياً عند أول تشغيل
├── events/
│   ├── ready.js                # حالة البوت + الأذكار كل 3 دقائق
│   ├── interactionCreate.js    # موجّه الأوامر/الأزرار/القوائم
│   ├── guildMemberAdd.js       # الترحيب + سجل الانضمام
│   └── logs.js                 # تعديل/حذف الرسائل + الصوت
├── handlers/
│   ├── loadCommands.js         # تحميل ونشر أوامر السلاش + إعادة التحميل الحي
│   ├── antiRaid.js              # الحماية من السبام والريد
│   └── autoResponder.js        # الردود التلقائية
├── commands/
│   ├── store.js                # /done /leaderboard /giveaway
│   ├── ticket.js                # /ticket-setup /ticket-add /ticket-ban
│   ├── admin.js                 # /timeout /ban /apply /tax
│   └── levels.js                # /history
├── dashboard/
│   ├── server.js                # تطبيق Express الكامل
│   └── aiAssistant.js           # تكامل Google Gemini لتوليد أوامر جديدة
├── views/                      # قوالب EJS للوحة التحكم
└── public/                     # CSS/JS الثابتة + مجلد رفع الصور
```

## ⚙️ التشغيل محلياً

```bash
cp .env.example .env
# املأ BOT_TOKEN و CLIENT_ID و GUILD_ID (اختياري للتطوير) و GEMINI_API_KEY (اختياري)

npm install
npm start
```

البوت سيسجّل أوامر السلاش تلقائياً عند الإقلاع، ولوحة التحكم ستعمل على:
`http://localhost:3000` (أو المنفذ المحدد في PORT).

بيانات دخول اللوحة الافتراضية تُقرأ من `DASHBOARD_USERNAME` و `DASHBOARD_PASSWORD` في `.env`.

## 🐳 التشغيل عبر Docker

```bash
docker build -t mw3-store-bot .
docker run -p 3000:3000 --env-file .env mw3-store-bot
```

## 🚀 النشر على Replit

1. ارفع الملفات كمشروع Node.js.
2. أضف كل المتغيرات الموجودة في `.env.example` داخل تبويب **Secrets**.
3. زر التشغيل (Run) سينفّذ `npm start` تلقائياً حسب `package.json`.
4. استخدم رابط الويب الذي يوفره Replit للوصول للوحة التحكم.

## 🧩 نقاط توسعة مهمة (Roadmap)

هذا مشروع أساسي متكامل وقابل للتشغيل فعلياً، لكنه نقطة انطلاق وليس نهاية المطاف. أهم ما يستحق التوسعة لاحقاً في بيئة إنتاجية حقيقية:

- استبدال المصادقة البسيطة (username/password) بنظام Discord OAuth2 حقيقي لتسجيل دخول لوحة التحكم.
- استبدال `lowdb` بـ `sqlite3` أو قاعدة بيانات علائقية كاملة عند تجاوز عدد السجلات آلاف العمليات.
- إضافة اختبارات آلية (unit tests) لدوال `database/db.js` قبل الاعتماد عليها في الإنتاج.
- مراجعة كل كود يولّده مساعد Gemini قبل تطبيقه في سيرفر حقيقي — الميزة مصممة لتسريع كتابة أوامر بسيطة وليست بديلاً عن مراجعة برمجية.
- إضافة Rate Limiting على مسارات API في لوحة التحكم.
