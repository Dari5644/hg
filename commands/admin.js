/**
 * commands/admin.js
 * ---------------------------------------------------------
 * أوامر إدارية: تايم أوت، حظر، التقديمات الوظيفية (قبول/رفض/بلاك ليست)،
 * وحساب الضريبة (room text).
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

module.exports = {
  data: [
    new SlashCommandBuilder()
      .setName('timeout')
      .setDescription('إسكات عضو لمدة محددة (بالدقائق)')
      .addUserOption(opt => opt.setName('العضو').setDescription('العضو').setRequired(true))
      .addIntegerOption(opt => opt.setName('المدة').setDescription('المدة بالدقائق').setRequired(true))
      .addStringOption(opt => opt.setName('السبب').setDescription('سبب الإسكات').setRequired(false))
      .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),

    new SlashCommandBuilder()
      .setName('ban')
      .setDescription('حظر عضو من السيرفر')
      .addUserOption(opt => opt.setName('العضو').setDescription('العضو').setRequired(true))
      .addStringOption(opt => opt.setName('السبب').setDescription('سبب الحظر').setRequired(false))
      .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),

    new SlashCommandBuilder()
      .setName('apply')
      .setDescription('التقديم على وظيفة داخل فريق العمل')
      .addStringOption(opt => opt.setName('لماذا-تريد-الانضمام').setDescription('إجابتك').setRequired(true))
      .addStringOption(opt => opt.setName('خبرتك-السابقة').setDescription('إجابتك').setRequired(true)),

    new SlashCommandBuilder()
      .setName('tax')
      .setDescription('حساب الضريبة على مبلغ معين')
      .addNumberOption(opt => opt.setName('المبلغ').setDescription('المبلغ الأساسي').setRequired(true))
  ],

  async execute(interaction) {
    const { commandName, guild } = interaction;

    // /apply متاح لكل الأعضاء (تقديم وظيفي) - الباقي (تايم أوت، حظر، ضريبة) إداري فقط
    if (commandName !== 'apply') {
      if (!(await ensureStaff(interaction))) return;
    }

    if (commandName === 'timeout') {
      const user = interaction.options.getUser('العضو');
      const minutes = interaction.options.getInteger('المدة');
      const reason = interaction.options.getString('السبب') || 'لم يُذكر سبب';

      const member = await guild.members.fetch(user.id).catch(() => null);
      if (!member) return interaction.reply({ content: '❌ لم يتم العثور على العضو.', ephemeral: true });

      await member.timeout(minutes * 60 * 1000, reason);
      return interaction.reply({
        embeds: [new EmbedBuilder()
          .setColor(0xe67e22)
          .setDescription(`🔇 تم إسكات ${user} لمدة ${minutes} دقيقة.\nالسبب: ${reason}`)]
      });
    }

    if (commandName === 'ban') {
      const user = interaction.options.getUser('العضو');
      const reason = interaction.options.getString('السبب') || 'لم يُذكر سبب';

      await guild.members.ban(user.id, { reason });
      return interaction.reply({
        embeds: [new EmbedBuilder()
          .setColor(0xe74c3c)
          .setDescription(`🔨 تم حظر ${user}.\nالسبب: ${reason}`)]
      });
    }

    if (commandName === 'apply') {
      const settings = db.getGuildSettings(guild.id);
      const answers = {
        'لماذا تريد الانضمام': interaction.options.getString('لماذا-تريد-الانضمام'),
        'خبرتك السابقة': interaction.options.getString('خبرتك-السابقة')
      };

      const application = db.addApplication({ guildId: guild.id, userId: interaction.user.id, answers });

      const embed = new EmbedBuilder()
        .setColor(0x9b59b6)
        .setTitle('📋 طلب توظيف جديد')
        .setDescription(`المتقدم: ${interaction.user} I معرف الطلب: ${application.id}`)
        .addFields(
          Object.entries(answers).map(([q, a]) => ({ name: q, value: a }))
        );

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`app_accept_${application.id}`).setLabel('قبول').setEmoji('✅').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`app_reject_${application.id}`).setLabel('رفض').setEmoji('❌').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`app_blacklist_${application.id}`).setLabel('بلاك ليست').setEmoji('🚫').setStyle(ButtonStyle.Secondary)
      );

      if (settings.staffRoleId) {
        const staffChannel = settings.logChannelId ? guild.channels.cache.get(settings.logChannelId) : null;
        if (staffChannel) await staffChannel.send({ embeds: [embed], components: [row] });
      }

      return interaction.reply({ content: '✅ تم إرسال طلب التوظيف الخاص بك، سيتم مراجعته قريباً.', ephemeral: true });
    }

    if (commandName === 'tax') {
      const settings = db.getGuildSettings(guild.id);
      const amount = interaction.options.getNumber('المبلغ');
      const taxRate = settings.taxRate || 0;
      const taxValue = amount * (taxRate / 100);
      const total = amount + taxValue;

      return interaction.reply({
        embeds: [new EmbedBuilder()
          .setColor(0x3498db)
          .setTitle('🧾 حساب الضريبة')
          .setDescription(
            `المبلغ الأساسي: ${amount}\n` +
            `نسبة الضريبة: ${taxRate}%\n` +
            `قيمة الضريبة: ${taxValue.toFixed(2)}\n` +
            `**الإجمالي: ${total.toFixed(2)}**`
          )]
      });
    }
  },

  /* معالجة أزرار القبول / الرفض / البلاك ليست */
  async handleApplicationButton(interaction) {
    if (!(await ensureStaff(interaction))) return;

    const [, action, appId] = interaction.customId.split('_');
    const statusMap = { accept: 'accepted', reject: 'rejected', blacklist: 'blacklisted' };
    const status = statusMap[action];

    const application = db.updateApplication(appId, status);
    if (!application) return interaction.reply({ content: '❌ لم يتم العثور على الطلب.', ephemeral: true });

    const labels = { accepted: '✅ تم قبول الطلب', rejected: '❌ تم رفض الطلب', blacklisted: '🚫 تم وضع المتقدم في البلاك ليست' };

    await interaction.reply({ content: `${labels[status]} — بواسطة ${interaction.user}` });

    const user = await interaction.client.users.fetch(application.userId).catch(() => null);
    if (user) {
      const dmText = {
        accepted: '🎉 تهانينا! تم قبول طلب انضمامك لفريق العمل.',
        rejected: '😔 نأسف، تم رفض طلب انضمامك لفريق العمل حالياً.',
        blacklisted: '🚫 تم رفض طلبك ووضعك في القائمة السوداء للتقديمات المستقبلية.'
      }[status];
      await user.send(dmText).catch(() => {});
    }
  }
};
