const { Client, GatewayIntentBits, EmbedBuilder, REST, Routes, SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const fs   = require('fs');
const axios = require('axios');

// ─── Config ──────────────────────────────────────────────────────────────────

let config = JSON.parse(fs.readFileSync('./config.json', 'utf8'));

// Ensure tiktokAccounts is a string
if (!config.tiktokAccounts) config.tiktokAccounts = "";
if (Array.isArray(config.tiktokAccounts)) config.tiktokAccounts = config.tiktokAccounts.join(', ');

function getTrackedAccounts() {
  return config.tiktokAccounts.split(',').map(s => s.trim()).filter(Boolean);
}

function saveConfig() {
  fs.writeFileSync('./config.json', JSON.stringify(config, null, 2));
}

// Store the latest video IDs in memory so we don't spam the config file with state
const lastVideoIds = new Map();

// ─── Discord Client ──────────────────────────────────────────────────────────

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
  ],
});

// ─── Slash Command Definitions ───────────────────────────────────────────────

const commands = [
  new SlashCommandBuilder()
    .setName('addtiktok')
    .setDescription('Track a TikTok account for new video alerts')
    .addStringOption(opt =>
      opt.setName('username')
        .setDescription('TikTok username (without @)')
        .setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  new SlashCommandBuilder()
    .setName('removetiktok')
    .setDescription('Stop tracking a TikTok account')
    .addStringOption(opt =>
      opt.setName('username')
        .setDescription('TikTok username to remove')
        .setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  new SlashCommandBuilder()
    .setName('listtiktok')
    .setDescription('Show all tracked TikTok accounts'),

  new SlashCommandBuilder()
    .setName('checktiktok')
    .setDescription('Manually check the latest video from a TikTok account')
    .addStringOption(opt =>
      opt.setName('username')
        .setDescription('TikTok username to check')
        .setRequired(true)),

  new SlashCommandBuilder()
    .setName('setchannel')
    .setDescription('Set the channel where TikTok alerts are posted')
    .addChannelOption(opt =>
      opt.setName('channel')
        .setDescription('The channel for TikTok announcements')
        .setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
];

// ─── Urlebird (TikTok) Fetch ────────────────────────────────────────────────

async function fetchLatestTikTok(username) {
  try {
    const url = `https://www.tikwm.com/api/user/posts?unique_id=${username}&count=1`;
    const res = await axios.get(url, {
      timeout: 15000,
    });

    const data = res.data;
    
    // TikWM returns code -1 for invalid/non-existent users
    if (data.code === -1) {
      console.warn(`⚠️  TikTok user not found on TikWM: @${username}`);
      return null;
    }

    const videos = data.data?.videos || [];
    
    // Account exists but has 0 videos
    if (videos.length === 0) {
      return { id: null, isStub: true };
    }

    const v = videos[0];
    return {
      id: v.video_id,
      url: `https://www.tiktok.com/@${username}/video/${v.video_id}`,
      desc: v.title || '',
      cover: v.cover || null,
      likes: v.digg_count || 0,
      comments: v.comment_count || 0,
      views: v.play_count || 0,
      shares: v.share_count || 0,
      timestamp: v.create_time || (Date.now() / 1000),
    };
  } catch (err) {
    console.warn(`⚠️  Fetch failed for @${username}: ${err.message}`);
    return null;
  }
}

// ─── TikTok Polling ──────────────────────────────────────────────────────────

async function pollTikTok() {
  const accounts = getTrackedAccounts();
  if (accounts.length === 0) return;
  if (!config.tiktokAnnounceChannelId) return;

  for (const username of accounts) {
    try {
      const latest = await fetchLatestTikTok(username);
      if (!latest) continue; // Fetch completely failed
      if (!latest.id) continue; // They don't have any videos yet

      const previousId = lastVideoIds.get(username);

      // First run since bot restart — store baseline, don't announce
      if (!previousId) {
        lastVideoIds.set(username, latest.id);
        console.log(`📌  Baseline set for @${username}: ${latest.id}`);
        continue;
      }

      // New video detected
      if (latest.id !== previousId) {
        lastVideoIds.set(username, latest.id);
        await announceTikTok(username, latest);
      }
    } catch (err) {
      console.error(`Error polling @${username}:`, err.message);
    }

    // Delay between accounts to avoid rate limits
    await new Promise(r => setTimeout(r, 2000));
  }
}

async function announceTikTok(username, video) {
  try {
    const channel = await client.channels.fetch(config.tiktokAnnounceChannelId);
    if (!channel) return;

    const embed = new EmbedBuilder()
      .setColor('#010101')
      .setAuthor({ name: `@${username} posted on TikTok!`, iconURL: 'https://i.imgur.com/VTjYFMT.png' })
      .setTitle('🎵 New TikTok Video!')
      .setDescription(video.desc ? video.desc.slice(0, 300) : '*No caption*')
      .addFields(
        { name: '👤 TikTok', value: `[@${username}](https://www.tiktok.com/@${username})`, inline: true },
        { name: '🔗 Watch',  value: `[Click here](${video.url})`, inline: true },
      )
      .setTimestamp(video.timestamp ? new Date(video.timestamp * 1000) : new Date())
      .setFooter({ text: 'TikTok Tracker' });

    if (video.cover) embed.setImage(video.cover);

    if (video.views || video.likes) {
      embed.addFields({
        name: '📊 Stats',
        value: `👁️ ${fmtNum(video.views)}  ❤️ ${fmtNum(video.likes)}  💬 ${fmtNum(video.comments)}  🔁 ${fmtNum(video.shares || 0)}`,
        inline: false,
      });
    }

    await channel.send({ content: undefined, embeds: [embed] });
    console.log(`📢  Announced new TikTok from @${username}: ${video.url}`);
  } catch (err) {
    console.error('Error announcing TikTok video:', err.message);
  }
}

function fmtNum(n) {
  if (!n) return '0';
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000)     return (n / 1_000).toFixed(1) + 'K';
  return String(n);
}

// ─── Bot Ready ───────────────────────────────────────────────────────────────

client.once('ready', async () => {
  console.log(`✅  Logged in as ${client.user.tag}`);
  console.log(`🎵  TikTok accounts tracked: ${getTrackedAccounts().length}`);

  // Register slash commands to all connected guilds instantly
  try {
    const rest = new REST({ version: '10' }).setToken(config.token);
    
    console.log('🧹  Clearing old global commands to fix duplicates...');
    await rest.put(Routes.applicationCommands(client.user.id), { body: [] });

    console.log('🔄  Registering slash commands instantly to all servers...');
    const guilds = client.guilds.cache.map(g => g.id);
    for (const guildId of guilds) {
      await rest.put(
        Routes.applicationGuildCommands(client.user.id, guildId),
        { body: commands.map(c => c.toJSON()) },
      );
    }
    console.log(`✅  Slash commands registered instantly in ${guilds.length} server(s)!`);
  } catch (err) {
    console.error('❌  Failed to register slash commands:', err.message);
  }

  client.user.setActivity('TikTok 🎵', { type: 3 });

  // Start TikTok polling
  const interval = (config.tiktokPollMinutes || 5) * 60 * 1000;
  console.log(`⏱️  Polling TikTok every ${config.tiktokPollMinutes || 5} minutes`);
  pollTikTok();
  setInterval(pollTikTok, interval);
});

// ─── Slash Command Handler ───────────────────────────────────────────────────

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const { commandName } = interaction;

  // ── /addtiktok ──────────────────────────────────────────────────────────
  if (commandName === 'addtiktok') {
    const username = interaction.options.getString('username').replace(/^@/, '').toLowerCase().trim();

    const accounts = getTrackedAccounts();
    if (accounts.includes(username)) {
      return interaction.reply(`ℹ️ **@${username}** is already being tracked.`);
    }

    if (!config.tiktokAnnounceChannelId) {
      return interaction.reply({
        content: '⚠️ No announcement channel set yet! Use `/setchannel` first.',
        ephemeral: true,
      });
    }

    await interaction.deferReply();

    const latest = await fetchLatestTikTok(username);
    if (!latest) {
      return interaction.editReply(`❌ Couldn't find TikTok account **@${username}**. Check the username and try again.`);
    }

    accounts.push(username);
    config.tiktokAccounts = accounts.join(', ');
    saveConfig();
    
    if (latest.id) {
      lastVideoIds.set(username, latest.id);
      return interaction.editReply(
        `✅ Now tracking **@${username}** on TikTok.\n` +
        `Latest video: ${latest.url}\n` +
        `I'll announce their *next* new video in <#${config.tiktokAnnounceChannelId}>.`
      );
    } else {
      return interaction.editReply(
        `✅ Now tracking **@${username}** on TikTok.\n` +
        `*They haven't posted any videos yet, but I'll let you know when they do!*`
      );
    }
  }

  // ── /removetiktok ───────────────────────────────────────────────────────
  if (commandName === 'removetiktok') {
    const username = interaction.options.getString('username').replace(/^@/, '').toLowerCase().trim();
    
    let accounts = getTrackedAccounts();
    if (!accounts.includes(username)) {
      return interaction.reply(`ℹ️ **@${username}** wasn't being tracked.`);
    }

    accounts = accounts.filter(u => u !== username);
    config.tiktokAccounts = accounts.join(', ');
    saveConfig();
    lastVideoIds.delete(username);

    return interaction.reply(`✅ Stopped tracking **@${username}** on TikTok.`);
  }

  // ── /listtiktok ─────────────────────────────────────────────────────────
  if (commandName === 'listtiktok') {
    const accounts = getTrackedAccounts();
    if (accounts.length === 0) {
      return interaction.reply('ℹ️ No TikTok accounts tracked yet. Edit config.json or use `/addtiktok`.');
    }

    const lines = accounts.map(u => `• [@${u}](https://www.tiktok.com/@${u})`);

    const announceText = config.tiktokAnnounceChannelId
      ? `<#${config.tiktokAnnounceChannelId}>`
      : '⚠️ Not set — use `/setchannel`';

    const embed = new EmbedBuilder()
      .setColor('#010101')
      .setTitle('🎵 Tracked TikTok Accounts')
      .setDescription(lines.join('\n'))
      .addFields(
        { name: '📢 Announce Channel', value: announceText },
        { name: '⏱️ Poll Interval', value: `Every ${config.tiktokPollMinutes || 5} minutes` },
      )
      .setTimestamp();

    return interaction.reply({ embeds: [embed] });
  }

  // ── /checktiktok ────────────────────────────────────────────────────────
  if (commandName === 'checktiktok') {
    const username = interaction.options.getString('username').replace(/^@/, '').toLowerCase().trim();
    await interaction.deferReply();

    const latest = await fetchLatestTikTok(username);
    if (!latest) {
      return interaction.editReply(`❌ Couldn't fetch data for **@${username}**.`);
    }
    if (!latest.id) {
      return interaction.editReply(`ℹ️ **@${username}** exists, but hasn't posted any videos yet.`);
    }

    const embed = new EmbedBuilder()
      .setColor('#010101')
      .setTitle(`🎵 Latest TikTok from @${username}`)
      .setDescription(latest.desc || '*No caption*')
      .addFields(
        { name: '🔗 Video', value: `[Watch on TikTok](${latest.url})` },
        { name: '📊 Stats', value: `👁️ ${fmtNum(latest.views)}  ❤️ ${fmtNum(latest.likes)}  💬 ${fmtNum(latest.comments)}` },
      )
      .setTimestamp(latest.timestamp ? new Date(latest.timestamp * 1000) : new Date());

    if (latest.cover) embed.setImage(latest.cover);

    return interaction.editReply({ embeds: [embed] });
  }

  // ── /setchannel ─────────────────────────────────────────────────────────
  if (commandName === 'setchannel') {
    const channel = interaction.options.getChannel('channel');
    config.tiktokAnnounceChannelId = channel.id;
    saveConfig();
    return interaction.reply(`✅ TikTok announcements will be posted in <#${channel.id}>.`);
  }
});

// ─── Login ────────────────────────────────────────────────────────────────────

client.login(config.token).catch(err => {
  console.error('❌ Failed to log in:', err.message);
  process.exit(1);
});
