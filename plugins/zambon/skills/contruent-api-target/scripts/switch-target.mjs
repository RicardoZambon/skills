#!/usr/bin/env node
// Points a Contruent frontend app's local env file at localhost or umbrel.local.
//
//   node switch-target.mjs <app-dir> <localhost|umbrel>
//   node switch-target.mjs <app-dir> --check
//
// <app-dir> is the app folder, e.g. D:/Repositories/Contruent/contruent-frontend/apps/monarch.
// It rewrites the host of every uncommented VITE_*_SERVICE_URL line, adds the service URLs the app
// needs that the file lacks, keeps every other line (tokens, cookies, flags) as it is, and prints
// no value but the service URLs. --check only reports where the app points and which ports answer.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const PORTS = {
  VITE_COST_SERVICE_URL: 5100,
  VITE_PROJECT_SERVICE_URL: 5101,
  VITE_ENTERPRISE_SERVICE_URL: 5102,
  VITE_SCHEDULE_SERVICE_URL: 5103,
  VITE_IDENTITY_SERVICE_URL: 5105,
  VITE_CHANGE_SERVICE_URL: 5106
};

// The services each app calls, and the file its localhost mode reads.
const APPS = {
  monarch: { file: '.env.localhost', services: Object.keys(PORTS), tenantKey: 'VITE_TENANT_ID' },
  'cost-management': {
    file: '.env.localhost',
    services: ['VITE_COST_SERVICE_URL', 'VITE_PROJECT_SERVICE_URL', 'VITE_ENTERPRISE_SERVICE_URL'],
    tenantKey: 'VITE_COST_TENANT_ID'
  },
  enterprise: {
    file: '.env.localhost.local',
    services: ['VITE_ENTERPRISE_SERVICE_URL', 'VITE_COST_SERVICE_URL', 'VITE_PROJECT_SERVICE_URL']
  },
  'project-management': {
    file: '.env.localhost.local',
    services: ['VITE_PROJECT_SERVICE_URL', 'VITE_COST_SERVICE_URL', 'VITE_ENTERPRISE_SERVICE_URL']
  }
};

const HOSTS = { localhost: 'localhost', umbrel: 'umbrel.local' };

const [appDir, mode] = process.argv.slice(2);
const appName = appDir?.replace(/[\\/]+$/, '').split(/[\\/]/).pop();
const app = APPS[appName];
if (!app || !(mode in HOSTS || mode === '--check')) {
  console.error('usage: node switch-target.mjs <app-dir> <localhost|umbrel|--check>');
  console.error(`apps: ${Object.keys(APPS).join(', ')}`);
  process.exit(2);
}
const file = join(appDir, 'config', app.file);
const lines = existsSync(file) ? readFileSync(file, 'utf8').split(/\r?\n/) : [];
const urlLine = /^(\s*)(#\s*)?(VITE_[A-Z_]+_SERVICE_URL)=(.*)$/;
const activeUrl = (text, key) => {
  const match = urlLine.exec(text);
  return match && !match[2] && match[3] === key ? match[4] : null;
};

/** Any HTTP answer, even a 404, means the service is up. */
async function answers(host, port) {
  try {
    await fetch(`http://${host}:${port}/health`, { signal: AbortSignal.timeout(3000) });
    return true;
  } catch {
    return false;
  }
}

async function report(urlFor) {
  for (const key of app.services) {
    const url = urlFor(key);
    let host = 'localhost';
    try {
      host = new URL(url).hostname;
    } catch {
      // an unreadable URL is reported as it stands
    }
    const up = await answers(host, PORTS[key]);
    console.log(`${key.padEnd(28)} ${url.padEnd(32)} ${up ? 'up' : 'DOWN'}`);
  }
}

if (mode === '--check') {
  console.log(`${file}${existsSync(file) ? '' : ' (missing)'}`);
  await report((key) => {
    const set = lines.map((text) => activeUrl(text, key)).find(Boolean);
    return set ?? `http://localhost:${PORTS[key]}`;
  });
  process.exit(0);
}

const host = HOSTS[mode];
const out = lines.map((text) => {
  const match = urlLine.exec(text);
  // Only an uncommented URL of a known service moves; comments and other lines stay as they are.
  if (!match || match[2] || !(match[3] in PORTS)) return text;
  return `${match[1]}${match[3]}=http://${host}:${PORTS[match[3]]}`;
});
while (out.length && out[out.length - 1] === '') out.pop();
if (!existsSync(file)) out.push("# Local, git-ignored: where this app's localhost mode sends its calls.");
// Monarch and cost-management run their mocks unless this is set.
if (['monarch', 'cost-management'].includes(appName) && !out.some((text) => /^\s*VITE_USE_REAL_API=/.test(text))) {
  out.push('VITE_USE_REAL_API=true');
}
for (const key of app.services) {
  if (!out.some((text) => activeUrl(text, key))) out.push(`${key}=http://${host}:${PORTS[key]}`);
}
if (app.tenantKey && !out.some((text) => text.startsWith(`${app.tenantKey}=`))) {
  out.push(`${app.tenantKey}=local_a`);
}
mkdirSync(dirname(file), { recursive: true });
writeFileSync(file, `${out.join('\n')}\n`, 'utf8');

console.log(`wrote ${file}`);
await report((key) => `http://${host}:${PORTS[key]}`);
console.log('Restart the dev server: it reads the env file once, at startup.');
