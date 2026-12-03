import type { NextConfig } from 'next';
const nextConfig:NextConfig={turbopack:{root:process.cwd()},agentRules:false,experimental:{agentUpgrade:false}};
export default nextConfig;
