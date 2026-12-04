import type { NextConfig } from 'next';
const nextConfig:NextConfig={turbopack:{root:process.cwd()},serverExternalPackages:['@napi-rs/canvas','pdfjs-dist'],agentRules:false,experimental:{agentUpgrade:false}};
export default nextConfig;
