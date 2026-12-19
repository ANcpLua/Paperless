// renovate.json holds this UI's TypeScript and vitest below versions that Angular cannot run yet.
// Renovate never says when such a reason is gone, so this check does: it fails when a cap no longer matches the
// peer range Angular declares.
import { readFileSync } from 'node:fs';

type Rule = { matchFileNames?: string[]; matchPackageNames?: string[]; allowedVersions?: string };

const rules: Rule[] = JSON.parse(readFileSync('../renovate.json', 'utf8')).packageRules ?? [];
const failures: string[] = [];

const capFor = (pkg: string) =>
  rules.find((r) => r.matchFileNames?.includes('PaperlessUI.Angular/**') && r.matchPackageNames?.includes(pkg))
    ?.allowedVersions;

const peerOf = (owner: string, pkg: string): string =>
  JSON.parse(readFileSync(`node_modules/${owner}/package.json`, 'utf8')).peerDependencies?.[pkg] ?? '';

// ">=5.9 <6.1" -> "<6.1"; "^4.0.8" -> "<5"
function upperBound(range: string): string | undefined {
  const lessThan = /<\s*([\d.]+)/.exec(range);
  if (lessThan) return `<${lessThan[1]}`;
  const caret = /\^\s*(\d+)/.exec(range);
  return caret ? `<${Number(caret[1]) + 1}` : undefined;
}

for (const [pkg, owner] of [
  ['typescript', '@angular/compiler-cli'],
  ['vitest', '@angular/build'],
] as const) {
  const cap = capFor(pkg);
  const expected = upperBound(peerOf(owner, pkg));
  if (cap !== expected) {
    failures.push(
      `${pkg}: renovate.json caps it at "${cap}", ${owner} accepts "${peerOf(owner, pkg)}" (cap ${expected}). ` +
        'Set allowedVersions in the PaperlessUI.Angular rule to match.',
    );
  }
}

if (failures.length > 0) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('Renovate caps for PaperlessUI.Angular still match Angular.');
