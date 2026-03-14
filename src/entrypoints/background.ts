import type { CapturedElement } from './content';

let capturedElement: CapturedElement | null = null;

export default defineBackground(() => {
  browser.runtime.onMessage.addListener(
    (
      message: {
        type: string;
        data?: CapturedElement;
        targetDir?: string;
        filename?: string;
        content?: string;
        apiUrl?: string;
      },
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
      } else if (message.type === 'save-annotation') {
        const { targetDir, filename, content, apiUrl } = message;
        if (!apiUrl || !targetDir || !filename || !content) {
          sendResponse({ ok: false, error: 'Missing required fields' });
          return true;
        }

        fetch(`${apiUrl}/save-annotation`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetDir, filename, content }),
        })
          .then((res) => res.json())
          .then((data: { ok: boolean; path?: string; error?: string }) => {
            sendResponse(data);
          })
          .catch((err: unknown) => {
            const message =
              err instanceof TypeError ? 'Dev server not running' : String(err);
            sendResponse({ ok: false, error: message });
          });
      }

      return true; // keep channel open for async sendResponse
    },
  );
});
