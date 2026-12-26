import { msg, useGT, useMessages, type Msg } from "gt-react-native";
import * as Dialog from "../../components/ui/Dialog";
import { useAtomValue } from "@effect/atom-react";
import {
  pullRequestRoutingConnectionKey,
  pullRequestRoutingPermissionFor,
  type PullRequestRoutingPermission,
} from "@t3tools/client-runtime/connection";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { useState } from "react";

import { environmentCatalog } from "../../connection/catalog";
import { useAtomCommand } from "../../state/use-atom-command";

export const PULL_REQUEST_ROUTING_OPTIONS: ReadonlyArray<{
  readonly value: PullRequestRoutingPermission;
  readonly label: string | Msg;
  readonly description: string;
}> = [
  {
    value: "off",
    label: msg({ context: "pull request routing permission" })`Off`,
    description: msg("Keep source control requests on this environment."),
  },
  {
    value: "read",
    label: msg("Read PRs"),
    description: msg("Share PR data with other enabled environments."),
  },
  {
    value: "read-write",
    label: msg("Read and act"),
    description: msg(
      "Actions may use broader source control permissions than the original environment.",
    ),
  },
];

export function useEnvironmentPullRequestRouting(environmentId: EnvironmentId) {
  const gt = useGT();
  const m = useMessages();
  const catalog = useAtomValue(environmentCatalog.catalogValueAtom);
  const permissions = useAtomValue(environmentCatalog.pullRequestRoutingPermissionsValueAtom);
  const update = useAtomCommand(environmentCatalog.setPullRequestRoutingPermission);
  const [saving, setSaving] = useState(false);

  const entry = catalog.entries.get(environmentId);
  const available = entry !== undefined && pullRequestRoutingConnectionKey(entry) !== null;
  const permission: PullRequestRoutingPermission =
    entry !== undefined ? pullRequestRoutingPermissionFor(entry, permissions) : "off";
  const disabled = !catalog.isReady || saving || !available;
  const label = m(
    PULL_REQUEST_ROUTING_OPTIONS.find((option) => option.value === permission)?.label ?? "",
  );

  const setPermission = (next: PullRequestRoutingPermission) => {
    if (disabled || next === permission) return;
    setSaving(true);
    void update({ environmentId, permission: next }).then((result) => {
      setSaving(false);
      if (result._tag === "Failure") {
        Dialog.alert(
          gt`Could not save pull request routing permission`,
          gt`Try again before leaving this screen.`,
        );
      }
    });
  };

  return {
    available,
    permission,
    label,
    disabled,
    saving,
    setPermission,
  } as const;
}
