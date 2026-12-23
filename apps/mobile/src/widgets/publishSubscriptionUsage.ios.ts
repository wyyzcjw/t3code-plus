import {
  subscriptionUsageTimeline as enhancedTimeline,
  type SubscriptionUsageSnapshot as EnhancedSnapshot,
} from "../plus/usage-widget/subscriptionUsageSnapshot";
import { getMessages } from "gt-react-native";
import { requireOptionalNativeModule } from "expo";
import {
  subscriptionUsageTimeline,
  type SubscriptionUsageSnapshot,
} from "./subscriptionUsageSnapshot";

let generation = 0;
export async function publishSubscriptionUsage(
  snapshot: SubscriptionUsageSnapshot | EnhancedSnapshot,
) {
  if (!requireOptionalNativeModule("ExpoWidgets")) return;
  const current = ++generation;
  if ("enhanced" in snapshot && snapshot.enhanced) {
    const { default: register } = await import("../plus/usage-widget/SubscriptionUsage");
    if (current === generation) register().updateTimeline(enhancedTimeline(snapshot, Date.now()));
    return;
  }
  const [m, { default: register }] = await Promise.all([
    getMessages(),
    import("./SubscriptionUsage"),
  ]);
  if (current === generation)
    register().updateTimeline(subscriptionUsageTimeline(snapshot, Date.now(), m));
}
