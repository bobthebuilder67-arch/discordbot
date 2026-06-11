# 📹 Discord Video Ping Bot

Pings a role when someone posts a video in Discord **and** monitors TikTok accounts for new uploads, announcing them automatically.

---

## Features

- Detects video file uploads and links (YouTube, TikTok, Vimeo, Twitch, etc.) in Discord
- Polls TikTok accounts every few minutes and posts an embed when a new video drops
- Link a TikTok username to a Discord user — they get pinged directly when their own TikTok goes live
- Personal ping rules: ping specific users whenever another user posts

---

## What It Detects (Discord)

| Type | Examples |
|------|---------|
| Video files | `.mp4`, `.mov`, `.avi`, `.mkv`, `.webm`, `.flv`, `.wmv`, `.m4v` |
| YouTube | `youtube.com`, `youtu.be` |
| Other platforms | Vimeo, Twitch clips, TikTok links, Streamable |

---

## Setup

### 1. Create a Discord Bot

1. Go to https://discord.com/developers/applications → **New Application**
2. **Bot** tab → **Reset Token** → copy it
3. Enable **Message Content Intent** and **Server Members Intent**
4. **OAuth2 → URL Generator**: scopes = `bot`, permissions = `Send Messages`, `Embed Links`, `View Channels`
5. Invite the bot to your server

### 2. Edit `config.json`

```json
{
  "token": "YOUR_BOT_TOKEN_HERE",
  "prefix": "!",
  "videoPingRoleId": "ROLE_ID_HERE",
  "watchChannels": ["all"],
  "embedColor": "#FF0000",
  "tiktokAnnounceChannelId": "",
  "tiktokPollMinutes": 5,
  "tiktokAccounts": [],
  "pingedUsers": {}
}
```

- **token** — your bot token
- **videoPingRoleId** — right-click role → Copy Role ID
- **tiktokPollMinutes** — how often to check TikTok (default: 5)
- Everything else is managed by bot commands

### 3. Run

```bash
npm install
npm start
```

---

## Commands

All commands require **Manage Server** except `!listpings` and `!listtiktok`.

### Discord Video Pings

| Command | Description |
|---------|-------------|
| `!setrole @Role` | Role that gets pinged for every video |
| `!setchannel #ch \| all` | Watch a channel for videos |
| `!removechannel #ch` | Stop watching a channel |
| `!addping @poster @watcher` | Ping @watcher when @poster posts a video |
| `!removeping @poster @watcher` | Remove a watcher |
| `!listpings` | Show all rules |
| `!clearpings @poster` | Clear all watchers for a poster |

### TikTok Tracking ✨

| Command | Description |
|---------|-------------|
| `!settiktokchannel #ch` | Channel where TikTok alerts get posted |
| `!addtiktok username [@Discord]` | Track a TikTok account. Optionally link their Discord user |
| `!removetiktok username` | Stop tracking a TikTok account |
| `!listtiktok` | Show all tracked accounts |
| `!checktiktok username` | Manually check & show their latest video right now |

### Info

| Command | Description |
|---------|-------------|
| `!status` | Full bot config summary |
| `!help` | Command list |

---

## TikTok Setup Walkthrough

```
# 1. Set the channel for TikTok alerts
!settiktokchannel #tiktok-alerts

# 2. Track someone's TikTok (username only, no @)
!addtiktok khaby.lame

# 3. Track and link to their Discord account
!addtiktok khaby.lame @Khaby

# 4. See what's tracked
!listtiktok

# 5. Check their latest video manually
!checktiktok khaby.lame

# 6. Stop tracking
!removetiktok khaby.lame
```

When a new TikTok video is detected the bot will:
- Ping the video role AND the linked Discord user (if set)
- Post a rich embed with the video title, thumbnail, link, and stats

---

## How TikTok Tracking Works

The bot polls TikTok's public web API on a timer (no API key required). On the first check it records the latest video as a baseline and won't announce it — only *new* videos after that point trigger an alert.

**Important:** TikTok occasionally rate-limits scrapers. If the bot stops detecting new videos, try increasing `tiktokPollMinutes` in `config.json` to 10–15.

---

## config.json After Setup

```json
{
  "tiktokAnnounceChannelId": "1234567890",
  "tiktokPollMinutes": 5,
  "tiktokAccounts": [
    {
      "username": "khaby.lame",
      "discordUserId": "9876543210",
      "lastVideoId": "7312345678901234567"
    }
  ]
}
```

---

## Running 24/7 (Optional)

```bash
npm install -g pm2
pm2 start bot.js --name "video-bot"
pm2 save && pm2 startup
```

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Bot doesn't see messages | Enable **Message Content Intent** in Developer Portal |
| Role not being pinged | Bot's role must be above the ping role in the hierarchy |
| TikTok not detecting new videos | TikTok may be rate-limiting — increase `tiktokPollMinutes` |
| `!addtiktok` says user not found | Double-check the exact username (no @, no spaces) |
| Bot can't send messages | Give it **Send Messages** + **Embed Links** in that channel |
