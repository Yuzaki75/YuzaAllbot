const fs = require('fs');
const path = require('path');

async function validateLicense() {
  const licensePath = path.join(__dirname, 'license.json');

  console.log('🔐 Checking license...');

  if (!fs.existsSync(licensePath)) {
    console.error('❌ License file not found!');
    console.error('Please run: node license/setup-license.js\n');
    return false;
  }

  try {
    const licenseFile = JSON.parse(fs.readFileSync(licensePath, 'utf8'));
    if (!licenseFile.key) {
      console.error('❌ License file is corrupted!');
      return false;
    }

    console.log('✅ License file is valid!');
    return true;
  } catch (error) {
    console.error('❌ Failed to read license file:', error.message);
    return false;
  }
}

module.exports = validateLicense;
