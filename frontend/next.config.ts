import type { NextConfig } from "next";
import path from "node:path";
const config: NextConfig = {
  basePath: process.env.NEXT_PUBLIC_PAGES_BASE_PATH,
  output: "export",
  trailingSlash: true,
  turbopack: { root: path.resolve(process.cwd(), "..") },
};
export default config;
