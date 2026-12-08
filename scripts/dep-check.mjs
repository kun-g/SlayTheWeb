import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

const PACKAGES = {
  '@slaytheweb/domain': {
    dir: 'packages/domain/src',
    allowedWorkspaces: [],
    allowExternal: false,
    forbidMathRandom: true,
  },
  '@slaytheweb/application': {
    dir: 'packages/application/src',
    allowedWorkspaces: ['@slaytheweb/domain'],
    allowExternal: false,
    forbidMathRandom: true,
  },
  '@slaytheweb/content-classic': {
    dir: 'packages/content-classic/src',
    allowedWorkspaces: ['@slaytheweb/domain', '@slaytheweb/application'],
    allowExternal: true,
    forbidMathRandom: true,
  },
  '@slaytheweb/plugin-agent-autopilot': {
    dir: 'packages/plugins/agent-autopilot/src',
    allowedWorkspaces: ['@slaytheweb/domain', '@slaytheweb/application'],
    allowExternal: false,
    forbidMathRandom: true,
  },
  '@slaytheweb/agent-gym': {
    dir: 'packages/agent-gym/src',
    allowedWorkspaces: [
      '@slaytheweb/domain',
      '@slaytheweb/application',
      '@slaytheweb/content-classic',
      '@slaytheweb/plugin-agent-autopilot',
    ],
    allowExternal: true,
    forbidMathRandom: true,
  },
  '@slaytheweb/web': {
    dir: 'apps/web/src',
    allowedWorkspaces: [
      '@slaytheweb/domain',
      '@slaytheweb/application',
      '@slaytheweb/content-classic',
      '@slaytheweb/plugin-agent-autopilot',
    ],
    allowExternal: true,
    forbidMathRandom: false,
  },
};

function walkTsFiles(dir) {
  const full = path.join(ROOT, dir);
  if (!fs.existsSync(full)) return [];
  const out = [];
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    const p = path.join(full, entry.name);
    if (entry.isDirectory()) out.push(...walkTsFiles(path.relative(ROOT, p)));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(p);
  }
  return out;
}

const edges = new Map(Object.keys(PACKAGES).map((k) => [k, new Set()]));
const violations = [];

for (const [pkgName, cfg] of Object.entries(PACKAGES)) {
  const files = walkTsFiles(cfg.dir);
  for (const file of files) {
    const rel = path.relative(ROOT, file);
    const src = fs.readFileSync(file, 'utf8');
    if (cfg.forbidMathRandom && /\bMath\.random\s*\(/.test(src)) {
      violations.push(`${rel}: forbidden Math.random() inside deterministic package ${pkgName}`);
    }
    const importRe = /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g;
    let m;
    while ((m = importRe.exec(src)) !== null) {
      const spec = m[1];
      if (spec.startsWith('.')) continue;
      if (spec.startsWith('@slaytheweb/')) {
        if (!cfg.allowedWorkspaces.includes(spec)) {
          violations.push(`${rel}: illegal workspace import "${spec}" from ${pkgName}`);
        }
        edges.get(pkgName).add(spec);
      } else if (!cfg.allowExternal) {
        violations.push(`${rel}: external dependency "${spec}" forbidden in pure package ${pkgName}`);
      }
    }
  }
}

const metrics = {};
for (const pkg of Object.keys(PACKAGES)) {
  const ce = edges.get(pkg).size;
  let ca = 0;
  for (const [other, deps] of edges.entries()) {
    if (other !== pkg && deps.has(pkg)) ca += 1;
  }
  const instability = ca + ce === 0 ? 0 : ce / (ca + ce);
  metrics[pkg] = { ca, ce, I: Number(instability.toFixed(2)) };
}

for (const [from, deps] of edges.entries()) {
  for (const to of deps) {
    if (metrics[from].I < metrics[to].I) {
      violations.push(
        `SDP violation: ${from} (I=${metrics[from].I}) depends on less-stable ${to} (I=${metrics[to].I})`
      );
    }
  }
}

if (metrics['@slaytheweb/domain'].I !== 0) {
  violations.push(`Domain stability violation: @slaytheweb/domain must have I=0.00, got ${metrics['@slaytheweb/domain'].I}`);
}

if (violations.length > 0) {
  console.error('dep-check FAILED:\n' + violations.map((v) => '  - ' + v).join('\n'));
  process.exit(1);
}

console.log('dep-check OK: 0 boundary & SDP violations. Package Instability I = Ce/(Ca+Ce):');
for (const [pkg, m] of Object.entries(metrics)) {
  console.log(`  ${pkg}: Ca=${m.ca}, Ce=${m.ce}, I=${m.I.toFixed(2)}`);
}
