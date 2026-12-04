import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import autoprefixer from "autoprefixer";
import type { Plugin } from "postcss";
import tailwindcss from "tailwindcss";
import { defineConfig, type UserConfig } from "vite";

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));
const localRequire = createRequire(import.meta.url);
const rendererPackage = localRequire.resolve("@lottiefiles/dotlottie-react/package.json");
const rendererRequire = createRequire(rendererPackage);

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

export default defineConfig(({ mode }) => {
  const integrated = mode === "web-learn-integrated";
  const web = integrated || mode === "web-learn";
  const configuredOrigin = (web ? process.env.CHESSCITO_WEB_SUPABASE_URL : process.env.CHESSCITO_ANDROID_SUPABASE_URL)?.trim();
  const isolatedRef = (web ? process.env.CHESSCITO_WEB_SUPABASE_PROJECT_REF : process.env.CHESSCITO_ANDROID_SUPABASE_PROJECT_REF)?.trim();
  const configuredKey = (web ? process.env.CHESSCITO_WEB_SUPABASE_PUBLISHABLE_KEY : process.env.CHESSCITO_ANDROID_SUPABASE_PUBLISHABLE_KEY)?.trim();
  const googleOAuth = web ? "0" : process.env.CHESSCITO_ANDROID_GOOGLE_OAUTH ?? "0";
  const googleRestore = web ? "0" : process.env.CHESSCITO_ANDROID_GOOGLE_RESTORE ?? "0";
  const adTestPublisher = web ? process.env.CHESSCITO_WEB_H5_TEST_PUBLISHER?.trim() : undefined;
  if (adTestPublisher && !/^ca-pub-[0-9]{16}$/.test(adTestPublisher)) {
    throw new Error("Web H5 test ads require a valid public publisher ID.");
  }
  if (web && (configuredOrigin || configuredKey || isolatedRef) &&
    isolatedRef !== "zqzgtkdwhoammgcdoysl") {
    throw new Error("Web backup must target the existing Chesscito Learn project.");
  }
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
      (web && configuredOrigin === process.env.SUPABASE_URL?.trim()?.replace(/\/$/, "")) ||
      !configuredKey || !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(configuredKey)) {
      throw new Error("Learn sync requires the isolated .supabase.co project origin and its publishable key.");
    }
  }

  const connectSources = ["'self'", configuredOrigin].filter(Boolean).join(" ");
  const adScript = adTestPublisher ? " https://pagead2.googlesyndication.com" : "";
  const contentSecurityPolicy = [
    "default-src 'self'",
    // Existing Lottie expressions need JS evaluation and the local player uses WASM.
    "script-src 'self' 'unsafe-eval'" + adScript,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "worker-src 'self' blob:",
    "connect-src " + connectSources,
    ...(adTestPublisher ? ["frame-src https://*.googlesyndication.com https://*.doubleclick.net"] : []),
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");

  return {
    root: path("./"),
    base: web ? "/training/" : "/",
    envDir: false,
    envPrefix: [],
    plugins: [{
      name: "chesscito-learn-network-boundary",
      apply: "build",
      transformIndexHtml(html) {
        return { html: web ? html.replace(", maximum-scale=1, user-scalable=no", "") : html, tags: [
          { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: contentSecurityPolicy }, injectTo: "head-prepend" },
          ...(web ? [{ tag: "meta", attrs: { name: "referrer", content: "no-referrer" }, injectTo: "head-prepend" as const }] : []),
        ] };
      },
    }],
    publicDir: integrated ? false : path("./public"),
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
      "process.env.NEXT_PUBLIC_CHESSCITO_RUNTIME": JSON.stringify(web ? "web-learn" : "android"),
      "process.env": JSON.stringify({
        NEXT_PUBLIC_CHESSCITO_MODE: "learn",
        NEXT_PUBLIC_CHESSCITO_RUNTIME: web ? "web-learn" : "android",
        NEXT_PUBLIC_TELEMETRY_ENABLED: "false",
        NEXT_PUBLIC_ATTEMPT_LANE_ENABLED: "false",
        CHESSCITO_WEB_SUPABASE_URL: web ? configuredOrigin : undefined,
        CHESSCITO_WEB_SUPABASE_PUBLISHABLE_KEY: web ? configuredKey : undefined,
        CHESSCITO_WEB_H5_TEST_PUBLISHER: adTestPublisher,
        CHESSCITO_ANDROID_SUPABASE_URL: web ? undefined : configuredOrigin,
        CHESSCITO_ANDROID_SUPABASE_PUBLISHABLE_KEY: web ? undefined : configuredKey,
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
      outDir: integrated ? "public/training" : web ? "learn-web-dist" : "android-dist",
      target: "chrome109",
    },
  } satisfies UserConfig;
});
