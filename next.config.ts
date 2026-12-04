import type { NextConfig } from "next";

// The page and the review API read the data files from disk at runtime. Next can't see those reads when it
// bundles server code for hosting (e.g. Vercel), so list the files here or they'd be missing once deployed.
const DATA_FILES = ["./campaigns/**/*.json", "./catalog.csv", "./brand_guidelines.md"];

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/": DATA_FILES,
    "/api/review": DATA_FILES,
  },
};

export default nextConfig;
