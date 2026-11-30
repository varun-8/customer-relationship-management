#!/usr/bin/env node
/**
 * Forgotten password? Run this ON THE CRM PC. It sets a new password directly in the database, which signs that
 * account out everywhere; the new password then works on both the desktop and the phone.
 *
 *   node scripts/reset-password.js                          list the accounts
 *   node scripts/reset-password.js <login-email> <new-password>
 */
const path = require('path');

const backend = (p) => require(path.resolve(__dirname, '../backend', p));
const dep = (name) => backend(`node_modules/${name}`);
dep('dotenv').config({ path: path.resolve(__dirname, '../backend/.env') });

const mongoose = dep('mongoose');
const User = backend('src/models/User');
const { isPublishedPassword } = backend('src/utils/secrets');

(async () => {
  const [email, password] = process.argv.slice(2);
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/vasantham_crm', { serverSelectionTimeoutMS: 5000 });
  try {
    const user = email ? await User.findOne({ email: email.trim().toLowerCase() }) : null;
    if (!user) {
      if (email) console.error(`No account with the email "${email}".`);
      console.log('Accounts:');
      (await User.find({}).select('email name role active').lean()).forEach((u) =>
        console.log(`  ${u.email}  (${u.name}, ${u.role}${u.active === false ? ', switched off' : ''})`)
      );
      process.exitCode = email ? 1 : 0;
      return;
    }
    if (!password || password.length < 6 || isPublishedPassword(password)) {
      console.error('Give a new password of at least 6 characters that is not one of the built-in ones.');
      process.exitCode = 1;
      return;
    }
    user.password = password;
    user.active = true;
    await user.save();
    console.log(`Password changed for ${user.email}. Sign in with it on the desktop and on the phone.`);
  } finally {
    await mongoose.disconnect();
  }
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
