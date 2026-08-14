/**
 * index.js
 * ---------------------------------------------------------
 * نقطة الدخول الرئيسية: تهيئة بوت الديسكورد + قاعدة البيانات
 * + لوحة تحكم الويب (Express) بشكل متزامن.
 * ---------------------------------------------------------
 */

require('dotenv').config();

const { Client, GatewayIntentBits, Partials, Collection } = require('discord.js');
const fs = require('fs');
const path = require('path');

const db = require('./database/db');
const { loadCommandModules, deploySlashCommands } = require('./handlers/loadCommands');
const { loadPrefixCommands } = require('./handlers/loadPrefixCommands');
const { registerPrefixHandler } = require('./handlers/prefixHandler');
const { registerAntiSpam, registerAntiRaid } = require('./handlers/antiRaid');
const { registerAutoResponder } = require('./handlers/autoResponder');
const { registerTicketPanelHandlers } = require('./handlers/ticketPanels');
const logsBundle = require('./events/logs');
const startDashboard = require('./dashboard/server');

const REQUIRED_ENV = ['BOT_TOKEN', 'CLIENT_ID'];
for (const key of REQUIRED_ENV) {
  if (!process.env[key]) {
    console.error(`❌ متغير البيئة المطلوب مفقود: ${key}. تحقق من ملف .env أو Replit Secrets.`);
    process.exit(1);
  }
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.DirectMessages
  ],
  partials: [Partials.Channel, Partials.Message]
});

/* ------------------ تحميل الأوامر ------------------ */
const { collection, slashBodies } = loadCommandModules();
client.commands = collection;

/* ------------------ تحميل الأوامر النصية (Prefix Commands) ------------------ */
client.prefixCommands = loadPrefixCommands();

/* ------------------ تحميل الأحداث (events/) ------------------ */
const eventsPath = path.join(__dirname, 'events');
for (const file of fs.readdirSync(eventsPath).filter(f => f.endsWith('.js'))) {
  const event = require(path.join(eventsPath, file));
  if (event.name === 'logsBundle') continue; // يُسجَّل بشكل خاص أدناه
  if (event.once) {
    client.once(event.name, (...args) => event.execute(...args, client));
  } else {
    client.on(event.name, (...args) => event.execute(...args, client));
  }
}

// تسجيل حزمة السجلات (تعديل/حذف رسائل، حركة صوتية...)
logsBundle.register(client);

// الحماية من السبام والريد
registerAntiSpam(client);
registerAntiRaid(client);

// الردود التلقائية
registerAutoResponder(client);

// الأوامر النصية (Prefix Commands) - متاحة لكل الأعضاء
registerPrefixHandler(client);

// معالجة لوحات التذاكر الديناميكية (المُنشأة من لوحة التحكم)
registerTicketPanelHandlers(client);

/* ------------------ تسجيل الدخول وبدء التشغيل ------------------ */
(async () => {
  await deploySlashCommands({
    token: process.env.BOT_TOKEN,
    clientId: process.env.CLIENT_ID,
    guildId: process.env.GUILD_ID || null,
    body: slashBodies
  });

  await client.login(process.env.BOT_TOKEN);

  // تشغيل لوحة تحكم الويب وتمرير عميل الديسكورد إليها للتحكم المباشر
  const port = process.env.PORT || 3000;
  startDashboard(client, db).listen(port, () => {
    console.log(`🌐 لوحة التحكم تعمل الآن على المنفذ ${port}`);
  });
})().catch(err => {
  console.error('❌ فشل بدء تشغيل النظام:', err);
  process.exit(1);
});

process.on('unhandledRejection', (err) => console.error('❌ Unhandled Rejection:', err));
process.on('uncaughtException', (err) => console.error('❌ Uncaught Exception:', err));
