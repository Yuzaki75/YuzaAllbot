# 🔐 YuzaAllbot License System

Your bot now has a licensing and protection system. Here's how to use it:

## ⚡ Quick Start

### 1. First Time Setup
Run the license setup script:
```bash
node license/setup-license.js
```

When prompted, enter your GitHub repository URL:
```
https://github.com/Yuzaki75/YuzaAllbot
```

This will create an encrypted `license/license.json` file.

### 2. Run the Bot
After setup, you can run the bot normally:
```bash
node bot.js
```

The bot will:
- ✅ Validate the license on startup
- ✅ Check if the GitHub repository link has changed
- ✅ Ask for confirmation before deleting files if the repo changes

---

## 🔒 How It Works

### License Validation
- **When**: Every time the bot starts
- **What it checks**:
  - Encrypted license key is valid
  - GitHub username matches "Yuzaki75"
  - No errors in the encryption

### Repository Monitoring
- **When**: On startup, after license validation
- **What it checks**: If the GitHub repository URL in `config.json` has changed
- **If changed**: Asks you for confirmation before deleting bot files

### File Deletion (if repo changes)
Default files that can be deleted:
- `bot.js`
- `database.js`
- `database-new.js`
- `monitor.js`

This protects your code from unauthorized redistribution.

---

## 📁 Files Created/Modified

### New License Folder: `license/`
- **license.js** - Core licensing logic with encryption
- **license.json** - Stores your encrypted license (DO NOT EDIT)
- **setup-license.js** - Script to generate/regenerate your license

### Modified Files:
- **bot.js** - Added license validation on startup
- **config.json** - Added `githubRepository` field

---

## ⚙️ Encryption Details

- Uses **AES-256-CBC** encryption
- License contains:
  - Your GitHub username (Yuzaki75)
  - Repository URL
  - Creation timestamp
  - Unique license ID

All of this is encrypted and unreadable without the encryption key.

---

## 🛠️ Troubleshooting

### Error: "License file not found"
**Solution:** Run `node license/setup-license.js`

### Error: "GitHub username mismatch"
**Solution:** Your license was created with a different username. Delete `license/license.json` and run `node license/setup-license.js` again.

### Error: "Failed to decrypt license"
**Solution:** Your `license/license.json` is corrupted. Regenerate it with `node license/setup-license.js`

### Repository Changed Warning
If you move your bot to a different GitHub repository:
1. Update the URL in `config.json` under `"githubRepository"`
2. Restart the bot
3. Confirm the file deletion when prompted (or choose not to)

---

## ✨ Security Features

✅ **Encrypted License Keys** - Can't be read without the encryption key
✅ **GitHub Username Verification** - Only works for Yuzaki75
✅ **Repository Tracking** - Detects if the code has been moved
✅ **Confirmation Before Deletion** - Won't delete files without your approval
✅ **One-Time Setup** - Just run setup once, then use normally
✅ **Organized Structure** - License files separated in `/license` folder

---

**Questions?** Check the code in `license/license.js` for full details!
