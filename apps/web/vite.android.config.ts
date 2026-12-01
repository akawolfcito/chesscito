import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import autoprefixer from "autoprefixer";
import type { Plugin } from "postcss";
import tailwindcss from "tailwindcss";
import type { UserConfig } from "vite";

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));
const localRequire = createRequire(import.meta.url);
const rendererPackage = localRequire.resolve("@lottiefiles/dotlottie-react/package.json");
const rendererRequire = createRequire(rendererPackage);

const configuredOrigin = process.env.CHESSCITO_ANDROID_SUPABASE_URL?.trim();
const isolatedRef = process.env.CHESSCITO_ANDROID_SUPABASE_PROJECT_REF?.trim();
const configuredKey = process.env.CHESSCITO_ANDROID_SUPABASE_PUBLISHABLE_KEY?.trim();
const googleOAuth = process.env.CHESSCITO_ANDROID_GOOGLE_OAUTH ?? "0";
const googleRestore = process.env.CHESSCITO_ANDROID_GOOGLE_RESTORE ?? "0";
if (!["0", "1"].includes(googleOAuth) || (googleOAuth === "1" && (!configuredOrigin || !configuredKey))) {
  throw new Error("Android Google login requires an isolated Supabase project.");
}
if (!["0", "1"].includes(googleRestore) || (googleRestore === "1" && googleOAuth !== "1")) {
  throw new Error("Android Google recovery requires Google OAuth and a verified signup guard.");
}
if (configuredOrigin || configuredKey || isolatedRef) {
  if (!isolatedRef || !/^[a-z0-9]{20}$/.test(isolatedRef) ||
    configuredOrigin !== `https://${isolatedRef}.supabase.co` ||
    configuredOrigin === process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()?.replace(/\/$/, "") ||
    !configuredKey || !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(configuredKey)) {
    throw new Error("Android sync requires the isolated .supabase.co project origin and its publishable key.");
  }
}

// Reuse the shared CSS layout offsets. Native WebView versions can report
// zero env() values while status/navigation bars still overlap the viewport.
const androidSafeAreas: Plugin = {
  postcssPlugin: "chesscito-android-safe-areas",
  OnceExit(root) {
    root.walkDecls((declaration) => {
      declaration.value = declaration.value.replace(
        /env\(safe-area-inset-(top|right|bottom|left)(?:,\s*([^)]*))?\)/g,
        (nativeEnv, side: string) => `max(var(--chesscito-android-safe-${side},0px), ${nativeEnv})`,
      );
    });
  },
};

// Vite and Next resolve different compatible PostCSS 8 patches in this
// workspace. Bridge their plugin types only at the Android config boundary.
type VitePostcss = Exclude<NonNullable<NonNullable<UserConfig["css"]>["postcss"]>, string>;
const postcssPlugins = [
  tailwindcss({ config: path("./tailwind.config.js") }),
  autoprefixer(),
  androidSafeAreas,
] as unknown as VitePostcss["plugins"];

const connectSources = ["'self'", configuredOrigin].filter(Boolean).join(" ");
const contentSecurityPolicy = [
  "default-src 'self'",
  // Existing Lottie expressions need JS evaluation and the local player uses WASM.
  "script-src 'self' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "worker-src 'self' blob:",
  "connect-src " + connectSources,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

export default {
  root: path("./"),
  envDir: false,
  envPrefix: [],
  plugins: [{
    name: "chesscito-android-network-boundary",
    apply: "build",
    transformIndexHtml() {
      return [
        { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: contentSecurityPolicy }, injectTo: "head-prepend" },
      ];
    },
  }],
  publicDir: path("./public"),
  resolve: {
    alias: [
      { find: /^@\/i18n\/navigation$/, replacement: path("./src/android/navigation.tsx") },
      { find: /^next\/navigation$/, replacement: path("./src/android/shims/next-navigation.ts") },
      { find: /^next\/link$/, replacement: path("./src/android/shims/next-link.tsx") },
      { find: /^next\/dynamic$/, replacement: path("./src/android/shims/next-dynamic.tsx") },
      { find: /^@lottiefiles\/dotlottie-react$/, replacement: path("./src/android/shims/dotlottie.ts") },
      { find: "android-dotlottie-renderer", replacement: localRequire.resolve("@lottiefiles/dotlottie-react/dist/browser/index.js") },
      { find: "android-dotlottie-wasm", replacement: rendererRequire.resolve("@lottiefiles/dotlottie-web/dotlottie-player.wasm") + "?url" },
      { find: /^wagmi$/, replacement: path("./src/android/shims/wagmi.ts") },
      { find: /^wagmi\/(actions|chains|connectors)$/, replacement: path("./src/android/shims/wagmi.ts") },
      { find: "@", replacement: path("./src") },
    ],
    dedupe: ["react", "react-dom"],
  },
  define: {
    "process.env": JSON.stringify({
      NEXT_PUBLIC_CHESSCITO_MODE: "learn",
      NEXT_PUBLIC_CHESSCITO_RUNTIME: "android",
      NEXT_PUBLIC_TELEMETRY_ENABLED: "false",
      NEXT_PUBLIC_ATTEMPT_LANE_ENABLED: "false",
      CHESSCITO_ANDROID_SUPABASE_URL: configuredOrigin,
      CHESSCITO_ANDROID_SUPABASE_PUBLISHABLE_KEY: configuredKey,
      CHESSCITO_ANDROID_GOOGLE_OAUTH: googleOAuth,
      CHESSCITO_ANDROID_GOOGLE_RESTORE: googleRestore,
    }),
  },
  css: {
    postcss: {
      plugins: postcssPlugins,
    },
  },
  oxc: { jsx: { runtime: "automatic" } },
  build: {
    outDir: "android-dist",
    target: "chrome109",
  },
} satisfies UserConfig;
