import { useSyncExternalStore } from "react";

import { isChatgptThemeEnabled, subscribeChatgptThemeEnabled } from "./chatgptTheme";

/** Whether the E1 theme is offered in theme pickers (plus.theme.chatgpt). */
export function useChatgptThemeEnabled(): boolean {
  return useSyncExternalStore(
    subscribeChatgptThemeEnabled,
    isChatgptThemeEnabled,
    isChatgptThemeEnabled,
  );
}
