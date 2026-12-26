import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProvider } from "@t3tools/contracts/server";
import type { UnifiedSettings } from "@t3tools/contracts/settings";
import {
  favoriteModelOrderKey,
  moveFavoriteModelOrder,
  reorderFavoriteModelOrder,
  sortByFavoriteModelOrder,
} from "@t3tools/shared/plus/favoriteModelOrder";
import { T, useGT } from "gt-react";
import { ArrowDownIcon, ArrowUpIcon, GripVerticalIcon, StarIcon } from "lucide-react";
import { useState } from "react";

import { ProviderInstanceIcon } from "../../components/chat/ProviderInstanceIcon";
import { SettingsGroup } from "../../components/settings/SettingsGroup";
import { SettingResetButton, SettingsSection } from "../../components/settings/settingsLayout";
import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import {
  deriveProviderInstanceEntries,
  resolveProviderInstanceInitials,
  shouldShowInstanceBadge,
} from "../../providerInstances";

export function PlusFavoriteModelsSection(props: {
  readonly favorites: UnifiedSettings["favorites"];
  readonly favoriteOrder: ReadonlyArray<string>;
  readonly serverProviders: ReadonlyArray<ServerProvider>;
  readonly readOnly: boolean;
  readonly onReorder: (nextOrder: ReadonlyArray<string>) => void;
  readonly onResetOrder: () => void;
  readonly onToggleFavorite: (provider: ProviderInstanceId, model: string) => void;
}) {
  const gt = useGT();
  const [dragState, setDragState] = useState<{
    readonly fromKey: string | null;
    readonly overKey: string | null;
  }>({ fromKey: null, overKey: null });

  if (props.favorites.length === 0) return null;

  const providerById = new Map(
    props.serverProviders.map((provider) => [provider.instanceId, provider] as const),
  );
  const instanceEntries = deriveProviderInstanceEntries(props.serverProviders);
  const entryById = new Map(instanceEntries.map((entry) => [entry.instanceId, entry] as const));

  const items = props.favorites.map((favorite) => {
    const key = favoriteModelOrderKey(favorite.provider, favorite.model);
    const liveProvider = providerById.get(favorite.provider);
    const matchedModel = liveProvider?.models.find(
      (candidate) => candidate.slug === favorite.model,
    );
    const entry = entryById.get(favorite.provider);
    return {
      key,
      provider: favorite.provider,
      model: favorite.model,
      modelName: matchedModel?.name ?? favorite.model,
      providerLabel: entry?.displayName ?? liveProvider?.displayName ?? String(favorite.provider),
      entry,
    };
  });

  const orderedItems = sortByFavoriteModelOrder(items, (item) => item.key, props.favoriteOrder);
  const visibleKeys = orderedItems.map((item) => item.key);
  const canReorder = !props.readOnly && orderedItems.length > 1;

  const moveItem = (key: string, direction: "up" | "down") => {
    if (!canReorder) return;
    const next = moveFavoriteModelOrder(visibleKeys, props.favoriteOrder, key, direction);
    props.onReorder(next);
  };

  const dropItem = (fromKey: string, toKey: string) => {
    if (!canReorder || fromKey === toKey) return;
    const next = reorderFavoriteModelOrder(visibleKeys, props.favoriteOrder, fromKey, toKey);
    props.onReorder(next);
  };

  return (
    <SettingsSection
      title={gt`Favorite models`}
      description={gt`Drag or use the arrow buttons to set the order of starred models across providers and devices.`}
      headerAction={
        !props.readOnly && props.favoriteOrder.length > 0 ? (
          <SettingResetButton
            ariaLabel={gt`Reset favorite model order to default`}
            onClick={props.onResetOrder}
          />
        ) : null
      }
    >
      <SettingsGroup divided={false}>
        <div className="divide-y divide-border/50" data-plus-favorite-models-order="true">
          {orderedItems.map((item, index) => {
            const showBadge =
              item.entry !== undefined && shouldShowInstanceBadge(item.entry, instanceEntries);
            const badgeText =
              item.entry !== undefined && showBadge
                ? resolveProviderInstanceInitials(item.entry, instanceEntries)
                : undefined;
            const isDragging = dragState.fromKey === item.key;
            const isDropTarget = dragState.overKey === item.key && dragState.fromKey !== item.key;

            return (
              <div
                key={item.key}
                data-plus-favorite-row={item.key}
                draggable={canReorder}
                onDragStart={(event) => {
                  if (!canReorder) return;
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", item.key);
                  setDragState({ fromKey: item.key, overKey: null });
                }}
                onDragOver={(event) => {
                  if (!canReorder || !dragState.fromKey || dragState.fromKey === item.key) return;
                  event.preventDefault();
                  if (dragState.overKey !== item.key) {
                    setDragState({ fromKey: dragState.fromKey, overKey: item.key });
                  }
                }}
                onDrop={(event) => {
                  if (!canReorder) return;
                  event.preventDefault();
                  if (dragState.fromKey) {
                    dropItem(dragState.fromKey, item.key);
                  }
                  setDragState({ fromKey: null, overKey: null });
                }}
                onDragEnd={() => setDragState({ fromKey: null, overKey: null })}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 transition-colors sm:px-4",
                  canReorder && "cursor-grab active:cursor-grabbing",
                  isDragging && "opacity-45",
                  isDropTarget && "bg-muted/40",
                )}
              >
                {canReorder ? (
                  <GripVerticalIcon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground/70"
                  />
                ) : null}
                {item.entry ? (
                  <ProviderInstanceIcon
                    driverKind={item.entry.driverKind}
                    displayName={item.entry.displayName}
                    accentColor={item.entry.accentColor}
                    acpRegistryAgentId={item.entry.acpRegistryAgentId}
                    acpRegistryIconUrl={item.entry.acpRegistryIconUrl}
                    showBadge={showBadge}
                    badgeText={badgeText}
                    size="compact"
                    className="size-4 shrink-0"
                    iconClassName="size-4"
                  />
                ) : null}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-foreground">
                    {item.modelName}
                  </div>
                  <div className="truncate text-xs text-muted-foreground">{item.providerLabel}</div>
                </div>
                {!props.readOnly ? (
                  <div className="flex shrink-0 items-center gap-0.5">
                    {orderedItems.length > 1 ? (
                      <>
                        <Button
                          size="icon-xs"
                          variant="ghost-muted"
                          disabled={index === 0}
                          aria-label={gt`Move ${{ model: item.modelName }} up`}
                          onClick={() => moveItem(item.key, "up")}
                        >
                          <ArrowUpIcon className="size-3.5" />
                        </Button>
                        <Button
                          size="icon-xs"
                          variant="ghost-muted"
                          disabled={index === orderedItems.length - 1}
                          aria-label={gt`Move ${{ model: item.modelName }} down`}
                          onClick={() => moveItem(item.key, "down")}
                        >
                          <ArrowDownIcon className="size-3.5" />
                        </Button>
                      </>
                    ) : null}
                    <Button
                      size="icon-xs"
                      variant="ghost-muted"
                      aria-label={gt`Remove ${{ model: item.modelName }} from favorites`}
                      onClick={() => props.onToggleFavorite(item.provider, item.model)}
                    >
                      <StarIcon className="size-3.5 fill-current text-warning-foreground" />
                    </Button>
                  </div>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    <T>Read-only</T>
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </SettingsGroup>
    </SettingsSection>
  );
}
