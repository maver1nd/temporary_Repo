import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ['argon2', 'sharp', 'ioredis'],
};

export default nextConfig;
