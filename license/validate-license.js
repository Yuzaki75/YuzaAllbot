const LicenseManager = require('./license');

async function validateLicense() {
  const manager = new LicenseManager();
  return manager.validateLicense();
}

module.exports = validateLicense;
