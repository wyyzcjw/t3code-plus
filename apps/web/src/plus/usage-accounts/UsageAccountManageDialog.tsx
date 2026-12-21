import { useAtomValue } from "@effect/atom-react";
import { Atom } from "effect/reactivity";
import {
  applyCustomOrder,
  applyPlusLimitPreferences,
  clearHiddenPlusUsagePrefs,
  moveOrderKey,
  PLUS_USAGE_DISPLAY_PREFS_KEY,
  readPlusUsageDisplayPrefs,
  type PlusUsageAccountPreference,
  type PlusUsageCardPreference,
  type PlusUsageDisplayPreferences,
} from "@t3tools/shared/plus/usageModelPresentation";
import type { LimitAccount, LimitPool } from "@t3tools/shared/usageLimits";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  EyeIcon,
  RotateCcwIcon,
  SlidersHorizontalIcon,
} from "lucide-react";
import { T, useGT, Var, plural, part } from "gt-react";
import { useState } from "react";

import { ProviderInstanceIcon } from "../../components/chat/ProviderInstanceIcon";
import { providerClients } from "../../components/settings/providerDriverMeta";
import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { Switch } from "../../components/ui/switch";
import { primaryEnvironmentIdAtom } from "../../state/primaryEnvironment";
import { primaryServerSettingsAtom, serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";

const NO_WRITE_PERMISSION_ATOM = Atom.make(false);

export function usePlusUsageDisplayState() {
  const environmentId = useAtomValue(primaryEnvironmentIdAtom);
  const settings = useAtomValue(primaryServerSettingsAtom);
  const canWrite = useAtomValue(
    environmentId !== null
      ? serverEnvironment.updateSettings.permissionAtom(environmentId)
      : NO_WRITE_PERMISSION_ATOM,
  );
  const updateSettings = useAtomCommand(serverEnvironment.updateSettings, { reportFailure: false });
  const prefs = readPlusUsageDisplayPrefs(settings?.plus);

  const savePrefs = async (next: PlusUsageDisplayPreferences) => {
    if (environmentId === null || !canWrite) return;
    await updateSettings({
      environmentId,
      input: {
        patch: {
          plus: {
            ...settings?.plus,
            [PLUS_USAGE_DISPLAY_PREFS_KEY]: next,
          },
        },
      },
    });
  };

  return { prefs, canWrite: Boolean(environmentId !== null && canWrite), savePrefs };
}

export { applyPlusLimitPreferences, clearHiddenPlusUsagePrefs };

function AliasInput({
  accountKey,
  initialAlias,
  placeholder,
  disabled,
  onCommit,
}: {
  readonly accountKey: string;
  readonly initialAlias: string;
  readonly placeholder: string;
  readonly disabled: boolean;
  readonly onCommit: (alias: string) => void;
}) {
  const gt = useGT();
  const [draft, setDraft] = useState(initialAlias);
  const [lastInitial, setLastInitial] = useState(initialAlias);
  if (lastInitial !== initialAlias) {
    setLastInitial(initialAlias);
    setDraft(initialAlias);
  }
  const commit = () => {
    const trimmed = draft.trim();
    if (trimmed !== initialAlias) onCommit(trimmed);
  };
  return (
    <div className="flex items-center gap-2">
      <label
        htmlFor={`plus-usage-alias-${accountKey}`}
        className="shrink-0 text-xs text-muted-foreground"
      >
        <T>Remark</T>
      </label>
      <Input
        id={`plus-usage-alias-${accountKey}`}
        size="sm"
        value={draft}
        disabled={disabled}
        placeholder={placeholder}
        maxLength={80}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        aria-label={gt`Account remark for ${{ name: placeholder }}`}
      />
    </div>
  );
}

export function PlusUsagePoolHeaderControls({
  pool,
  poolKeys,
  prefs,
  canWrite,
  onSavePrefs,
  onOpenManage,
}: {
  readonly pool: LimitPool;
  readonly poolKeys: ReadonlyArray<string>;
  readonly prefs: PlusUsageDisplayPreferences;
  readonly canWrite: boolean;
  readonly onSavePrefs: (next: PlusUsageDisplayPreferences) => Promise<void>;
  readonly onOpenManage: (driver: string) => void;
}) {
  const gt = useGT();
  const label = providerClients.get(pool.driver)?.label ?? String(pool.driver);
  const index = poolKeys.indexOf(pool.driver);

  const movePool = (delta: -1 | 1) => {
    const nextOrder = moveOrderKey(poolKeys, pool.driver, delta);
    if (!nextOrder) return;
    void onSavePrefs({ ...prefs, providerOrder: nextOrder });
  };

  return (
    <div className="ms-auto flex items-center gap-1">
      {canWrite && poolKeys.length > 1 ? (
        <>
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            disabled={index <= 0}
            aria-label={gt`Move ${{ provider: label }} up`}
            onClick={() => movePool(-1)}
          >
            <ArrowUpIcon aria-hidden />
          </Button>
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            disabled={index < 0 || index >= poolKeys.length - 1}
            aria-label={gt`Move ${{ provider: label }} down`}
            onClick={() => movePool(1)}
          >
            <ArrowDownIcon aria-hidden />
          </Button>
        </>
      ) : null}
      <Button
        type="button"
        size="xs"
        variant="ghost"
        aria-label={gt`Manage ${{ provider: label }} accounts and quota windows`}
        onClick={() => onOpenManage(pool.driver)}
      >
        <SlidersHorizontalIcon aria-hidden />
        <T>Manage</T>
      </Button>
    </div>
  );
}

export function PlusUsageHiddenToolbar({
  hiddenPoolCount,
  showHidden,
  canWrite,
  onToggleShowHidden,
  onRestoreAll,
}: {
  readonly hiddenPoolCount: number;
  readonly showHidden: boolean;
  readonly canWrite: boolean;
  readonly onToggleShowHidden: () => void;
  readonly onRestoreAll: () => void;
}) {
  const gt = useGT();
  if (hiddenPoolCount === 0 && !showHidden) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-muted/30 px-3.5 py-2 text-xs text-muted-foreground">
      <span>
        {gt`${plural({ count: hiddenPoolCount }, { one: part`${{ count: hiddenPoolCount }} hidden provider card`, other: part`${{ count: hiddenPoolCount }} hidden provider cards` })}`}
      </span>
      <div className="flex items-center gap-1.5">
        <Button type="button" size="xs" variant="ghost" onClick={onToggleShowHidden}>
          <EyeIcon aria-hidden />
          {showHidden ? <T>Hide filtered</T> : <T>Show hidden</T>}
        </Button>
        {canWrite && hiddenPoolCount > 0 ? (
          <Button type="button" size="xs" variant="outline" onClick={onRestoreAll}>
            <RotateCcwIcon aria-hidden />
            <T>Restore all</T>
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export function UsageAccountManageDialog({
  pool,
  prefs,
  canWrite,
  open,
  onOpenChange,
  onSavePrefs,
}: {
  readonly pool: LimitPool | null;
  readonly prefs: PlusUsageDisplayPreferences;
  readonly canWrite: boolean;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSavePrefs: (next: PlusUsageDisplayPreferences) => Promise<void>;
}) {
  const gt = useGT();
  if (!pool) return null;

  const label = providerClients.get(pool.driver)?.label ?? String(pool.driver);
  const cardPref: PlusUsageCardPreference = prefs.cards?.[pool.driver] ?? {};

  const uniqueAccountsMap = new Map<string, LimitAccount>();
  for (const win of pool.windows) {
    for (const member of win.members) {
      if (!uniqueAccountsMap.has(member.account.key)) {
        uniqueAccountsMap.set(member.account.key, member.account);
      }
    }
  }
  const orderedAccounts = applyCustomOrder(
    [...uniqueAccountsMap.values()],
    (acc) => acc.key,
    cardPref.accountOrder,
  );
  const accountKeys = orderedAccounts.map((acc) => acc.key);

  const commitCard = (nextCard: PlusUsageCardPreference | null) => {
    const nextCards = { ...prefs.cards };
    if (!nextCard || Object.keys(nextCard).length === 0) {
      delete nextCards[pool.driver];
    } else {
      nextCards[pool.driver] = nextCard;
    }
    void onSavePrefs({
      ...prefs,
      cards: nextCards,
    });
  };

  const moveAccount = (accKey: string, delta: -1 | 1) => {
    const nextOrder = moveOrderKey(accountKeys, accKey, delta);
    if (!nextOrder) return;
    commitCard({ ...cardPref, accountOrder: nextOrder });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>
            <span className="inline-flex items-center gap-2">
              <ProviderInstanceIcon
                driverKind={pool.driver}
                displayName={label}
                indicatorBackground="var(--popover)"
                className="size-5"
                iconClassName="size-4 text-foreground/80"
              />
              <Var>{label}</Var>
            </span>
          </DialogTitle>
          <DialogDescription>
            <T>
              Customize account remarks, display order, and visible quota windows across your
              devices.
            </T>
          </DialogDescription>
        </DialogHeader>

        <DialogPanel>
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border/60 px-3 py-2.5 text-sm">
              <span>
                <T>Show provider card on Limits page</T>
              </span>
              <Switch
                checked={cardPref.hidden !== true}
                disabled={!canWrite}
                aria-label={gt`Show ${{ provider: label }} card`}
                onCheckedChange={(checked) => {
                  const { hidden: _hidden, ...rest } = cardPref;
                  commitCard(!checked ? { ...rest, hidden: true } : rest);
                }}
              />
            </div>

            {orderedAccounts.map((account, index) => {
              const accPref = cardPref.accounts?.[account.key] ?? {};
              const defaultName = account.displayName ?? account.email ?? label;
              const hiddenWindows = new Set(accPref.hiddenWindows ?? []);

              const commitAcc = (nextAcc: PlusUsageAccountPreference) => {
                const nextAccounts = { ...cardPref.accounts };
                if (Object.keys(nextAcc).length === 0) {
                  delete nextAccounts[account.key];
                } else {
                  nextAccounts[account.key] = nextAcc;
                }
                const { accounts: _accounts, ...restCard } = cardPref;
                commitCard(
                  Object.keys(nextAccounts).length > 0
                    ? { ...restCard, accounts: nextAccounts }
                    : restCard,
                );
              };

              return (
                <div
                  key={account.key}
                  className="flex flex-col gap-3 rounded-xl border border-border/60 bg-card p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-foreground">
                        {accPref.alias || defaultName}
                      </div>
                      {account.plan ? (
                        <div className="truncate text-xs text-muted-foreground">{account.plan}</div>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {orderedAccounts.length > 1 ? (
                        <>
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            disabled={!canWrite || index === 0}
                            aria-label={gt`Move account up`}
                            onClick={() => moveAccount(account.key, -1)}
                          >
                            <ArrowUpIcon aria-hidden />
                          </Button>
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            disabled={!canWrite || index === orderedAccounts.length - 1}
                            aria-label={gt`Move account down`}
                            onClick={() => moveAccount(account.key, 1)}
                          >
                            <ArrowDownIcon aria-hidden />
                          </Button>
                        </>
                      ) : null}
                      <Switch
                        size="sm"
                        checked={accPref.hidden !== true}
                        disabled={!canWrite}
                        aria-label={gt`Show account ${{ name: defaultName }}`}
                        onCheckedChange={(checked) => {
                          const { hidden: _hidden, ...rest } = accPref;
                          commitAcc(!checked ? { ...rest, hidden: true } : rest);
                        }}
                      />
                    </div>
                  </div>

                  <AliasInput
                    accountKey={account.key}
                    initialAlias={accPref.alias ?? ""}
                    placeholder={defaultName}
                    disabled={!canWrite}
                    onCommit={(alias) => {
                      const { alias: _alias, ...rest } = accPref;
                      commitAcc(alias ? { ...rest, alias } : rest);
                    }}
                  />

                  {account.limits.windows.length > 0 ? (
                    <div className="flex flex-col gap-1.5 border-t border-border/50 pt-2.5">
                      <span className="text-xs font-medium text-muted-foreground">
                        <T>Quota windows</T>
                      </span>
                      {account.limits.windows.map((win) => {
                        const winKey = `${win.kind}:${win.id}`;
                        const visible = !hiddenWindows.has(winKey);
                        return (
                          <div
                            key={winKey}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="truncate text-foreground/85">{win.label}</span>
                            <Switch
                              size="sm"
                              checked={visible}
                              disabled={!canWrite}
                              aria-label={gt`Show quota window ${{ window: win.label }}`}
                              onCheckedChange={(checked) => {
                                const nextSet = new Set(hiddenWindows);
                                if (checked) nextSet.delete(winKey);
                                else nextSet.add(winKey);
                                const { hiddenWindows: _hw, ...rest } = accPref;
                                commitAcc(
                                  nextSet.size > 0
                                    ? { ...rest, hiddenWindows: [...nextSet] }
                                    : rest,
                                );
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </DialogPanel>

        <DialogFooter>
          {canWrite && prefs.cards?.[pool.driver] !== undefined ? (
            <Button type="button" variant="outline" onClick={() => commitCard(null)}>
              <RotateCcwIcon aria-hidden />
              <T>Reset provider</T>
            </Button>
          ) : null}
          <Button type="button" onClick={() => onOpenChange(false)}>
            <T>Done</T>
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
