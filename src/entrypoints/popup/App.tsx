import { useEffect, useState, useCallback } from 'react';
import type { CapturedElement } from '../content';
import type { PageState, PageConfig } from './types';
import { StartPage } from './pages/StartPage';
import { IndexPage } from './pages/IndexPage';
import { DetailPage } from './pages/DetailPage';
import { SendConfirmPage } from './pages/SendConfirmPage';

export default function App() {
  const [pageState, setPageState] = useState<PageState>({ page: 'start' });
  const [history, setHistory] = useState<PageState[]>([]);
  const [pageConfig, setPageConfig] = useState<PageConfig>({
    apiUrl: null,
    projectRoot: null,
  });

  const navigate = useCallback((newState: PageState) => {
    setPageState((current) => {
      setHistory((prev) => [...prev, current]);
      return newState;
    });
  }, []);

  const goBack = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const newHistory = [...prev];
      const previous = newHistory.pop()!;
      setPageState(previous);
      return newHistory;
    });
  }, []);

  // Fetch page config on mount
  useEffect(() => {
    void browser.runtime
      .sendMessage({ type: 'get-page-config' })
      .then((config: PageConfig) => {
        setPageConfig(config);
      })
      .catch(() => {});
  }, []);

  // Check for captured element on mount
  useEffect(() => {
    void browser.runtime
      .sendMessage({ type: 'get-captured-element' })
      .then((data: CapturedElement | null) => {
        if (data) {
          // Check if we have a pending reinspect state (annotation ID + history)
          void browser.runtime
            .sendMessage({ type: 'get-reinspect-id' })
            .then(
              (result: { id: string | null; history: PageState[] | null }) => {
                if (result.history) {
                  setHistory(result.history);
                }
                setPageState({
                  page: 'detail',
                  element: data,
                  annotationId: result.id ?? undefined,
                });
              },
            )
            .catch(() => {
              navigate({ page: 'detail', element: data });
            });
        }
      })
      .catch(() => {});
  }, [navigate]);

  function handleInspect() {
    void browser.runtime
      .sendMessage({ type: 'activate-inspector' })
      .then(() => {
        window.close();
      });
  }

  function handleReinspect(annotationId?: string) {
    // Store the annotation ID and history so we can restore navigation after re-inspect
    void browser.runtime.sendMessage({
      type: 'set-reinspect-id',
      id: annotationId ?? null,
      history: [...history, pageState],
    });
    void browser.runtime
      .sendMessage({ type: 'activate-inspector' })
      .then(() => {
        window.close();
      });
  }

  switch (pageState.page) {
    case 'start':
      return (
        <StartPage
          pageConfig={pageConfig}
          onInspect={handleInspect}
          onAnnotations={() => navigate({ page: 'index' })}
        />
      );

    case 'detail':
      return (
        <DetailPage
          element={pageState.element}
          annotationId={pageState.annotationId}
          pageConfig={pageConfig}
          onBack={goBack}
          onReinspect={handleReinspect}
          onSend={(id) => navigate({ page: 'send-confirm', annotationId: id })}
        />
      );

    case 'index':
      return (
        <IndexPage
          pageConfig={pageConfig}
          onBack={goBack}
          onSelect={(id) => navigate({ page: 'detail', annotationId: id })}
        />
      );

    case 'send-confirm':
      return (
        <SendConfirmPage
          annotationId={pageState.annotationId}
          pageConfig={pageConfig}
          onBack={goBack}
        />
      );
  }
}
