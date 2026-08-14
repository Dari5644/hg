/**
 * commands/store.js
 * ---------------------------------------------------------
 * أمر /done: تسجيل عملية بيع، إرسال إيصال في قناة السجلات،
 * إرسال رسالة خاصة للعميل تحتوي أزرار تقييم (1-5 نجوم)،
 * وأمر /giveaway لاختيار فائز عشوائي من قائمة المشترين.
 * ---------------------------------------------------------
 */

const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits
} = require('discord.js');
const db = require('../database/db');
const { ensureStaff } = require('../handlers/permissions');

const STAR_EMOJI = '⭐';

function buildRatingRow(saleId) {
  const row = new ActionRowBuilder();
  for (let i = 1; i <= 5; i++) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`rate_${saleId}_${i}`)
        .setLabel(`${i}`)
        .setEmoji(STAR_EMOJI)
        .setStyle(ButtonStyle.Secondary)
    );
  }
  return row;
}

module.exports = {
  data: [
    new SlashCommandBuilder()
      .setName('done')
      .setDescription('تسجيل عملية بيع مكتملة وإشعار العميل')
      .addUserOption(opt =>
        opt.setName('العميل').setDescription('العميل الذي تم بيعه').setRequired(true))
      .addStringOption(opt =>
        opt.setName('الحزمة').setDescription('اسم الحزمة (Bundle)').setRequired(true))
      .addStringOption(opt =>
        opt.setName('اللون').setDescription('اللون المطلوب').setRequired(false))
      .addNumberOption(opt =>
        opt.setName('السعر').setDescription('سعر العملية').setRequired(false))
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),

    new SlashCommandBuilder()
      .setName('leaderboard')
      .setDescription('عرض قائمة أفضل الموظفين مبيعاً'),

    new SlashCommandBuilder()
      .setName('giveaway')
      .setDescription('اختيار فائز/فائزين عشوائياً من بين المشترين')
      .addIntegerOption(opt =>
        opt.setName('العدد').setDescription('عدد الفائزين المراد اختيارهم (افتراضي: 1)').setRequired(false))
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
  ],

  async execute(interaction) {
    const { commandName, guild } = interaction;

    // كل أوامر المتجر (/done /giveaway) مخصصة للإدارة فقط - /leaderboard متاح للجميع
    if (commandName !== 'leaderboard') {
      if (!(await ensureStaff(interaction))) return;
    }

    const settings = db.getGuildSettings(guild.id);

    if (commandName === 'done') {
      const customer = interaction.options.getUser('العميل');
      const bundle = interaction.options.getString('الحزمة');
      const color = interaction.options.getString('اللون') || 'غير محدد';
      const price = interaction.options.getNumber('السعر') || 0;

      const sale = db.addSale({
        guildId: guild.id,
        staffId: interaction.user.id,
        customerId: customer.id,
        bundle,
        color,
        price
      });

      // إيصال في قناة السجلات - فاصل بحرف I كما هو مطلوب
      const receiptLine =
        `المشرف: ${interaction.user} I العميل: ${customer} I الحزمة: ${bundle} I اللون: ${color}` +
        (price ? ` I السعر: ${price}` : '');

      const receiptEmbed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle('✅ عملية بيع جديدة')
        .setDescription(receiptLine)
        .setThumbnail(customer.displayAvatarURL())
        .setFooter({ text: `MW3 Store | رقم العملية: ${sale.id}` })
        .setTimestamp();

      if (settings.logChannelId) {
        const logChannel = guild.channels.cache.get(settings.logChannelId);
        if (logChannel) await logChannel.send({ embeds: [receiptEmbed] });
      }

      // منح رتبة العميل تلقائياً إن كانت مضبوطة
      if (settings.customerRoleId) {
        const member = await guild.members.fetch(customer.id).catch(() => null);
        if (member) await member.roles.add(settings.customerRoleId).catch(() => {});
      }

      // رسالة خاصة للعميل مع أزرار التقييم
      const dmEmbed = new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle('شكراً لتسوقك من MW3 Store 🛍️')
        .setDescription(
          `تم تسليم طلبك بنجاح (${bundle}).\n` +
          `نتمنى أن تكون تجربتك ممتازة معنا 🌟\n\n` +
          `يرجى تقييم الخدمة من 1 إلى 5 نجوم بالضغط على الأزرار أدناه:`
        );

      await customer.send({ embeds: [dmEmbed], components: [buildRatingRow(sale.id)] }).catch(() => {
        // العميل مغلق الخاص - نتجاهل بصمت
      });

      return interaction.reply({ content: `✅ تم تسجيل عملية البيع بنجاح للعميل ${customer}.`, ephemeral: true });
    }

    if (commandName === 'leaderboard') {
      const leaderboard = db.getStaffLeaderboard(guild.id).slice(0, 10);
      if (leaderboard.length === 0) {
        return interaction.reply({ content: 'لا توجد بيانات مبيعات حتى الآن.', ephemeral: true });
      }

      const lines = await Promise.all(leaderboard.map(async (entry, idx) => {
        const member = await guild.members.fetch(entry.staffId).catch(() => null);
        const name = member ? member.user.tag : `مستخدم غير معروف (${entry.staffId})`;
        const medal = ['🥇', '🥈', '🥉'][idx] || `#${idx + 1}`;
        return `${medal} **${name}** — ${entry.total} عملية بيع`;
      }));

      const embed = new EmbedBuilder()
        .setColor(0x3498db)
        .setTitle('🏆 قائمة الصدارة - أفضل الموظفين مبيعاً')
        .setDescription(lines.join('\n'))
        .setTimestamp();

      return interaction.reply({ embeds: [embed] });
    }

    if (commandName === 'giveaway') {
      const sales = db.getSalesByGuild(guild.id);
      const uniqueBuyers = [...new Set(sales.map(s => s.customerId))];
      const winnerCount = Math.min(
        interaction.options.getInteger('العدد') || 1,
        uniqueBuyers.length
      );

      if (uniqueBuyers.length === 0) {
        return interaction.reply({ content: 'لا يوجد مشترون مسجلون بعد لإجراء السحب.', ephemeral: true });
      }

      // اختيار عشوائي بدون تكرار (Fisher-Yates جزئي)
      const pool = [...uniqueBuyers];
      const winners = [];
      for (let i = 0; i < winnerCount; i++) {
        const idx = Math.floor(Math.random() * pool.length);
        winners.push(pool.splice(idx, 1)[0]);
      }

      const embed = new EmbedBuilder()
        .setColor(0xe67e22)
        .setTitle(`🎉 سحب عشوائي بين المشترين (${winnerCount} فائز)`)
        .setDescription(
          winners.map((id, i) => `${i + 1}. <@${id}> 🎊`).join('\n') +
          `\n\nمن أصل ${uniqueBuyers.length} مشترٍ مسجل.`
        )
        .setTimestamp();

      return interaction.reply({ embeds: [embed] });
    }
  },

  // معالجة ضغط أزرار التقييم (يُستدعى من events/interactionCreate.js)
  async handleRatingButton(interaction) {
    const [, saleId, starsStr] = interaction.customId.split('_');
    const stars = parseInt(starsStr, 10);

    // نبحث عن السيرفر عبر أول سيرفر مشترك بين البوت والعميل بما أن هذا يحدث في الخاص
    const mutualGuild = interaction.client.guilds.cache.find(g => g.members.cache.has(interaction.user.id))
      || interaction.client.guilds.cache.first();

    const guildId = mutualGuild ? mutualGuild.id : 'unknown';

    const review = db.addReview({
      guildId,
      customerId: interaction.user.id,
      staffId: null,
      stars
    });

    await interaction.update({
      content: `شكراً لك! تم تسجيل تقييمك: ${STAR_EMOJI.repeat(stars)}`,
      embeds: [],
      components: []
    });

    // إرسال التقييم لغرفة الفيدباك إن كانت مضبوطة
    if (mutualGuild) {
      const settings = db.getGuildSettings(mutualGuild.id);
      if (settings.feedbackChannelId) {
        const feedbackChannel = mutualGuild.channels.cache.get(settings.feedbackChannelId);
        if (feedbackChannel) {
          feedbackChannel.send({
            embeds: [new EmbedBuilder()
              .setColor(0xf1c40f)
              .setTitle('⭐ تقييم جديد من عميل')
              .setDescription(`العميل: <@${interaction.user.id}>\nالتقييم: ${STAR_EMOJI.repeat(stars)} (${stars}/5)`)
              .setTimestamp()]
          }).catch(() => {});
        }
      }
    }

    return review;
  }
};
