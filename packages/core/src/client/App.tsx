import { useReducer, useState, useCallback, useEffect } from 'react';
import type {
  CapturedElement,
  NavState,
  NavAction,
  PageConfig,
  ThemePreference,
} from './types';
import { Widget } from './components/Widget';
import { Drawer } from './components/Drawer';
import { StartPage } from './pages/StartPage';
import { IndexPage } from './pages/IndexPage';
import { DetailPage } from './pages/DetailPage';
import { SendConfirmPage } from './pages/SendConfirmPage';
import { SettingsPage } from './pages/SettingsPage';
import { activate as activateInspector } from './inspector';
import { getPageConfig, getSettings } from './api';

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

function useSystemDarkMode(): boolean {
  const [isDark, setIsDark] = useState(
    () => window.matchMedia('(prefers-color-scheme: dark)').matches,
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setIsDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  return isDark;
}

export default function App() {
  const [nav, dispatch] = useReducer(navReducer, initialNav);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pageConfig: PageConfig = getPageConfig();
  const pageState = nav.current;

  const [theme, setTheme] = useState<ThemePreference>('system');
  const systemIsDark = useSystemDarkMode();

  const resolvedDark = theme === 'dark' || (theme === 'system' && systemIsDark);

  // Load theme preference from settings on mount
  useEffect(() => {
    getSettings()
      .then((data: unknown) => {
        const d = data as {
          settings?: { theme?: ThemePreference };
          ok?: false;
        };
        if (d.ok === false) return;
        if (
          d.settings?.theme &&
          (d.settings.theme === 'light' ||
            d.settings.theme === 'dark' ||
            d.settings.theme === 'system')
        ) {
          setTheme(d.settings.theme);
        }
      })
      .catch(() => {});
  }, []);

  const handleInspect = useCallback(() => {
    setDrawerOpen(false);
    activateInspector((element: CapturedElement) => {
      dispatch({
        type: 'restore',
        current: { page: 'detail', element },
        history: [{ page: 'start' }],
      });
      setDrawerOpen(true);
    });
  }, []);

  function handleReinspect(annotationId?: string) {
    setDrawerOpen(false);
    activateInspector((element: CapturedElement) => {
      dispatch({
        type: 'restore',
        current: { page: 'detail', element, annotationId },
        history: nav.history,
      });
      setDrawerOpen(true);
    });
  }

  function renderPage() {
    switch (pageState.page) {
      case 'start':
        return (
          <StartPage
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
            onBack={() => dispatch({ type: 'go_back' })}
            theme={theme}
            onThemeChange={setTheme}
          />
        );
    }
  }

  return (
    <div className={resolvedDark ? 'dark' : ''}>
      {/* Floating widget — bottom right */}
      <div
        style={{
          position: 'fixed',
          bottom: '16px',
          right: '16px',
          zIndex: 1,
        }}
      >
        <Widget
          onInspect={handleInspect}
          onAnnotations={() => {
            dispatch({ type: 'navigate', to: { page: 'index' } });
            setDrawerOpen(true);
          }}
          onSettings={() => {
            dispatch({ type: 'navigate', to: { page: 'settings' } });
            setDrawerOpen(true);
          }}
        />
      </div>

      {/* Side drawer */}
      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)}>
        {renderPage()}
      </Drawer>
    </div>
  );
}
