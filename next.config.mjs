import { imageHosts } from './image-hosts.config.mjs';

/** @type {import('next').NextConfig} */
const nextConfig = {
  productionBrowserSourceMaps: true,
  distDir: process.env.DIST_DIR || '.next',

  typescript: {
    ignoreBuildErrors: true,
  },

  eslint: {
    ignoreDuringBuilds: true,
  },

  images: {
    remotePatterns: imageHosts,
    minimumCacheTTL: 60,
  },

  async rewrites() {
    return [
      {
        source: '/api/proxy/:path*',
        destination: 'https://v2.lakeetech.com/:path*',
      },
      {
        source: '/media/:path*',
        destination: 'http://94.249.213.81:5017/media/:path*',
      },
    ];
  },

  webpack(config) {
config.module.rules.push({
      test: /\.(jsx|tsx)$/,
      exclude: [/node_modules/],
      use: [{ loader: '@dhiwise/component-tagger/nextLoader' }],
    });

    return config;
  }
};
export default nextConfig;