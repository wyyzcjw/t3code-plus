import { parseNoTelemetry } from "./parse";

/**
 * E2 五层状态明细（只读），供 foundation 的 Plus 设置面板展示。
 * 放 web 端是因为面板在 web；server/desktop 各自的判定模块与此同契约
 * （同一开关 id、缺省开、需重启），此处不做运行时探测，只按开关值
 * 描述每层在开/关时的状态，避免面板为展示状态去发请求或读文件。
 */
export interface PrivacyLayerStatus {
  readonly id: "server-analytics" | "relay-tracing" | "web-traces" | "desktop" | "settings";
  readonly label: string;
  readonly labelEn: string;
  /** 开关开时该层是否处于去遥测状态 */
  readonly activeWhenEnabled: boolean;
  readonly description: string;
}

export const PRIVACY_LAYERS: ReadonlyArray<PrivacyLayerStatus> = [
  {
    id: "server-analytics",
    label: "服务端匿名上报",
    labelEn: "Server analytics",
    activeWhenEnabled: true,
    description:
      "AnalyticsService 的 record/flush/recordOwners 全空操作；不读、不生成匿名身份，不读本机账号文件。",
  },
  {
    id: "relay-tracing",
    label: "Relay 追踪",
    labelEn: "Relay tracing",
    activeWhenEnabled: true,
    description: "服务端与桌面端 relay tracing 关闭，客户端经 relayTracingAllowed 同步得知。",
  },
  {
    id: "web-traces",
    label: "前端 Traces 导出",
    labelEn: "Web trace export",
    activeWhenEnabled: true,
    description: "浏览器 traces 不再导出到服务端 OTLP/Axiom 通道。",
  },
  {
    id: "desktop",
    label: "桌面端拦截",
    labelEn: "Desktop blocking",
    activeWhenEnabled: true,
    description:
      "主进程写 T3CODE_TELEMETRY_ENABLED=false 与 T3CODE_OTEL_SDK_DISABLED=true，并拦截 posthog/ingest.t3.codes/axiom/clerk-telemetry 域名。",
  },
  {
    id: "settings",
    label: "设置页状态",
    labelEn: "Settings status",
    activeWhenEnabled: true,
    description: "本明细只读展示；开关整组生效，改动需重启。",
  },
];

export interface PrivacyStatus {
  readonly switchId: "plus.privacy.noTelemetry";
  readonly enabled: boolean;
  readonly requiresRestart: true;
  readonly layers: ReadonlyArray<PrivacyLayerStatus & { readonly active: boolean }>;
}

/** 按 settings.plus record 给出五层当前状态（面板渲染用）。 */
export function getPrivacyStatus(plusRecord: unknown): PrivacyStatus {
  const enabled = parseNoTelemetry(plusRecord);
  return {
    switchId: "plus.privacy.noTelemetry",
    enabled,
    requiresRestart: true,
    layers: PRIVACY_LAYERS.map((layer) => ({
      ...layer,
      active: enabled && layer.activeWhenEnabled,
    })),
  };
}
