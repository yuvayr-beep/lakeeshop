// Image Hosts Configuration (self-contained with fallback)
const defaultImageHosts = [
  { protocol: 'https', hostname: 'images.unsplash.com' },
  { protocol: 'https', hostname: 'images.pexels.com' },
  { protocol: 'https', hostname: 'images.pixabay.com' },
  { protocol: 'https', hostname: 'img.rocket.new' },
  { protocol: 'https', hostname: 'v2.lakeetech.com' },
  { protocol: 'https', hostname: 'newv2.lakeetech.com' },
  { protocol: 'https', hostname: 'newv2.lakee1508operation.com' },
  { protocol: 'http', hostname: '94.249.213.81' },
  { protocol: 'http', hostname: '192.168.3.67' },
  { protocol: 'https', hostname: '192.168.3.67' },
];

let imageHosts = defaultImageHosts;
try {
  const custom = await import('./image-hosts.config.mjs');
  if (custom?.imageHosts) imageHosts = custom.imageHosts;
} catch {
  // Gracefully fallback to defaultImageHosts if image-hosts.config.mjs is absent
}

// Determine API Base URL dynamically from environment variables
// Falls back to production URL if NODE_ENV is production, otherwise development URL
const API_BASE_URL =
  process.env.API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NODE_ENV === 'production'
    ? 'https://newv2.lakeetech.com'
    : 'https://v2.lakeetech.com');

const MEDIA_SERVER_URL =
  process.env.MEDIA_SERVER_URL ||
  process.env.NEXT_PUBLIC_MEDIA_URL ||
  (process.env.NODE_ENV === 'production'
    ? 'http://192.168.3.67:5017'
    : 'http://94.249.213.81:5017');

console.log(`[Next.js Config] Active API Base URL for /api/proxy: ${API_BASE_URL}`);
console.log(`[Next.js Config] Active Media Server URL for /media: ${MEDIA_SERVER_URL}`);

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

  experimental: {
    serverActions: {
      bodySizeLimit: '100mb',
    },
    proxyTimeout: 1200000, // 20 minutes proxy timeout for heavy batches
  },

  async rewrites() {
    return [
      {
        source: '/api/proxy/media/:path*',
        destination: `${MEDIA_SERVER_URL}/media/:path*`,
      },
      {
        source: '/api/proxy/:path*',
        destination: `${API_BASE_URL}/:path*`,
      },
      {
        source: '/media/:path*',
        destination: `${MEDIA_SERVER_URL}/media/:path*`,
      },
    ];
  },
};
export default nextConfig;
