# ======================================================
# MW3 Store - Dockerfile
# صورة إنتاجية جاهزة لتشغيل بوت الديسكورد ولوحة التحكم
# ======================================================

FROM node:18-slim

# تثبيت أدوات البناء اللازمة لبعض الحزم الأصلية (sqlite3 + canvas لبطاقات الترحيب)
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    build-essential \
    libcairo2-dev \
    libpango1.0-dev \
    libjpeg-dev \
    libgif-dev \
    librsvg2-dev \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# نسخ ملفات الحزم أولاً للاستفادة من الكاش عند البناء
COPY package*.json ./
RUN npm install --omit=dev

# نسخ باقي ملفات المشروع
COPY . .

# إنشاء مجلدات التخزين الدائم إن لم تكن موجودة
RUN mkdir -p database/data public/uploads

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

# فحص صحة الحاوية
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD node -e "require('http').get('http://localhost:3000/health', r => process.exit(r.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))"

CMD ["node", "index.js"]
