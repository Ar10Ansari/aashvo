#!/usr/bin/env node
/**
 * AASHVO Fail-Closed CTO Release Gate
 *
 * Verifies:
 * 1. Git branch safety (never silently targets production master/main unless --allow-release is passed)
 * 2. Render production vs staging blueprint isolation (`render.yaml` untouched vs `render.staging.yaml`)
 * 3. Secret, credential, and legacy OTP-stub scan across source & documentation
 * 4. Prisma schema validation & Neon staging verification check (when .env.neon is present)
 * 5. Mandatory live-integration honesty (flags missing cloud credentials cleanly rather than faking status)
 */
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const allowReleaseBranch = process.argv.includes('--allow-release');
const failures = [];
const warnings = [];

function check(name, fn) {
  try {
    fn();
    console.log(`[PASS] ${name}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[FAIL] ${name}: ${msg}`);
    failures.push(`${name}: ${msg}`);
  }
}

// 1. Git Branch & Production Isolation Gate
check('Git branch safety gate', () => {
  const branch = execSync('git rev-parse --abbrev-ref HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
  if (!allowReleaseBranch && (branch === 'master' || branch === 'main')) {
    throw new Error(`Refusing staging/WIP release gate directly on protected branch '${branch}'.`);
  }
  console.log(`       Active branch: ${branch}`);
});

// 2. Render Blueprint Isolation Gate
check('Production vs Staging Render blueprint isolation', () => {
  const prodYaml = fs.readFileSync(path.join(ROOT, 'render.yaml'), 'utf8');
  if (/aashvo-staging|aashvo_staging|feat\/cto-platform-stabilization|infra\/neon-staging/i.test(prodYaml)) {
    throw new Error('Production render.yaml references staging branches or staging databases.');
  }
  if (/^\s*preDeployCommand:/m.test(prodYaml) && /^\s*plan:\s*free\b/m.test(prodYaml)) {
    throw new Error('render.yaml combines unsupported preDeployCommand with plan: free.');
  }
  const stagingYaml = fs.readFileSync(path.join(ROOT, 'render.staging.yaml'), 'utf8');
  if (!/branch:\s*feat\/cto-platform-stabilization/.test(stagingYaml)) {
    throw new Error('render.staging.yaml must target feat/cto-platform-stabilization.');
  }
  if (/^\s*preDeployCommand:/m.test(stagingYaml) && /^\s*plan:\s*free\b/m.test(stagingYaml)) {
    throw new Error('render.staging.yaml combines unsupported preDeployCommand with plan: free.');
  }
  if (/key:\s*STORAGE_PROVIDER[\r\n]+\s*value:\s*cloud/m.test(stagingYaml)) {
    throw new Error('render.staging.yaml prematurely sets STORAGE_PROVIDER=cloud before R2 provisioning.');
  }
});

// 3. Static Secret & Hardcoded Stub Scan
const SECRET_PATTERNS = [
  { name: 'Hardcoded legacy OTP 654321', re: /['"`]654321['"`]/, codeOnly: true },
  {
    name: 'Private RSA/EC key material',
    re: /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----(?:\\n|\r?\n)[A-Za-z0-9+/=]{20,}/,
    codeOnly: false,
  },
  { name: 'Live Google/Gemini API key literal', re: /\bAIza[0-9A-Za-z\-_]{30,}\b/, codeOnly: false },
  { name: 'Live Neon connection credential URI', re: /postgres(?:ql)?:\/\/[^:\s]+:[^@\s]{8,}@[^/\s]+neon\.tech/i, codeOnly: false },
  { name: 'Resend API key literal', re: /\bre_[0-9A-Za-z]{20,}\b/, codeOnly: false },
];

function walkFiles(dir, results = []) {
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.venv', 'coverage', '.git', 'scratch'].includes(entry.name)) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, results);
    } else if (/\.(ts|tsx|py|cjs|mjs|json|yml|yaml|md)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

check('Zero leaked secrets or legacy hardcoded OTP stubs in tracked directories', () => {
  const roots = ['src', 'apps/api/src', 'apps/ai/app', 'docs', 'packages/contracts/src'];
  for (const relRoot of roots) {
    for (const file of walkFiles(path.join(ROOT, relRoot))) {
      const isCodeFile = /\.(ts|tsx|py|js|cjs|mjs)$/.test(file);
      const content = fs.readFileSync(file, 'utf8');
      for (const pat of SECRET_PATTERNS) {
        if (pat.codeOnly && !isCodeFile) continue;
        if (pat.re.test(content)) {
          throw new Error(`${pat.name} detected in ${path.relative(ROOT, file)}`);
        }
      }
    }
  }
});

// 4. Prisma Schema Validation
check('Prisma schema valid', () => {
  execSync('npm --workspace=apps/api run prisma:validate', { cwd: ROOT, stdio: 'pipe' });
});

// 5. Neon Staging Migration Status Gate (when explicit .env.neon exists)
const neonEnvPath = path.join(ROOT, 'apps/api/.env.neon');
if (fs.existsSync(neonEnvPath)) {
  check('Neon staging connection & migration ledger verified (status)', () => {
    execSync('node apps/api/test/verify-and-migrate-neon.cjs status', { cwd: ROOT, stdio: 'pipe' });
  });
} else {
  warnings.push('apps/api/.env.neon absent locally; live Neon status check skipped in CI/sandbox.');
}

// 6. Honest Live Provisioning Warnings
for (const [envName, desc] of [
  ['TURNSTILE_ENABLED', 'Cloudflare Turnstile site/secret keys require Cloudflare Dashboard widget creation'],
  ['CLOUDFLARE_AI_GATEWAY_ENABLED', 'Cloudflare AI Gateway requires gateway provisioning'],
  ['CLOUDFLARE_R2_ACCOUNT_ID', 'Cloudflare R2 requires dashboard subscription activation (code 10042)'],
  ['GEMINI_API_KEY', 'Live Gemini API connectivity requires Google AI Studio key'],
]) {
  if (!process.env[envName]) {
    warnings.push(`${envName} not set in current shell — ${desc}`);
  }
}

console.log('\n--- RELEASE GATE SUMMARY ---');
if (warnings.length > 0) {
  console.log('Warnings (Pending Provisioning):');
  for (const w of warnings) console.log(`  - ${w}`);
}
if (failures.length > 0) {
  console.error(`\nRELEASE GATE FAILED (${failures.length} check(s) failed).`);
  process.exit(1);
}
console.log('RELEASE GATE PASSED.');
