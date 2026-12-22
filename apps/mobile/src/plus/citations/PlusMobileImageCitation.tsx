import type { AssistantCitation, EnvironmentId, MessageId, ThreadId } from "@t3tools/contracts";
import { createContext, useContext } from "react";

export interface PlusMobileImageCitationSource {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly messageId: MessageId;
  readonly onCiteAssistantText: (citation: AssistantCitation) => void;
}

export const PlusMobileImageCitationContext = createContext<PlusMobileImageCitationSource | null>(
  null,
);

export function usePlusMobileImageCitation() {
  return useContext(PlusMobileImageCitationContext);
}
