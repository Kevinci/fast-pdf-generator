import type { NextConfig } from "next";

// GitHub Pages serves the site from /<repo>, so the Pages workflow passes the
// sub-path in. Locally it stays empty and the app runs at the root.
const basePath = process.env.PAGES_BASE_PATH || "";

const nextConfig: NextConfig = {
  // The app runs entirely in the browser, so it ships as static files.
  output: "export",
  basePath,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
