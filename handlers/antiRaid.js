/**
 * handlers/antiRaid.js
 * ---------------------------------------------------------
 * حماية بسيطة وفعالة من السبام والريد:
 * - Anti-Spam: تتبّع عدد رسائل كل مستخدم خلال نافذة زمنية قصيرة،
 *   وإسكاته تلقائياً عند تجاوز الحد.
 * - Anti-Raid: تتبّع سرعة انضمام الأعضاء الجدد، وإرسال تنبيه للإداريين
 *   عند اكتشاف نمط انضمام جماعي مشبوه (احتمال بوتات/ريد).
 * ---------------------------------------------------------
 */

const { EmbedBuilder } = require('discord.js');
const db = require('../database/db');

const SPAM_WINDOW_MS = 6_000;   // النافذة الزمنية لعد الرسائل
const SPAM_MAX_MESSAGES = 6;    // أقصى عدد رسائل مسموح خلال النافذة
const SPAM_TIMEOUT_MS = 5 * 60_000; // مدة الإسكات عند تجاوز الحد

const RAID_WINDOW_MS = 10_000;  // نافذة رصد الانضمام الجماعي
const RAID_JOIN_THRESHOLD = 6;  // عدد الانضمامات المريبة خلال النافذة

const messageCounters = new Map(); // userId -> [timestamps]
const joinTimestamps = [];

function registerAntiSpam(client) {
  client.on('messageCreate', async (message) => {
    if (!message.guild || message.author.bot) return;

    const key = `${message.guild.id}:${message.author.id}`;
    const now = Date.now();
    const timestamps = (messageCounters.get(key) || []).filter(t => now - t < SPAM_WINDOW_MS);
    timestamps.push(now);
    messageCounters.set(key, timestamps);

    if (timestamps.length > SPAM_MAX_MESSAGES) {
      messageCounters.set(key, []); // تصفير بعد الإجراء
      const member = message.member;
      if (member && member.moderatable) {
        await member.timeout(SPAM_TIMEOUT_MS, 'سبام تلقائي مكتشف (Anti-Spam)').catch(() => {});
        message.channel.send({
          embeds: [new EmbedBuilder()
            .setColor(0xe74c3c)
            .setDescription(`🛡️ تم إسكات ${member} تلقائياً بسبب إرسال رسائل بشكل مفرط.`)]
        }).catch(() => {});
      }
    }
  });
}

function registerAntiRaid(client) {
  client.on('guildMemberAdd', async (member) => {
    const now = Date.now();
    joinTimestamps.push(now);

    // إبقاء آخر الانضمامات فقط ضمن النافذة الزمنية
    while (joinTimestamps.length && now - joinTimestamps[0] > RAID_WINDOW_MS) {
      joinTimestamps.shift();
    }

    if (joinTimestamps.length >= RAID_JOIN_THRESHOLD) {
      const settings = db.getGuildSettings(member.guild.id);
      const alertChannel = settings.logChannelId ? member.guild.channels.cache.get(settings.logChannelId) : null;
      if (alertChannel) {
        alertChannel.send({
          embeds: [new EmbedBuilder()
            .setColor(0xff0000)
            .setTitle('🚨 تنبيه احتمال هجوم ريد (Raid)')
            .setDescription(`تم رصد ${joinTimestamps.length} انضمام خلال ${RAID_WINDOW_MS / 1000} ثانية.\nيُنصح بتفعيل وضع القفل (Lockdown) يدوياً إذا لزم الأمر.`)
            .setTimestamp()]
        }).catch(() => {});
      }
    }
  });
}

module.exports = { registerAntiSpam, registerAntiRaid };
