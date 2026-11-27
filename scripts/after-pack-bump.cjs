const path = require('path');
const { execFileSync } = require('child_process');

/**
 * Electron-builder `afterAllArtifactBuild` hook.
 * Automatically bumps the patch version across the monorepo after packaging succeeds.
 */
module.exports = async function afterAllArtifactBuild() {
  const versionScript = path.resolve(__dirname, 'version.js');
  console.log('\n🔖 [afterAllArtifactBuild] Packaging complete — bumping application version...');
  execFileSync(process.execPath, [versionScript, 'bump', 'patch'], { stdio: 'inherit' });
  return [];
};
