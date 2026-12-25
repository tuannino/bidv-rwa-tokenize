import type { NextConfig } from "next";
import path from "path";
import { buildMetadataEnv } from "./src/lib/config/build-env";

const repoRoot = path.join(__dirname, "..");

const skipTypeCheck = process.env.NEXT_SKIP_TYPECHECK === "1";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  env: buildMetadataEnv(),
  typescript: { ignoreBuildErrors: skipTypeCheck },
  transpilePackages: ["@bidv/shared"],
  experimental: {
    staticGenerationMaxConcurrency: 2,
    staticGenerationMinPagesPerWorker: 50,
    viewTransition: true,
  },
  outputFileTracingRoot: repoRoot,
  webpack: (config) => {
    const emptyPath = path.resolve(process.cwd(), "src/empty.ts");
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      "@x402/core/client": emptyPath,
      "@x402/evm/exact/client": emptyPath,
      "@x402/evm/upto/client": emptyPath,
      "@x402/svm/exact/client": emptyPath,
      "@x402/evm": emptyPath,
    };
    return config;
  },
  turbopack: {
    root: repoRoot,
    resolveAlias: {
      "@x402/*": "./src/empty.ts",
    }
  },
  outputFileTracingIncludes: {
    "*": ["node_modules/pg-cloudflare/**"],
  },
  outputFileTracingExcludes: {
    "*": [
      "node_modules/next/dist/compiled/@vercel/og/resvg.wasm",
      "node_modules/next/dist/compiled/@vercel/og/yoga.wasm",
    ],
  }
};

export default nextConfig;
