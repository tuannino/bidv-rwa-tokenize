import { defineCloudflareConfig } from "@opennextjs/cloudflare";

const openNextConfig = {
  ...defineCloudflareConfig(),

  buildCommand: "npm run build:standalone",
};

export default openNextConfig;
