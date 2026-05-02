# 🔐 YuzaAllbot License System

Your bot now has a comprehensive license system with password, Discord user, and GitHub profile verification. Here's how to use it:

## ⚡ Quick Start

### 1. First Time Setup
Run the license setup script:
```bash
node license/setup-license.js
```

When prompted, enter your credentials:
```
Enter your Discord username (e.g., Yuzakii_lmaoo):
> Yuzakii_lmaoo

Enter your GitHub profile URL (e.g., https://github.com/Yuzaki75):
> https://github.com/Yuzaki75

Enter a license password (recommended: 16+ characters):
> MySecurePassword123
```

This creates an encrypted `license/license.json` file with all your information.

### 2. Run the Bot
After setup, you can run the bot:
```bash
node bot.js
```

You'll be prompted to authenticate:
```
🔐 License Validation
====================

Enter your Discord username: Yuzakii_lmaoo
Enter your GitHub profile URL: https://github.com/Yuzaki75
Enter your license password: MySecurePassword123
```

**Only if ALL credentials are correct**, the bot will:
- ✅ Validate the license
- ✅ Start successfully

**If any credential is wrong**, the bot will:
- ❌ Exit immediately

---

## 🔒 How It Works

### License Validation Flow

**During Setup:**
```
Your Credentials:
  - Discord User: Yuzakii_lmaoo
  - GitHub Profile: https://github.com/Yuzaki75
  - Password: MySecurePassword123
    ↓
    All encrypted together
    ↓
    Stored in license.json
```

**During Bot Startup:**
```
1. Ask for Discord username
2. Ask for GitHub profile URL
3. Ask for password
4. Read encrypted data from license.json
5. Decrypt it
6. Compare:
   - Discord user matches? ✓
   - GitHub profile matches? ✓
   - Password matches? ✓
   ↓
   If all match → Bot starts ✅
   If any mismatch → Bot exits ❌
```

### Three-Factor Verification
- ✅ **Discord Username** - Your Discord account identifier
- ✅ **GitHub Profile URL** - Your GitHub account identifier
- ✅ **Password** - Your secret license password

All three must match for the bot to start!

---

## 📁 Files Structure

### New License Folder: `license/`
- **license.js** - Core licensing logic with encryption
- **license.json** - Stores your encrypted credentials (DO NOT EDIT)
- **setup-license.js** - Script to create your license
- **validate-license.js** - Credential validation at startup

### Modified Files:
- **bot.js** - Added credential validation on startup
- **config.json** - Cleaned up

---

## ⚙️ Encryption Details

- Uses **AES-256-CBC** encryption
- License contains (all encrypted):
  - Discord username
  - GitHub profile URL
  - License password
  - Creation timestamp
  - Unique license ID

Everything is encrypted and unreadable without the encryption key.

---

## 🛠️ Troubleshooting

### "License file not found"
**Solution:** Run `node license/setup-license.js`

### "Discord user mismatch"
**Problem:** You entered a different Discord username than what's stored
**Solution:** Enter the correct Discord username (the one you used during setup)

### "GitHub profile mismatch"
**Problem:** You entered a different GitHub URL than what's stored
**Solution:** Enter the correct GitHub profile URL (the one you used during setup)

### "Incorrect password"
**Problem:** You entered the wrong password
**Solution:** Try again with the correct password

### "Failed to decrypt license"
**Problem:** `license/license.json` is corrupted
**Solution:** Delete `license/license.json` and run `node license/setup-license.js`

### Forgot your credentials?
**Solution:** Delete `license/license.json` and run `node license/setup-license.js` to create a new license with new credentials

---

## 🔐 Security Features

✅ **Three-Factor Verification** - Discord user + GitHub profile + Password
✅ **AES-256-CBC Encryption** - Military-grade encryption
✅ **Verified on Every Startup** - Must authenticate each time
✅ **Unique License IDs** - Each license has a unique identifier
✅ **Timestamp Tracking** - Knows when the license was created
✅ **Organized Structure** - License files separated in `/license` folder
✅ **Immutable Encryption Key** - Cannot be changed without code modification

---

## 📊 Example Workflows

### First Time Setup:
```bash
$ node license/setup-license.js
🔐 YuzaAllbot License Setup
==========================

Enter your Discord username (e.g., Yuzakii_lmaoo):
> Yuzakii_lmaoo

Enter your GitHub profile URL (e.g., https://github.com/Yuzaki75):
> https://github.com/Yuzaki75

Enter a license password (recommended: 16+ characters):
> SecurePass123

✅ License created successfully!
   Discord User: Yuzakii_lmaoo
   GitHub Profile: https://github.com/Yuzaki75
   Saved to: ./license/license.json
```

### Running Bot (Correct Credentials):
```bash
$ node bot.js

🔐 License Validation
====================

Enter your Discord username: Yuzakii_lmaoo
Enter your GitHub profile URL: https://github.com/Yuzaki75
Enter your license password: SecurePass123

✅ License validated successfully!
   Discord User: Yuzakii_lmaoo
   GitHub Profile: https://github.com/Yuzaki75
   License ID: abc123def456...
   Created: 3/23/2026

✅ License validation passed!
🚀 Bot is starting...

[Bot starts normally...]
```

### Running Bot (Wrong Discord User):
```bash
$ node bot.js

🔐 License Validation
====================

Enter your Discord username: WrongUser
Enter your GitHub profile URL: https://github.com/Yuzaki75
Enter your license password: SecurePass123

❌ License validation failed: Discord user mismatch
   Expected: Yuzakii_lmaoo, Got: WrongUser

❌ Failed to start bot
```

### Running Bot (Wrong GitHub Profile):
```bash
$ node bot.js

🔐 License Validation
====================

Enter your Discord username: Yuzakii_lmaoo
Enter your GitHub profile URL: https://github.com/WrongUser
Enter your license password: SecurePass123

❌ License validation failed: GitHub profile mismatch
   Expected: https://github.com/Yuzaki75, Got: https://github.com/WrongUser

❌ Failed to start bot
```

---

## 🔄 Updating Your Credentials

If you need to change your Discord user, GitHub profile, or password:

1. Delete the old license:
   ```bash
   rm license/license.json
   ```

2. Run setup again with new credentials:
   ```bash
   node license/setup-license.js
   ```

3. Enter your new information when prompted

---

**Questions?** Check the code in `license/license.js` for full details!
