import type { NextConfig } from 'next';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadEnvFile } from 'node:process';

const envFile = resolve(process.cwd(), '../../.env');
if (existsSync(envFile)) loadEnvFile(envFile);

const backend = process.env.BACKEND_URL ?? 'http://127.0.0.1:8768';

const config: NextConfig = {
  agentRules: false,
  poweredByHeader: false,
  experimental: { proxyClientMaxBodySize: '22mb' },
  async rewrites() {
    return [
      { source: '/api/v1/:path*', destination: `${backend}/api/v1/:path*` },
      { source: '/uchet.html', destination: '/uchet' },
      { source: '/poisk.html', destination: '/poisk' },
    ];
  },
};

export default config;
