import type { CapturedElement } from './content';

let capturedElement: CapturedElement | null = null;
let reinspectAnnotationId: string | null = null;
let reinspectHistory: unknown[] | null = null;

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
        annotationFilePath?: string;
        claudeOptions?: Record<string, unknown>;
        projectRoot?: string;
        id?: string;
        history?: unknown[];
        settings?: Record<string, unknown>;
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
        const element = capturedElement;
        capturedElement = null; // consume once
        sendResponse(element);
      } else if (message.type === 'get-page-config') {
        browser.tabs.query({ active: true, currentWindow: true }).then(
          (tabs) => {
            const tabId = tabs[0]?.id;
            if (tabId != null) {
              browser.tabs
                .sendMessage(tabId, { type: 'get-page-config' })
                .then(
                  (response: {
                    apiUrl: string | null;
                    projectRoot: string | null;
                  }) => {
                    sendResponse(response);
                  },
                )
                .catch(() => {
                  sendResponse({ apiUrl: null, projectRoot: null });
                });
            } else {
              sendResponse({ apiUrl: null, projectRoot: null });
            }
          },
          () => {
            sendResponse({ apiUrl: null, projectRoot: null });
          },
        );
      } else if (message.type === 'list-annotations') {
        const { apiUrl, projectRoot } = message;
        if (!apiUrl || !projectRoot) {
          sendResponse({ ok: false, error: 'Missing apiUrl or projectRoot' });
          return true;
        }
        fetch(
          `${apiUrl}/list-annotations?projectRoot=${encodeURIComponent(projectRoot)}`,
        )
          .then((res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.json();
          })
          .then((data: unknown) => sendResponse(data))
          .catch((err: unknown) => {
            sendResponse({ ok: false, error: String(err) });
          });
      } else if (message.type === 'get-annotation') {
        const { apiUrl, projectRoot, id } = message;
        if (!apiUrl || !projectRoot || !id) {
          sendResponse({ ok: false, error: 'Missing required fields' });
          return true;
        }
        fetch(
          `${apiUrl}/get-annotation?projectRoot=${encodeURIComponent(projectRoot)}&id=${encodeURIComponent(id)}`,
        )
          .then((res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.json();
          })
          .then((data: unknown) => sendResponse(data))
          .catch((err: unknown) => {
            sendResponse({ ok: false, error: String(err) });
          });
      } else if (message.type === 'launch-claude') {
        const { apiUrl, annotationFilePath, claudeOptions } = message;
        if (!apiUrl) {
          sendResponse({ ok: false, error: 'Missing apiUrl' });
          return true;
        }
        fetch(`${apiUrl}/launch-claude`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            annotationFilePath: annotationFilePath ?? null,
            claudeOptions: claudeOptions ?? null,
          }),
        })
          .then((res) => res.json())
          .then((data: unknown) => sendResponse(data))
          .catch((err: unknown) => {
            sendResponse({ ok: false, error: String(err) });
          });
      } else if (message.type === 'set-reinspect-id') {
        reinspectAnnotationId = message.id ?? null;
        reinspectHistory = (message.history as unknown[]) ?? null;
        sendResponse({ ok: true });
      } else if (message.type === 'get-reinspect-id') {
        const id = reinspectAnnotationId;
        const history = reinspectHistory;
        reinspectAnnotationId = null; // consume once
        reinspectHistory = null;
        sendResponse({ id, history });
      } else if (message.type === 'get-settings') {
        const { apiUrl, projectRoot } = message;
        if (!apiUrl || !projectRoot) {
          sendResponse({ ok: false, error: 'Missing apiUrl or projectRoot' });
          return true;
        }
        fetch(
          `${apiUrl}/get-settings?projectRoot=${encodeURIComponent(projectRoot)}`,
        )
          .then((res) => {
            const ct = res.headers.get('content-type') || '';
            if (!ct.includes('application/json')) {
              throw new Error(
                'Dev server did not return JSON — restart the dev server to load the updated plugin',
              );
            }
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.json();
          })
          .then((data: unknown) => sendResponse(data))
          .catch((err: unknown) => {
            sendResponse({ ok: false, error: String(err) });
          });
      } else if (message.type === 'save-settings') {
        const { apiUrl, projectRoot } = message;
        if (!apiUrl || !projectRoot) {
          sendResponse({ ok: false, error: 'Missing apiUrl or projectRoot' });
          return true;
        }
        fetch(`${apiUrl}/save-settings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            projectRoot,
            settings: message.settings,
          }),
        })
          .then((res) => {
            const ct = res.headers.get('content-type') || '';
            if (!ct.includes('application/json')) {
              throw new Error(
                'Dev server did not return JSON — restart the dev server to load the updated plugin',
              );
            }
            return res.json();
          })
          .then((data: unknown) => sendResponse(data))
          .catch((err: unknown) => {
            sendResponse({ ok: false, error: String(err) });
          });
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
