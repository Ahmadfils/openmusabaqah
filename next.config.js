/** @type {import('next').NextConfig} */
const withPWA = require('next-pwa')({
  dest: 'public',
  register: true,
  skipWaiting: true,
  disable: process.env.NODE_ENV === 'development',
});

const nextConfig = {
  reactStrictMode: true,
  staticPageGenerationTimeout: 300,
  // Render <head> metadata before the shell for every request, not just known
  // crawlers. DB-driven metadata would otherwise stream into the body, where
  // scrapers and some crawlers never see it.
  htmlLimitedBots: /.*/,
  experimental: {
    webpackMemoryOptimizations: true,
  },
  turbopack: {},
};

module.exports = withPWA(nextConfig);
