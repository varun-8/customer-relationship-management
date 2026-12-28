// Reviewed exceptions require coordinated upgrades of the Mongo driver or Windows build stack.
// Keep reporting the known findings, fail if any new package is affected or severity increases.
const { spawnSync } = require('node:child_process');
const known = {
  '.': {},
  backend: { mongoose: 'critical', mongodb: 'critical' },
  desktop: {
    'app-builder-lib': 'high', 'builder-util': 'high', 'builder-util-runtime': 'high',
    'dmg-builder': 'high', electron: 'high', 'electron-builder': 'high',
    'electron-builder-squirrel-windows': 'high', 'electron-publish': 'high',
    'extract-zip': 'high', tar: 'critical', vite: 'critical',
  },
  mobile: {},
};
for (const [project, exceptions] of Object.entries(known)) {
  const result = spawnSync('npm', ['audit', '--json'], { cwd: project, encoding: 'utf8' });
  const report = JSON.parse(result.stdout);
  if (report.error || !report.metadata || !report.vulnerabilities || ![0, 1].includes(result.status)) {
    throw new Error(`Could not audit ${project}: ${result.stderr || report.message}`);
  }
  console.log(project, report.metadata.vulnerabilities);
  for (const [name, issue] of Object.entries(report.vulnerabilities)) {
    console.log(name, issue.severity, issue.range);
    if (!['high', 'critical'].includes(issue.severity)) continue;
    if (!Object.hasOwn(exceptions, name) || (issue.severity === 'critical' && exceptions[name] !== 'critical')) {
      console.error('Unreviewed dependency risk', project, name, issue.severity);
      process.exitCode = 1;
    }
  }
}
