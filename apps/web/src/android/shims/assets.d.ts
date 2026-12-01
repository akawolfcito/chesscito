declare module "android-dotlottie-renderer" {
  export { DotLottieReact, setWasmUrl } from "@lottiefiles/dotlottie-react";
}

declare module "android-dotlottie-wasm" {
  const url: string;
  export default url;
}
