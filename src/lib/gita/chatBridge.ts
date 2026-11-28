/**
 * Tiny bridge so any screen can hand a query to the (always-mounted) chat view
 * without lifting all chat state into the app shell.
 */
let sendHandler: ((text: string) => void) | null = null;

export function registerChatSend(handler: ((text: string) => void) | null): void {
  sendHandler = handler;
}

export function requestChatSend(text: string): boolean {
  if (!sendHandler) return false;
  sendHandler(text);
  return true;
}
