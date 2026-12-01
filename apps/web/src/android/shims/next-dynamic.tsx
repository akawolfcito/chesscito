import { lazy, Suspense, type ComponentType } from "react";

type Module<P> = ComponentType<P> | { default: ComponentType<P> };

export default function dynamic<P extends object>(
  load: () => Promise<Module<P>>,
  options?: { ssr?: boolean; loading?: ComponentType },
) {
  const Component = lazy(async () => {
    const loaded = await load();
    return typeof loaded === "object" && "default" in loaded ? loaded : { default: loaded };
  }) as unknown as ComponentType<P>;
  const Loading = options?.loading;
  return function LocalDynamicComponent(props: P) {
    return (
      <Suspense fallback={Loading ? <Loading /> : null}>
        <Component {...props} />
      </Suspense>
    );
  };
}
