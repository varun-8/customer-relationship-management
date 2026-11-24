// Points git at the versioned .githooks folder so the auto version-bump hook is active after `npm install`.
const { execSync } = require('child_process');
const path = require('path');
try {
  execSync('git config core.hooksPath .githooks', { cwd: path.resolve(__dirname, '..'), stdio: 'ignore' });
  console.log('[hooks] git hooks enabled (.githooks)');
} catch (e) {
  // not a git checkout (e.g. packaged copy) — ignore
}
