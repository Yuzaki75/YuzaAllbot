const readline = require('readline');
const LicenseManager = require('./license');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

async function setupLicense() {
  console.log('\n🔐 YuzaAllbot License Setup');
  console.log('==========================\n');

  return new Promise((resolve) => {
    rl.question('Enter your GitHub repository URL (e.g., https://github.com/Yuzaki75/YuzaAllbot):\n> ', async (repoUrl) => {
      rl.close();

      // Validate and normalize the URL
      if (!repoUrl || !repoUrl.includes('github.com')) {
        console.error('❌ Invalid GitHub URL');
        resolve(false);
        return;
      }

      const licenseManager = new LicenseManager();

      try {
        await licenseManager.setupLicense(repoUrl);
        console.log('\n✅ License setup complete!');
        console.log('You can now run: node bot.js');
        resolve(true);
      } catch (error) {
        console.error('❌ Failed to setup license:', error.message);
        resolve(false);
      }
    });
  });
}

setupLicense().then((success) => {
  process.exit(success ? 0 : 1);
});
