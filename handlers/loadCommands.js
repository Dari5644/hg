/**
 * handlers/loadCommands.js
 * ---------------------------------------------------------
 * يحمّل كل ملفات الأوامر من مجلد commands/، يجهّز خريطة
 * client.commands للتنفيذ السريع، ويسجّل أوامر السلاش لدى ديسكورد.
 * ---------------------------------------------------------
 */

const fs = require('fs');
const path = require('path');
const { REST, Routes, Collection } = require('discord.js');

// حالة آخر عملية نشر لأوامر السلاش - تُعرض في تبويب التشخيص بلوحة التحكم
// حتى يسهل معرفة سبب عدم ظهور الأوامر دون الحاجة لقراءة اللوقز (logs) يدوياً
const deployStatus = {
  lastAttemptAt: null,
  ok: null,
  error: null,
  count: 0,
  mode: null, // 'guild' | 'global'
  clientId: null,
  guildId: null
};

function loadCommandModules() {
  const commandsPath = path.join(__dirname, '..', 'commands');
  const files = fs.readdirSync(commandsPath).filter(f => f.endsWith('.js'));

  const collection = new Collection();
  const slashBodies = [];

  for (const file of files) {
    const mod = require(path.join(commandsPath, file));
    const defs = Array.isArray(mod.data) ? mod.data : [mod.data];

    for (const def of defs) {
      const json = def.toJSON();
      collection.set(json.name, mod); // كل تعريفات الملف تشير لنفس المعالج execute()
      slashBodies.push(json);
    }
  }

  return { collection, slashBodies };
}

async function deploySlashCommands({ token, clientId, guildId, body }) {
  const rest = new REST({ version: '10' }).setToken(token);

  deployStatus.lastAttemptAt = new Date().toISOString();
  deployStatus.clientId = clientId;
  deployStatus.guildId = guildId || null;
  deployStatus.mode = guildId ? 'guild' : 'global';
  deployStatus.count = body.length;

  try {
    if (guildId) {
      // تسجيل على مستوى السيرفر (فوري خلال ثوانٍ) - مثالي للتطوير والاستخدام العادي
      await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body });
      console.log(`✅ تم تسجيل ${body.length} أمر سلاش على السيرفر ${guildId}`);
    } else {
      // تسجيل عالمي (قد يستغرق حتى ساعة كاملة للظهور على كل السيرفرات)
      await rest.put(Routes.applicationCommands(clientId), { body });
      console.log(`✅ تم تسجيل ${body.length} أمر سلاش بشكل عالمي (قد يستغرق دقائق حتى ساعة للظهور)`);
    }
    deployStatus.ok = true;
    deployStatus.error = null;
  } catch (err) {
    // أسباب شائعة جداً لفشل هذا الاستدعاء: CLIENT_ID خاطئ، أو التوكن غير صالح، أو
    // أن البوت أُضيف للسيرفر برابط دعوة لا يتضمن صلاحية "applications.commands".
    deployStatus.ok = false;
    deployStatus.error = err.message || String(err);
    console.error('❌ فشل تسجيل أوامر السلاش:', err);
  }

  return { ...deployStatus };
}

function getDeployStatus() {
  return { ...deployStatus };
}

/**
 * يُستخدم من لوحة التحكم بعد أن يقوم مساعد Gemini بإضافة أمر جديد:
 * يعيد قراءة كل ملفات commands/ من القرص (مع مسح الكاش) ثم يعيد
 * تسجيل ونشر أوامر السلاش دون الحاجة لإعادة تشغيل العملية بالكامل.
 */
async function reloadAndRedeploy(client) {
  const commandsPath = path.join(__dirname, '..', 'commands');
  const files = fs.readdirSync(commandsPath).filter(f => f.endsWith('.js'));

  // مسح الكاش الخاص بـ require لكل ملفات الأوامر لضمان تحميل النسخة الجديدة
  for (const file of files) {
    const fullPath = path.join(commandsPath, file);
    delete require.cache[require.resolve(fullPath)];
  }

  const { collection, slashBodies } = loadCommandModules();
  client.commands = collection;

  await deploySlashCommands({
    token: process.env.BOT_TOKEN,
    clientId: process.env.CLIENT_ID,
    guildId: process.env.GUILD_ID || null,
    body: slashBodies
  });

  return { count: slashBodies.length, names: slashBodies.map(b => b.name) };
}

module.exports = { loadCommandModules, deploySlashCommands, reloadAndRedeploy, getDeployStatus };
