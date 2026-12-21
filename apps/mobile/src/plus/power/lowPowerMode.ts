import { useMobileFlag } from "../useMobileFlag";
import { requireOptionalNativeModule } from "expo";
import { useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";

type Listener = () => void;

export interface NativeLowPowerModeModule {
  readonly isLowPowerModeEnabled?: () => boolean;
  readonly addListener?: (
    event: "lowPowerModeChange",
    listener: (event: { readonly enabled: boolean }) => void,
  ) => { readonly remove: () => void };
}

interface AppStateLike {
  readonly addEventListener: (
    event: "change",
    listener: (state: string) => void,
  ) => { readonly remove: () => void };
}

export interface LowPowerModeStore {
  readonly read: () => boolean;
  readonly subscribe: (onChange: Listener) => () => void;
}

export function createLowPowerModeStore(deps: {
  readonly platformOS: string;
  readonly getNativeModule: () => NativeLowPowerModeModule | null;
  readonly appState: AppStateLike;
}): LowPowerModeStore {
  let power: { remove: () => void } | undefined;
  let foreground: { remove: () => void } | undefined;
  let cached: boolean | null = null;
  let observing = false;
  const listeners = new Set<Listener>();

  const queryNative = (): boolean => {
    if (deps.platformOS !== "ios") return false;
    const mod = deps.getNativeModule();
    if (typeof mod?.isLowPowerModeEnabled !== "function") return false;
    try {
      return Boolean(mod.isLowPowerModeEnabled());
    } catch {
      return false;
    }
  };

  const setEnabled = (next: boolean) => {
    if (next === cached) return;
    cached = next;
    for (const listener of listeners) listener();
  };

  const read = (): boolean => {
    if (cached === null) {
      cached = queryNative();
    }
    return cached;
  };

  const subscribe = (onChange: Listener): (() => void) => {
    listeners.add(onChange);
    if (!observing && deps.platformOS === "ios") {
      observing = true;
      // Refresh synchronously before attaching so reads stay consistent across binary/OTA mismatches.
      cached = queryNative();
      const mod = deps.getNativeModule();
      if (typeof mod?.addListener === "function") {
        try {
          power = mod.addListener("lowPowerModeChange", (event) => {
            setEnabled(Boolean(event?.enabled));
          });
        } catch {
          // Older native binaries without the event fall back to AppState resume refreshes.
        }
      }
      foreground = deps.appState.addEventListener("change", (state) => {
        if (state === "active") {
          setEnabled(queryNative());
        }
      });
    }
    return () => {
      listeners.delete(onChange);
      if (listeners.size === 0) {
        power?.remove();
        foreground?.remove();
        power = undefined;
        foreground = undefined;
        observing = false;
        cached = null;
      }
    };
  };

  return { read, subscribe };
}

let cachedNativeModule: NativeLowPowerModeModule | null | undefined;
function getNativeControlsModule(): NativeLowPowerModeModule | null {
  if (cachedNativeModule === undefined) {
    cachedNativeModule =
      Platform.OS === "ios"
        ? requireOptionalNativeModule<NativeLowPowerModeModule>("T3NativeControls")
        : null;
  }
  return cachedNativeModule;
}

const defaultStore = createLowPowerModeStore({
  platformOS: Platform.OS,
  getNativeModule: getNativeControlsModule,
  appState: AppState,
});

const off = () => false;
const skip = () => () => {};
export function useLowPowerModeEnabled() {
  const enabled = useMobileFlag("plus.mobile.lowPowerMode", null) && Platform.OS === "ios";
  return useSyncExternalStore(
    enabled ? defaultStore.subscribe : skip,
    enabled ? defaultStore.read : off,
  );
}
