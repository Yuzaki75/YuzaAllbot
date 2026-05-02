const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

class LicenseManager {
  constructor() {
    // License file is in the same directory as this file
    this.licenseDir = __dirname;
    this.licensePath = path.join(this.licenseDir, 'license.json');
    this.encryptionKey = 'YuzaAllbot-License-2025-Encryption'; // 32+ char key for encryption
  }

  // Generate an encrypted license key with password, Discord user, and GitHub profile
  generateLicense(password, discordUser, githubProfile) {
    const licenseData = {
      password: password,
      discordUser: discordUser,
      githubProfile: githubProfile,
      created: new Date().toISOString(),
      id: crypto.randomBytes(16).toString('hex'),
    };

    const encrypted = this.encryptData(JSON.stringify(licenseData));
    return encrypted;
  }

  // Encrypt data using AES-256-CBC
  encryptData(data) {
    const iv = crypto.randomBytes(16);
    const key = crypto.scryptSync(this.encryptionKey, 'salt', 32);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);

    let encrypted = cipher.update(data, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    return iv.toString('hex') + ':' + encrypted;
  }

  // Decrypt data
  decryptData(encryptedData) {
    try {
      const parts = encryptedData.split(':');
      const iv = Buffer.from(parts[0], 'hex');
      const encrypted = parts[1];

      const key = crypto.scryptSync(this.encryptionKey, 'salt', 32);
      const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);

      let decrypted = decipher.update(encrypted, 'hex', 'utf8');
      decrypted += decipher.final('utf8');

      return JSON.parse(decrypted);
    } catch (error) {
      throw new Error('Failed to decrypt license: Invalid or corrupted license key');
    }
  }

  // Load and validate license with password, Discord user, and GitHub profile
  async validateLicenseWithPassword(userPassword, discordUser, githubProfile) {
    try {
      if (!fs.existsSync(this.licensePath)) {
        console.error('❌ License file not found at:', this.licensePath);
        console.error('Please run: node license/setup-license.js');
        return false;
      }

      const licenseFile = JSON.parse(fs.readFileSync(this.licensePath, 'utf8'));
      const licenseData = this.decryptData(licenseFile.key);

      // Compare the entered password with the stored password
      if (licenseData.password !== userPassword) {
        console.error('❌ License validation failed: Incorrect password');
        return false;
      }

      // Verify Discord user (case-insensitive)
      if (licenseData.discordUser.toLowerCase() !== discordUser.toLowerCase()) {
        console.error('❌ License validation failed: Discord user mismatch');
        console.error(`   Expected: ${licenseData.discordUser}, Got: ${discordUser}`);
        return false;
      }

      // Verify GitHub profile (case-insensitive)
      if (licenseData.githubProfile.toLowerCase() !== githubProfile.toLowerCase()) {
        console.error('❌ License validation failed: GitHub profile mismatch');
        console.error(`   Expected: ${licenseData.githubProfile}, Got: ${githubProfile}`);
        return false;
      }

      console.log('✅ License validated successfully!');
      
      // Mask sensitive information
      const maskString = (str, visibleChars = 3) => {
        if (str.length <= visibleChars * 2) return '*'.repeat(str.length);
        return str.substring(0, visibleChars) + '*'.repeat(str.length - visibleChars * 2) + str.substring(str.length - visibleChars);
      };
      
      console.log(`   Discord User: ${maskString(licenseData.discordUser, 2)}`);
      console.log(`   GitHub Profile: ${maskString(licenseData.githubProfile, 4)}`);
      console.log(`   License ID: ${maskString(licenseData.id, 4)}`);
      console.log(`   Created: ${new Date(licenseData.created).toLocaleDateString()}`);
      return true;
    } catch (error) {
      console.error('❌ License validation failed:', error.message);
      return false;
    }
  }

  // Ask user for confirmation before deleting files
  async askConfirmation(message) {
    return new Promise((resolve) => {
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
      });

      rl.question(`\n⚠️  ${message}\n(yes/no): `, (answer) => {
        rl.close();
        resolve(answer.toLowerCase() === 'yes');
      });
    });
  }

  // Ask for password input (hidden)
  async askPassword(message) {
    return new Promise((resolve) => {
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
      });

      rl.question(message, (answer) => {
        rl.close();
        resolve(answer);
      });
    });
  }

  // Delete bot files with confirmation
  async deleteFiles(filesToDelete = []) {
    const botRoot = path.join(__dirname, '..');
    const defaultFiles = [
      path.join(botRoot, 'bot.js'),
      path.join(botRoot, 'database.js'),
      path.join(botRoot, 'database-new.js'),
      path.join(botRoot, 'monitor.js'),
    ];

    const files = filesToDelete.length > 0 ? filesToDelete : defaultFiles;

    const message = `License compromised! This will delete the following files:\n${files.map(f => `  - ${path.basename(f)}`).join('\n')}\n\nDo you want to proceed?`;

    const confirmed = await this.askConfirmation(message);

    if (confirmed) {
      files.forEach((file) => {
        try {
          if (fs.existsSync(file)) {
            fs.unlinkSync(file);
            console.log(`✅ Deleted: ${path.basename(file)}`);
          }
        } catch (error) {
          console.error(`❌ Failed to delete ${file}:`, error.message);
        }
      });
      console.log('✅ Files deleted successfully');
      return true;
    } else {
      console.log('❌ Deletion cancelled');
      return false;
    }
  }

  // Setup license (called during first run)
  async setupLicense(password, discordUser, githubProfile) {
    const encrypted = this.generateLicense(password, discordUser, githubProfile);

    const licenseFile = {
      key: encrypted,
      createdAt: new Date().toISOString(),
    };

    fs.writeFileSync(this.licensePath, JSON.stringify(licenseFile, null, 2));
    console.log('✅ License created successfully!');
    console.log(`   Discord User: ${discordUser}`);
    console.log(`   GitHub Profile: ${githubProfile}`);
    console.log(`   Saved to: ${this.licensePath}`);
    return true;
  }
}

module.exports = LicenseManager;
