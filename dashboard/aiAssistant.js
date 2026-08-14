/**
 * dashboard/aiAssistant.js
 * ---------------------------------------------------------
 * مساعد الأكواد بالذكاء الاصطناعي (Google Gemini):
 * يستقبل طلب بالعربية من لوحة التحكم، يطلب من Gemini كتابة
 * "أمر سلاش" جديد متوافق مع بنية هذا المشروع (نفس شكل ملفات commands/)،
 * يحفظه كملف جديد، ثم يعيد تحميل الأوامر ونشرها فوراً.
 *
 * ملاحظة أمنية: هذه الميزة تنفّذ كوداً تم توليده تلقائياً على خادم
 * البوت الخاص بالمالك نفسه (وليس على بيانات مستخدمين خارجيين)،
 * لذلك تُعرض دائماً نتيجة الكود المُولَّد للمراجعة قبل حفظه فعلياً،
 * ويُنصح بمراجعته يدوياً في بيئة إنتاجية حساسة.
 * ---------------------------------------------------------
 */

const fs = require('fs');
const path = require('path');
const { GoogleGenAI } = require('@google/genai');

const COMMANDS_DIR = path.join(__dirname, '..', 'commands');

const SYSTEM_INSTRUCTIONS = `
أنت مساعد برمجي متخصص في بناء أوامر Discord.js v14 لمشروع "MW3 Store".
يجب أن يتبع كل كود تولّده هذا الشكل بالضبط (CommonJS):

const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: [
    new SlashCommandBuilder()
      .setName('اسم_الامر_بالانجليزية_lowercase')
      .setDescription('وصف بالعربية')
      // خيارات إضافية إن لزم
  ],
  async execute(interaction) {
    // منطق الأمر هنا، بالرد على المستخدم بالعربية عبر interaction.reply
  }
};

القواعد:
- استخدم فقط الحزم المتوفرة أصلاً: discord.js.
- يمكنك استخدام require('../database/db') للوصول لقاعدة البيانات إذا احتجت (نفس الدوال الموجودة فيها فقط).
- لا تفترض وجود ملفات أو متغيرات غير موجودة في المشروع.
- أعد الكود فقط بدون أي شرح إضافي أو Markdown.
`.trim();

function getClient() {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY غير مضبوط. أضفه في متغيرات البيئة لتفعيل مساعد الذكاء الاصطناعي.');
  }
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
}

/**
 * يولّد كود أمر جديد بناءً على طلب المستخدم دون حفظه بعد.
 */
async function generateCommandCode(promptArabic) {
  const ai = getClient();

  const response = await ai.models.generateContent({
    model: 'gemini-2.0-flash',
    contents: [
      { role: 'user', parts: [{ text: `${SYSTEM_INSTRUCTIONS}\n\nطلب المستخدم:\n${promptArabic}` }] }
    ]
  });

  let code = response.text || '';
  // تنظيف أي أسوار Markdown قد يضيفها النموذج رغم التعليمات
  code = code.replace(/```(javascript|js)?/g, '').trim();
  return code;
}

/**
 * يحفظ الكود المولَّد كملف أمر جديد في commands/.
 * يُعيد اسم الملف الناتج.
 */
function saveGeneratedCommand(code, suggestedName) {
  const safeName = (suggestedName || 'ai_command')
    .toLowerCase()
    .replace(/[^a-z0-9_\-]/g, '_')
    .slice(0, 40);

  const fileName = `ai_${safeName}_${Date.now().toString(36)}.js`;
  const filePath = path.join(COMMANDS_DIR, fileName);

  fs.writeFileSync(filePath, code, 'utf-8');
  return fileName;
}

/**
 * فحص أساسي جداً للتأكد أن الكود المولّد على الأقل صالح بنيوياً (syntax)
 * قبل حفظه، لتجنّب تعطيل تحميل بقية الأوامر عند إعادة التشغيل.
 */
function validateSyntax(code) {
  try {
    // eslint-disable-next-line no-new-func
    new Function(code);
    return { valid: true };
  } catch (err) {
    return { valid: false, error: err.message };
  }
}

module.exports = { generateCommandCode, saveGeneratedCommand, validateSyntax, COMMANDS_DIR };
