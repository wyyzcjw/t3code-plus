import { useAtomValue } from "@effect/atom-react";
import { hasFeatureFlag } from "@t3tools/client-runtime/state/server";
import { hasMcpFailuresAtom } from "../../state/presentation";
import { useEffect } from "react";
import { SETTINGS_NAV_LABELS, type SettingsPath } from "../../components/settings/settingsSearch";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { environmentServerConfigsAtom, primaryServerConfigAtom } from "../../state/server";
import { isPlusEnabled } from "../registry";

const key = "plus:settings:last-section";
const flag = "plus.workspace.rememberSettings";

function isSection(path: string | null): path is SettingsPath {
  if (!path || !Object.hasOwn(SETTINGS_NAV_LABELS, path)) return false;
  if (path === "/settings/secrets")
    return [...appAtomRegistry.get(environmentServerConfigsAtom).values()].some((config) =>
      hasFeatureFlag(config, "secretProviders"),
    );
  if (path === "/settings/tools")
    return (
      appAtomRegistry.get(hasMcpFailuresAtom) ||
      [...appAtomRegistry.get(environmentServerConfigsAtom).values()].some(
        ({ settings }) =>
          settings.mcpGatewayEnabled ||
          settings.disabledAgentMcpServers.length > 0 ||
          Object.keys(settings.mcpServers).length > 0,
      )
    );
  return true;
}

export function settingsEntry(): SettingsPath {
  const config = appAtomRegistry.get(primaryServerConfigAtom);
  if (config && isPlusEnabled(config.settings.plus, flag)) {
    try {
      const path = localStorage.getItem(key);
      if (isSection(path)) return path;
    } catch {
      return "/settings/general";
    }
  }
  return "/settings/general";
}

export function useRememberSection(path: string) {
  const enabled = useAtomValue(
    primaryServerConfigAtom,
    (config) => !!config && isPlusEnabled(config.settings.plus, flag),
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Persist the rendered section to device storage across sessions.
  useEffect(() => {
    if (!enabled || !isSection(path)) return;
    try {
      localStorage.setItem(key, path);
    } catch {
      // Private browsing can deny storage.
    }
  }, [enabled, path]);
  return enabled;
}
