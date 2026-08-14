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
  try {
    if (guildId) {
      // تسجيل على مستوى السيرفر (فوري) - مثالي للتطوير
      await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body });
      console.log(`✅ تم تسجيل ${body.length} أمر سلاش على السيرفر ${guildId}`);
    } else {
      // تسجيل عالمي (قد يستغرق حتى ساعة للظهور)
      await rest.put(Routes.applicationCommands(clientId), { body });
      console.log(`✅ تم تسجيل ${body.length} أمر سلاش بشكل عالمي`);
    }
  } catch (err) {
    console.error('❌ فشل تسجيل أوامر السلاش:', err);
  }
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

module.exports = { loadCommandModules, deploySlashCommands, reloadAndRedeploy };
