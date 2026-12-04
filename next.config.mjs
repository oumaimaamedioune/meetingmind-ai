/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // Les vidéos de réunion seront volumineuses (étape 2)
    serverActions: { bodySizeLimit: '50mb' },
  },
};

export default nextConfig;
