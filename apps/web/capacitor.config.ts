import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.chesscito.learn",
  appName: "Chesscito Learn",
  webDir: "android-dist",
  loggingBehavior: "none",
  android: { includePlugins: ["@capacitor/app", "@capacitor-community/admob"] },
  server: {
    androidScheme: "https",
    cleartext: false,
  },
  plugins: {
    App: { disableBackButtonHandler: true },
    SystemBars: { hidden: true, insetsHandling: "disable" },
  },
};

export default config;
