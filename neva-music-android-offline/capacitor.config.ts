import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.neva.music",
  appName: "Neva Music",
  webDir: "out",
  bundledWebRuntime: false,
  android: { allowMixedContent: false },
};

export default config;
