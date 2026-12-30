import type { NextConfig } from "next";

const config: NextConfig = {
  turbopack: { root: process.cwd() },
  agentRules: false,
  experimental: { agentUpgrade: false },
  devIndicators: false,
};
export default config;
