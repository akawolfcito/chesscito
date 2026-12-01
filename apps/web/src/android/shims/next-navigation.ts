import { useAndroidLocation, useAndroidRouter, useSearchParams } from "../navigation";

export { useSearchParams };

export function useRouter() {
  return useAndroidRouter(false);
}

export function usePathname() {
  return useAndroidLocation().pathname;
}
