/**
 * commands/store.js
 * ---------------------------------------------------------
 * أمر /done: يبدأ بمنشن العميل فقط، ثم يعرض قائمتين منسدلتين
 * (Select Menus) لاختيار الحزمة واللون من الحزم/الألوان المحفوظة
 * في لوحة التحكم - بدون أي كتابة يدوية لاسم الحزمة أو اللون.
 * كما يحتوي /leaderboard و /giveaway.
 * ---------------------------------------------------------
 */

const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  PermissionFlagsBits
} = require('discord.js');
const db = require('../database/db');
const { ensureStaff, isStaffMember } = require('../handlers/permissions');
const { renderTemplateEmbed, renderTemplateText } = require('../handlers/renderTemplate');

const STAR_EMOJI = '⭐';

// جلسات /done المؤقتة أثناء اختيار الحزمة/اللون: sessionId -> { guildId, staffId, customerId, priceOverride, bundleId, colorId }
// تُحذف تلقائياً بعد 10 دقائق من عدم الاستخدام لتفادي تراكمها في الذاكرة.
const doneSessions = new Map();
const SESSION_TTL_MS = 10 * 60 * 1000;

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

/**
 * يبني رسالة اختيار الحزمة/اللون (Embed + قوائم منسدلة + أزرار تأكيد/إلغاء)
 * بناءً على الحالة الحالية للجلسة. يُعاد استخدامها عند كل تحديث للاختيار.
 */
function buildDoneSelectionView(sessionId, session) {
  const bundles = db.getBundles(session.guildId);
  const colors = db.getColors(session.guildId);

  const selectedBundle = bundles.find(b => b.id === session.bundleId);
  const selectedColor = colors.find(c => c.id === session.colorId);

  const lines = [
    `العميل: <@${session.customerId}>`,
    `الحزمة المختارة: ${selectedBundle ? `**${selectedBundle.name}** (${selectedBundle.price})` : '— لم تُختر بعد —'}`,
    `اللون المختار: ${selectedColor ? `**${selectedColor.name}**${selectedColor.price ? ` (+${selectedColor.price})` : ''}` : (colors.length ? '— لم يُختر (اختياري) —' : '— لا توجد ألوان محفوظة —')}`
  ];

  const embed = new EmbedBuilder()
    .setColor(0x1abc9c)
    .setTitle('🛒 تسجيل عملية بيع جديدة')
    .setDescription(lines.join('\n'))
    .setFooter({ text: 'اختر الحزمة (واللون إن وُجد) ثم اضغط تأكيد البيع' });

  const rows = [];

  if (bundles.length > 0) {
    const bundleSelect = new StringSelectMenuBuilder()
      .setCustomId(`done_bundle_${sessionId}`)
      .setPlaceholder('📦 اختر الحزمة')
      .addOptions(bundles.slice(0, 25).map(b => ({
        label: `${b.name} — ${b.price || 0}`,
        value: b.id,
        default: b.id === session.bundleId
      })));
    rows.push(new ActionRowBuilder().addComponents(bundleSelect));
  }

  if (colors.length > 0) {
    const colorSelect = new StringSelectMenuBuilder()
      .setCustomId(`done_color_${sessionId}`)
      .setPlaceholder('🎨 اختر اللون (اختياري)')
      .addOptions(colors.slice(0, 25).map(c => ({
        label: `${c.name}${c.price ? ` (+${c.price})` : ''}`,
        value: c.id,
        default: c.id === session.colorId
      })));
    rows.push(new ActionRowBuilder().addComponents(colorSelect));
  }

  rows.push(new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`done_confirm_${sessionId}`)
      .setLabel('✅ تأكيد البيع')
      .setStyle(ButtonStyle.Success)
      .setDisabled(!selectedBundle && bundles.length > 0),
    new ButtonBuilder()
      .setCustomId(`done_cancel_${sessionId}`)
      .setLabel('❌ إلغاء')
      .setStyle(ButtonStyle.Danger)
  ));

  return { embeds: [embed], components: rows };
}

/**
 * ينشئ جلسة /done جديدة ويعيد محتوى الرد الأولي (تُستخدم من أمر السلاش
 * والأمر النصي !done على حد سواء حتى تبقى تجربة الاستخدام موحّدة).
 */
function startDoneSession({ guildId, staffId, customerId, priceOverride }) {
  const sessionId = `${staffId}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const session = { guildId, staffId, customerId, priceOverride: priceOverride ?? null, bundleId: null, colorId: null };
  doneSessions.set(sessionId, session);

  setTimeout(() => doneSessions.delete(sessionId), SESSION_TTL_MS);

  const bundles = db.getBundles(guildId);
  if (bundles.length === 0) {
    doneSessions.delete(sessionId);
    return { error: '❌ لا توجد أي حزم محفوظة بعد. أضف حزماً أولاً من تبويب "🛒 الحزم والألوان" في لوحة التحكم.' };
  }

  return { sessionId, ...buildDoneSelectionView(sessionId, session) };
}

/**
 * يُتمّم عملية البيع فعلياً بعد اكتمال الاختيار: يسجّل البيع، يرسل
 * الإيصال، يمنح رتبة العميل، ويرسل رسالة الشكر مع أزرار التقييم.
 */
async function finalizeSale({ guild, staffId, customerId, bundle, color, price }) {
  const settings = db.getGuildSettings(guild.id);
  const customer = await guild.client.users.fetch(customerId).catch(() => null);

  const sale = db.addSale({
    guildId: guild.id,
    staffId,
    customerId,
    bundle: bundle ? bundle.name : 'غير محدد',
    color: color ? color.name : 'غير محدد',
    price
  });

  const receiptVars = {
    staff: `<@${staffId}>`,
    customer: `<@${customerId}>`,
    bundle: bundle ? bundle.name : 'غير محدد',
    color: color ? color.name : 'غير محدد',
    price: `${price}`
  };

  const receiptEmbed = renderTemplateEmbed(guild.id, 'doneReceipt', receiptVars)
    .setFooter({ text: `MW3 Store | رقم العملية: ${sale.id}` })
    .setTimestamp();

  if (customer) receiptEmbed.setThumbnail(customer.displayAvatarURL());

  const receiptImage = (bundle && bundle.imageUrl) || (color && color.imageUrl);
  if (receiptImage && !receiptEmbed.data.image) receiptEmbed.setImage(receiptImage);

  if (settings.logChannelId) {
    const logChannel = guild.channels.cache.get(settings.logChannelId);
    if (logChannel) await logChannel.send({ embeds: [receiptEmbed] });
  }

  if (settings.customerRoleId) {
    const member = await guild.members.fetch(customerId).catch(() => null);
    if (member) await member.roles.add(settings.customerRoleId).catch(() => {});
  }

  if (customer) {
    const dmEmbed = renderTemplateEmbed(guild.id, 'doneDM', { bundle: bundle ? bundle.name : 'غير محدد' });
    if (bundle && bundle.imageUrl && !dmEmbed.data.image) dmEmbed.setImage(bundle.imageUrl);
    await customer.send({ embeds: [dmEmbed], components: [buildRatingRow(sale.id)] }).catch(() => {});
  }

  return sale;
}

module.exports = {
  buildRatingRow,
  startDoneSession,
  finalizeSale,

  data: [
    new SlashCommandBuilder()
      .setName('done')
      .setDescription('تسجيل عملية بيع - منشن العميل ثم اختر الحزمة/اللون من قائمة')
      .addUserOption(opt =>
        opt.setName('العميل').setDescription('العميل الذي تم بيعه').setRequired(true))
      .addNumberOption(opt =>
        opt.setName('السعر').setDescription('سعر مخصص (اختياري - يتجاوز سعر الحزمة/اللون المحفوظ)').setRequired(false))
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

    if (commandName === 'done') {
      const customer = interaction.options.getUser('العميل');
      const priceOverride = interaction.options.getNumber('السعر');

      const result = startDoneSession({
        guildId: guild.id,
        staffId: interaction.user.id,
        customerId: customer.id,
        priceOverride
      });

      if (result.error) {
        return interaction.reply({ content: result.error, ephemeral: true });
      }

      return interaction.reply({ embeds: result.embeds, components: result.components, ephemeral: true });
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

  /* ============ معالجة تفاعلات تدفّق /done (قوائم الاختيار + أزرار التأكيد/الإلغاء) ============ */
  async handleDoneComponent(interaction) {
    const id = interaction.customId;
    const sessionId = id.replace(/^done_(bundle|color|confirm|cancel)_/, '');
    const session = doneSessions.get(sessionId);

    if (!session) {
      return interaction.reply({ content: '⌛ انتهت صلاحية هذه العملية. استخدم /done مرة أخرى.', ephemeral: true });
    }

    // التأكد أن من يتفاعل هو نفس من بدأ العملية أو أحد أعضاء الإدارة
    if (interaction.user.id !== session.staffId && !isStaffMember(interaction.member, session.guildId)) {
      return interaction.reply({ content: '⛔ هذه العملية ليست لك.', ephemeral: true });
    }

    if (id.startsWith('done_bundle_')) {
      session.bundleId = interaction.values[0];
      const view = buildDoneSelectionView(sessionId, session);
      return interaction.update(view);
    }

    if (id.startsWith('done_color_')) {
      session.colorId = interaction.values[0];
      const view = buildDoneSelectionView(sessionId, session);
      return interaction.update(view);
    }

    if (id.startsWith('done_cancel_')) {
      doneSessions.delete(sessionId);
      return interaction.update({ content: '❌ تم إلغاء عملية البيع.', embeds: [], components: [] });
    }

    if (id.startsWith('done_confirm_')) {
      const bundles = db.getBundles(session.guildId);
      const colors = db.getColors(session.guildId);
      const bundle = bundles.find(b => b.id === session.bundleId) || null;
      const color = colors.find(c => c.id === session.colorId) || null;

      if (bundles.length > 0 && !bundle) {
        return interaction.reply({ content: '❌ اختر الحزمة أولاً.', ephemeral: true });
      }

      const price = session.priceOverride ?? ((bundle ? bundle.price : 0) + (color ? color.price || 0 : 0));

      const sale = await finalizeSale({
        guild: interaction.guild,
        staffId: session.staffId,
        customerId: session.customerId,
        bundle,
        color,
        price
      });

      doneSessions.delete(sessionId);

      return interaction.update({
        content: `✅ تم تسجيل عملية البيع بنجاح للعميل <@${session.customerId}> (رقم العملية: ${sale.id}).`,
        embeds: [],
        components: []
      });
    }
  },

  /* معالجة ضغط أزرار التقييم (يُستدعى من events/interactionCreate.js) */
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
      content: renderTemplateText(guildId, 'ratingThanks', { stars: STAR_EMOJI.repeat(stars) }) || `شكراً لك! تم تسجيل تقييمك: ${STAR_EMOJI.repeat(stars)}`,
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
