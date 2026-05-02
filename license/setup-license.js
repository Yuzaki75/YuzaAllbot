const readline = require('readline');
const LicenseManager = require('./license');

async function setupLicense() {
  console.log('\n🔐 YuzaAllbot License Setup');
  console.log('==========================\n');

  // Ask for Discord username (visible)
  const discordUser = await askInput('Enter your Discord username (e.g., Yuzakii_lmaoo):\n> ');

  // Ask for GitHub profile (visible)
  const githubProfile = await askInput('\nEnter your GitHub profile URL (e.g., https://github.com/Yuzaki75):\n> ');

  // Ask for password (visible)
  const password = await askInput('\nEnter a license password (recommended: 16+ characters):\n> ');

  // Validate inputs
  if (!discordUser || discordUser.length < 3) {
    console.error('❌ Discord username must be at least 3 characters');
    return false;
  }

  if (!githubProfile || !githubProfile.includes('github.com')) {
    console.error('❌ GitHub profile must be a valid GitHub URL');
    return false;
  }

  if (!password || password.length < 4) {
    console.error('❌ Password must be at least 4 characters');
    return false;
  }

  const licenseManager = new LicenseManager();

  try {
    await licenseManager.setupLicense(password, discordUser, githubProfile);
    console.log('\n✅ License setup complete!');
    console.log('You can now run: node bot.js');
    return true;
  } catch (error) {
    console.error('❌ Failed to setup license:', error.message);
    return false;
  }
}

// Ask for visible input (shows what you type)
function askInput(message) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    rl.question(message, (input) => {
      rl.close();
      resolve(input);
    });
  });
}

setupLicense().then((success) => {
  process.exit(success ? 0 : 1);
});
