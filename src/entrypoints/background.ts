import type { CapturedElement } from './content';

let capturedElement: CapturedElement | null = null;

export default defineBackground(() => {
  browser.runtime.onMessage.addListener(
    (
      message: { type: string; data?: CapturedElement },
      _sender,
      sendResponse,
    ) => {
      if (message.type === 'activate-inspector') {
        // Send activate to content script on active tab
        browser.tabs.query({ active: true, currentWindow: true }).then(
          (tabs) => {
            const tabId = tabs[0]?.id;
            if (tabId != null) {
              browser.tabs
                .sendMessage(tabId, { type: 'activate' })
                .catch((err: unknown) => {
                  console.error('Failed to activate inspector:', err);
                });
            }
          },
          (err: unknown) => {
            console.error('Failed to query tabs:', err);
          },
        );
        sendResponse({ ok: true });
      } else if (message.type === 'element-captured') {
        capturedElement = message.data ?? null;
        // Try to reopen popup (Chrome MV3 supports this)
        if (browser.action.openPopup) {
          browser.action.openPopup().catch(() => {
            // Firefox or older Chrome — user will click icon manually
          });
        }
        sendResponse({ ok: true });
      } else if (message.type === 'get-captured-element') {
        sendResponse(capturedElement);
      }

      return true; // keep channel open for async sendResponse
    },
  );
});
