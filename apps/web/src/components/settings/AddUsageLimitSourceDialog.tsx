import type { EnvironmentId, SecretReference, UnifiedSettings } from "@t3tools/contracts";
import { parseUrl, supportsBearerTokenTransport } from "@t3tools/shared/url";
import { T, useGT, Var } from "gt-react";
import { useId, useState } from "react";

import { useUpdateEnvironmentSettings } from "../../hooks/useSettings";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { sourceIdFromUrl } from "./AddUsageLimitSourceDialog.logic";
import { SecretSourceInput, useSecretSources } from "./SecretSourceInput";
import { Label } from "../ui/label";

/** Send the management key once to server secret storage; settings retain only a redaction marker. */
export function AddUsageLimitSourceDialog({
  open,
  onOpenChange,
  environmentId,
  environmentLabel,
  sources,
  kind = "cliproxy",
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly environmentId: EnvironmentId;
  readonly environmentLabel: string;
  readonly kind?: "cliproxy" | "http" | "magpie";
  readonly sources: UnifiedSettings["usageLimitSources"];
}) {
  const gt = useGT();
  const formId = useId();
  const updateSettings = useUpdateEnvironmentSettings(environmentId);
  const [label, setLabel] = useState("");
  const magpie = kind === "magpie";
  const [url, setUrl] = useState(magpie ? "auto" : "");
  const secretSources = useSecretSources(environmentId);
  const [keyDraft, setKeyDraft] = useState<string | SecretReference>("");
  const [keyValid, setKeyValid] = useState(true);
  const managementKey = typeof keyDraft === "string" ? keyDraft.trim() : keyDraft;
  const trimmedUrl = url.trim();
  const http = kind === "http" || magpie;
  const endpoint = parseUrl(trimmedUrl);
  const insecureToken =
    magpie && managementKey !== "" && endpoint !== null && !supportsBearerTokenTransport(endpoint);
  const httpsSuggestion =
    insecureToken && endpoint.protocol === "http:" && !endpoint.username && !endpoint.password
      ? `https://${endpoint.host}${endpoint.pathname}`
      : undefined;
  const canSave =
    keyValid &&
    !insecureToken &&
    (magpie && trimmedUrl === "auto"
      ? managementKey === ""
      : http
        ? endpoint !== null &&
          (!magpie || (!endpoint.search && !endpoint.hash)) &&
          /^https?:$/.test(endpoint.protocol) &&
          !endpoint.username &&
          !endpoint.password
        : trimmedUrl.length > 0 && managementKey !== "");

  const reset = () => {
    setLabel("");
    setUrl(magpie ? "auto" : "");
    setKeyDraft("");
    setKeyValid(true);
  };

  const save = () => {
    if (!canSave) return;
    const id = sourceIdFromUrl(trimmedUrl, sources, kind);
    updateSettings({
      usageLimitSources: {
        [id]: {
          kind: magpie ? "http" : kind,
          ...(label.trim() ? { label: label.trim() } : {}),
          url: trimmedUrl,
          managementKey,
          enabled: true,
        },
      },
    });
    reset();
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogPopup className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {magpie ? (
              <T>Connect Magpie</T>
            ) : http ? (
              <T>Add an HTTP quota source</T>
            ) : (
              <T>Add a CLIProxyAPI hub</T>
            )}
          </DialogTitle>
          <DialogDescription>
            {magpie ? (
              <T>Use auto for a local Magpie gateway, or enter a gateway URL to use a token.</T>
            ) : http ? (
              <T>
                Read quotas from an endpoint on <Var>{environmentLabel}</Var>.
              </T>
            ) : (
              <T>
                Show the quota of every Codex, Claude, and Grok account the hub pools, next to the
                providers on <Var>{environmentLabel}</Var>. The key stays on that server.
              </T>
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <form
            id={formId}
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="usage-source-url">
                {http ? <T>Endpoint URL</T> : <T>Hub URL</T>}
              </Label>
              <Input
                id="usage-source-url"
                placeholder={magpie ? "http://127.0.0.1:3425" : "https://hub.example.ts.net:8318"}
                aria-invalid={insecureToken || undefined}
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                autoFocus
              />
              {httpsSuggestion && (
                <button
                  type="button"
                  className="w-fit text-left text-xs text-primary underline"
                  onClick={() => setUrl(httpsSuggestion)}
                >
                  {httpsSuggestion}
                </button>
              )}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="usage-source-key">
                {http ? <T>Bearer token (optional)</T> : <T>Management key</T>}
              </Label>
              <SecretSourceInput
                id="usage-source-key"
                aria-label={http ? gt`Bearer token (optional)` : gt`Management key`}
                value={keyDraft}
                sources={secretSources}
                environmentId={environmentId}
                onChange={(event) => setKeyDraft(event.target.value)}
                onSecretChange={(secret) => setKeyDraft(secret ?? "")}
                onValidityChange={setKeyValid}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="usage-source-label">
                <T>Label (optional)</T>
              </Label>
              <Input
                id="usage-source-label"
                dir="auto"
                placeholder={magpie ? gt`Magpie` : gt`Defaults to the hub's host name`}
                value={label}
                onChange={(event) => setLabel(event.target.value)}
              />
            </div>
          </form>
        </DialogPanel>
        <DialogFooter variant="bare">
          <Button
            variant="outline"
            onClick={() => {
              reset();
              onOpenChange(false);
            }}
          >
            <T>Cancel</T>
          </Button>
          <Button type="submit" form={formId} disabled={!canSave}>
            {http ? <T>Add source</T> : <T>Add hub</T>}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
