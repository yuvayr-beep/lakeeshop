import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const isDev = process.argv[2] === 'dev';
const targetEnv = isDev ? 'development' : 'production';
const envFile = isDev ? '.env.development' : '.env.production';
const targetUrl = isDev ? 'https://v2.lakeetech.com' : 'https://newv2.lakeetech.com';
const targetMediaUrl = isDev ? 'http://94.249.213.81:5017' : 'http://192.168.3.67:5017';

console.log('\n=============================================================');
console.log('📦 [LakeeShop ERP Build Runner]');
console.log(`🎯 Target Environment : ${targetEnv.toUpperCase()}`);
console.log(`🌐 Base API URL       : ${targetUrl}`);
console.log(`📷 Media Server URL   : ${targetMediaUrl}`);
console.log(`📄 Config File        : ${envFile}`);
console.log('=============================================================\n');

// Load environment file lines into process.env
const envFilePath = path.resolve(process.cwd(), envFile);
if (fs.existsSync(envFilePath)) {
  const content = fs.readFileSync(envFilePath, 'utf-8');
  content.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#')) {
      const firstEquals = trimmed.indexOf('=');
      if (firstEquals > 0) {
        const key = trimmed.slice(0, firstEquals).trim();
        const val = trimmed.slice(firstEquals + 1).trim().replace(/^["']|["']$/g, '');
        process.env[key] = val;
      }
    }
  });
}

// Guarantee target API URL, Media Server URL, and App Environment is injected into Next.js environment
process.env.API_BASE_URL = targetUrl;
process.env.NEXT_PUBLIC_API_URL = targetUrl;
process.env.MEDIA_SERVER_URL = process.env.MEDIA_SERVER_URL || targetMediaUrl;
process.env.NEXT_PUBLIC_MEDIA_URL = process.env.NEXT_PUBLIC_MEDIA_URL || targetMediaUrl;
process.env.NEXT_PUBLIC_APP_ENV = targetEnv;
process.env.NODE_ENV = 'production';

const isWin = process.platform === 'win32';
const nextCmd = isWin ? 'npx.cmd' : 'npx';

const child = spawn(nextCmd, ['next', 'build'], {
  stdio: 'inherit',
  env: process.env,
  shell: true,
});

child.on('exit', (code) => {
  if (code === 0) {
    console.log(`\n✅ Build completed successfully for [${targetEnv.toUpperCase()}] targeting ${targetUrl}!\n`);
  }
  process.exit(code || 0);
});
