/**
 * events/ready.js
 * ---------------------------------------------------------
 * يُنفَّذ مرة واحدة عند اتصال البوت بنجاح.
 * - يضبط حالة البوت (Rich Presence)
 * - يشغّل مؤقّت الأذكار كل 3 دقائق بدون تكرار حتى تنتهي القائمة
 *   ثم يعيد خلطها تلقائياً (شافل) حتى لا يظهر نفس الذكر مرتين متتاليتين بسهولة
 * ---------------------------------------------------------
 */

const { ActivityType } = require('discord.js');
const db = require('../database/db');

// قائمة أذكار متنوعة (يمكن للأدمن توسيعها لاحقاً من لوحة التحكم)
const AZKAR_LIST = [
  'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ',
  'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
  'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ',
  'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ وَأَتُوبُ إِلَيْهِ',
  'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
  'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ',
  'اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَافِيَةَ فِي الدُّنْيَا وَالْآخِرَةِ',
  'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ',
  'حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ',
  'سُبْحَانَ اللَّهِ، وَالْحَمْدُ لِلَّهِ، وَلَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ'
];

// خلط عشوائي (Fisher-Yates) لضمان عدم التكرار المباشر
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const PRESENCE_STATES = [
  { name: '🛒 MW3 Store | استخدم /done', type: ActivityType.Watching },
  { name: '🎮 يخدم عملاء MW3 Store', type: ActivityType.Playing },
  { name: '📩 افتح تذكرة للمساعدة', type: ActivityType.Listening }
];

module.exports = {
  name: 'ready',
  once: true,
  async execute(client) {
    console.log(`✅ تم تسجيل الدخول باسم: ${client.user.tag}`);

    // ----- تدوير حالة البوت -----
    let presenceIndex = 0;
    const setPresence = () => {
      const state = PRESENCE_STATES[presenceIndex % PRESENCE_STATES.length];
      client.user.setPresence({
        activities: [{ name: state.name, type: state.type }],
        status: 'online'
      });
      presenceIndex++;
    };
    setPresence();
    setInterval(setPresence, 20_000);

    // ----- مؤقّت الأذكار كل 3 دقائق (بدون تكرار حتى تُستنفد القائمة) -----
    let queue = shuffle(AZKAR_LIST);

    setInterval(async () => {
      for (const [guildId, guild] of client.guilds.cache) {
        const settings = db.getGuildSettings(guildId);
        if (!settings.azkarEnabled || !settings.azkarChannelId) continue;

        const channel = guild.channels.cache.get(settings.azkarChannelId);
        if (!channel || !channel.isTextBased()) continue;

        if (queue.length === 0) queue = shuffle(AZKAR_LIST);
        const nextAzkar = queue.pop();

        channel.send({
          embeds: [{
            color: 0x1abc9c,
            title: '📿 تذكير بالذكر',
            description: nextAzkar,
            footer: { text: 'MW3 Store | جعله الله في ميزان حسناتكم' },
            timestamp: new Date().toISOString()
          }]
        }).catch(() => {
          // تجاهل الخطأ إن لم تتوفر صلاحية الإرسال في القناة
        });
      }
    }, 3 * 60 * 1000);
  }
};
