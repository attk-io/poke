import { useEffect, useReducer, useState } from 'react';
import type { CapturedElement } from '../content';
import type { PageState, PageConfig, NavState, NavAction } from './types';
import { StartPage } from './pages/StartPage';
import { IndexPage } from './pages/IndexPage';
import { DetailPage } from './pages/DetailPage';
import { SendConfirmPage } from './pages/SendConfirmPage';
import { SettingsPage } from './pages/SettingsPage';

function navReducer(state: NavState, action: NavAction): NavState {
  switch (action.type) {
    case 'navigate':
      return {
        current: action.to,
        history: [...state.history, state.current],
      };
    case 'go_back': {
      if (state.history.length === 0) return state;
      const newHistory = [...state.history];
      const previous = newHistory.pop()!;
      return { current: previous, history: newHistory };
    }
    case 'restore':
      return { current: action.current, history: action.history };
  }
}

const initialNav: NavState = {
  current: { page: 'start' },
  history: [],
};

export default function App() {
  const [nav, dispatch] = useReducer(navReducer, initialNav);
  const [pageConfig, setPageConfig] = useState<PageConfig>({
    apiUrl: null,
    projectRoot: null,
  });

  const pageState = nav.current;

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
                  // Reinspect path: restore saved history
                  dispatch({
                    type: 'restore',
                    current: {
                      page: 'detail',
                      element: data,
                      annotationId: result.id ?? undefined,
                    },
                    history: result.history,
                  });
                } else {
                  // Fresh capture path: seed history with start page
                  dispatch({
                    type: 'restore',
                    current: { page: 'detail', element: data },
                    history: [{ page: 'start' }],
                  });
                }
              },
            )
            .catch(() => {
              dispatch({
                type: 'restore',
                current: { page: 'detail', element: data },
                history: [{ page: 'start' }],
              });
            });
        }
      })
      .catch(() => {});
  }, []);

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
      history: nav.history,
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
          onAnnotations={() =>
            dispatch({ type: 'navigate', to: { page: 'index' } })
          }
          onSettings={() =>
            dispatch({ type: 'navigate', to: { page: 'settings' } })
          }
        />
      );

    case 'detail':
      return (
        <DetailPage
          element={pageState.element}
          annotationId={pageState.annotationId}
          pageConfig={pageConfig}
          onBack={() => dispatch({ type: 'go_back' })}
          onReinspect={handleReinspect}
          onSend={(id) =>
            dispatch({
              type: 'navigate',
              to: { page: 'send-confirm', annotationId: id },
            })
          }
        />
      );

    case 'index':
      return (
        <IndexPage
          pageConfig={pageConfig}
          onBack={() => dispatch({ type: 'go_back' })}
          onSelect={(id) =>
            dispatch({
              type: 'navigate',
              to: { page: 'detail', annotationId: id },
            })
          }
          onSettings={() =>
            dispatch({ type: 'navigate', to: { page: 'settings' } })
          }
        />
      );

    case 'send-confirm':
      return (
        <SendConfirmPage
          annotationId={pageState.annotationId}
          pageConfig={pageConfig}
          onBack={() => dispatch({ type: 'go_back' })}
        />
      );

    case 'settings':
      return (
        <SettingsPage
          pageConfig={pageConfig}
          onBack={() => dispatch({ type: 'go_back' })}
        />
      );
  }
}
