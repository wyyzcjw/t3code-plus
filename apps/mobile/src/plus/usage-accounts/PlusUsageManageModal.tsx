import { useAtomValue } from "@effect/atom-react";
import {
  applyCustomOrder,
  applyPlusLimitPreferences,
  moveOrderKey,
  PLUS_USAGE_DISPLAY_PREFS_KEY,
  readPlusUsageDisplayPrefs,
  type PlusUsageAccountPreference,
  type PlusUsageCardPreference,
  type PlusUsageDisplayPreferences,
} from "@t3tools/shared/plus/usageModelPresentation";
import type { LimitAccount, LimitPool } from "@t3tools/shared/usageLimits";
import { providerClients } from "@t3tools/client-runtime/provider-clients";
import { T, useGT } from "gt-react-native";
import { useState } from "react";
import { Modal, Pressable, ScrollView, Switch, TextInput, View } from "react-native";

import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { environmentServerConfigsAtom, serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";

export function useMobilePlusUsagePrefs() {
  const configs = useAtomValue(environmentServerConfigsAtom);
  const firstEntry = configs.entries().next().value;
  const environmentId = firstEntry ? firstEntry[0] : null;
  const plusRecord = firstEntry ? firstEntry[1]?.settings.plus : undefined;
  const prefs = readPlusUsageDisplayPrefs(plusRecord);
  const updateSettings = useAtomCommand(
    serverEnvironment.updateSettings,
    "plus usage display preferences",
  );

  const savePrefs = async (next: PlusUsageDisplayPreferences) => {
    if (!environmentId) return;
    await updateSettings({
      environmentId,
      input: {
        patch: {
          plus: {
            ...plusRecord,
            [PLUS_USAGE_DISPLAY_PREFS_KEY]: next,
          },
        },
      },
    });
  };

  return { prefs, canWrite: environmentId !== null, savePrefs };
}

export { applyPlusLimitPreferences };

export function PlusUsageManageModal({
  pool,
  poolKeys,
  prefs,
  visible,
  onClose,
  onSavePrefs,
}: {
  readonly pool: LimitPool | null;
  readonly poolKeys: ReadonlyArray<string>;
  readonly prefs: PlusUsageDisplayPreferences;
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly onSavePrefs: (next: PlusUsageDisplayPreferences) => Promise<void>;
}) {
  const gt = useGT();
  const [aliases, setAliases] = useState<Record<string, string>>({});
  if (!pool) return null;

  const providerLabel = providerClients.get(pool.driver)?.label ?? String(pool.driver);
  const cardPref: PlusUsageCardPreference = prefs.cards?.[pool.driver] ?? {};
  const poolIndex = poolKeys.indexOf(pool.driver);

  const uniqueAccounts = new Map<string, LimitAccount>();
  for (const win of pool.windows) {
    for (const member of win.members) {
      if (!uniqueAccounts.has(member.account.key)) {
        uniqueAccounts.set(member.account.key, member.account);
      }
    }
  }
  const orderedAccounts = applyCustomOrder(
    [...uniqueAccounts.values()],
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
    void onSavePrefs({ ...prefs, cards: nextCards });
  };

  const moveProvider = (delta: -1 | 1) => {
    const nextOrder = moveOrderKey(poolKeys, pool.driver, delta);
    if (!nextOrder) return;
    void onSavePrefs({ ...prefs, providerOrder: nextOrder });
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View className="flex-1 bg-background">
        <View className="flex-row items-center justify-between border-b border-border-subtle px-5 py-4">
          <Text className="text-lg font-t3-bold text-foreground">{providerLabel}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={gt`Done`}
            className="min-h-11 justify-center px-2"
            onPress={onClose}
          >
            <Text className="text-base font-t3-medium text-primary">
              <T>Done</T>
            </Text>
          </Pressable>
        </View>

        <ScrollView contentContainerClassName="gap-4 p-5">
          <View className="flex-row items-center justify-between rounded-2xl bg-grouped-card px-4 py-3">
            <Text className="text-base text-foreground">
              <T>Show provider card</T>
            </Text>
            <Switch
              value={cardPref.hidden !== true}
              onValueChange={(checked) => {
                const { hidden: _hidden, ...rest } = cardPref;
                commitCard(!checked ? { ...rest, hidden: true } : rest);
              }}
            />
          </View>

          {poolKeys.length > 1 ? (
            <View className="flex-row items-center justify-between rounded-2xl bg-grouped-card px-4 py-3">
              <Text className="text-base text-foreground">
                <T>Provider order</T>
              </Text>
              <View className="flex-row items-center gap-3">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={gt`Move provider up`}
                  disabled={poolIndex <= 0}
                  className="size-10 items-center justify-center rounded-full bg-background disabled:opacity-40"
                  onPress={() => moveProvider(-1)}
                >
                  <SymbolView name="arrow.up" size={15} tintColorClassName="accent-icon" />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={gt`Move provider down`}
                  disabled={poolIndex < 0 || poolIndex >= poolKeys.length - 1}
                  className="size-10 items-center justify-center rounded-full bg-background disabled:opacity-40"
                  onPress={() => moveProvider(1)}
                >
                  <SymbolView name="arrow.down" size={15} tintColorClassName="accent-icon" />
                </Pressable>
              </View>
            </View>
          ) : null}

          {orderedAccounts.map((account, index) => {
            const accPref = cardPref.accounts?.[account.key] ?? {};
            const defaultLabel = account.displayName ?? account.email ?? providerLabel;
            const aliasValue = aliases[account.key] ?? accPref.alias ?? "";
            const hiddenWindows = new Set(accPref.hiddenWindows ?? []);

            const commitAccount = (nextAcc: PlusUsageAccountPreference) => {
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
              <View key={account.key} className="gap-3 rounded-2xl bg-grouped-card p-4">
                <View className="flex-row items-center justify-between gap-2">
                  <Text className="flex-1 text-base font-t3-medium text-foreground">
                    {accPref.alias || defaultLabel}
                  </Text>
                  {orderedAccounts.length > 1 ? (
                    <View className="flex-row items-center gap-2">
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={gt`Move account up`}
                        disabled={index === 0}
                        className="size-9 items-center justify-center rounded-full bg-background disabled:opacity-40"
                        onPress={() => {
                          const nextOrder = moveOrderKey(accountKeys, account.key, -1);
                          if (nextOrder) commitCard({ ...cardPref, accountOrder: nextOrder });
                        }}
                      >
                        <SymbolView name="arrow.up" size={13} tintColorClassName="accent-icon" />
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={gt`Move account down`}
                        disabled={index === orderedAccounts.length - 1}
                        className="size-9 items-center justify-center rounded-full bg-background disabled:opacity-40"
                        onPress={() => {
                          const nextOrder = moveOrderKey(accountKeys, account.key, 1);
                          if (nextOrder) commitCard({ ...cardPref, accountOrder: nextOrder });
                        }}
                      >
                        <SymbolView name="arrow.down" size={13} tintColorClassName="accent-icon" />
                      </Pressable>
                    </View>
                  ) : null}
                  <Switch
                    value={accPref.hidden !== true}
                    onValueChange={(checked) => {
                      const { hidden: _hidden, ...rest } = accPref;
                      commitAccount(!checked ? { ...rest, hidden: true } : rest);
                    }}
                  />
                </View>

                <TextInput
                  value={aliasValue}
                  placeholder={defaultLabel}
                  maxLength={80}
                  onChangeText={(text) => setAliases((prev) => ({ ...prev, [account.key]: text }))}
                  onEndEditing={() => {
                    const trimmed = aliasValue.trim();
                    const { alias: _alias, ...rest } = accPref;
                    commitAccount(trimmed ? { ...rest, alias: trimmed } : rest);
                  }}
                  className="min-h-11 rounded-xl border border-border-subtle bg-background px-3 text-base text-foreground"
                  accessibilityLabel={gt`Account remark`}
                />

                {account.limits.windows.map((win) => {
                  const winKey = `${win.kind}:${win.id}`;
                  const winVisible = !hiddenWindows.has(winKey);
                  return (
                    <View key={winKey} className="flex-row items-center justify-between py-1">
                      <Text className="flex-1 text-sm text-foreground-muted">{win.label}</Text>
                      <Switch
                        value={winVisible}
                        onValueChange={(checked) => {
                          const nextSet = new Set(hiddenWindows);
                          if (checked) nextSet.delete(winKey);
                          else nextSet.add(winKey);
                          const { hiddenWindows: _hw, ...rest } = accPref;
                          commitAccount(
                            nextSet.size > 0 ? { ...rest, hiddenWindows: [...nextSet] } : rest,
                          );
                        }}
                      />
                    </View>
                  );
                })}
              </View>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}
