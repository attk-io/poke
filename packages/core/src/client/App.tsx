import { useReducer, useState, useCallback, useEffect } from 'react';
import type {
  CapturedElement,
  NavState,
  NavAction,
  ThemePreference,
  WidgetAnchor,
  PanelAnchor,
} from './types';
import { Widget } from './components/Widget';
import { Drawer } from './components/Drawer';
import { IndexPage } from './pages/IndexPage';
import { DetailPage } from './pages/DetailPage';
import { SendConfirmPage } from './pages/SendConfirmPage';
import { BatchSendConfirmPage } from './pages/BatchSendConfirmPage';
import { SettingsPage } from './pages/SettingsPage';
import { activate as activateInspector } from './inspector';
import { getSettings } from './api';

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
  current: { page: 'index' },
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

function widgetAnchorStyles(anchor: WidgetAnchor): React.CSSProperties {
  const base: React.CSSProperties = { position: 'fixed', zIndex: 1 };
  switch (anchor) {
    case 'top left':
      return { ...base, top: '16px', left: '16px' };
    case 'top':
      return {
        ...base,
        top: '16px',
        left: '50%',
        transform: 'translateX(-50%)',
      };
    case 'top right':
      return { ...base, top: '16px', right: '16px' };
    case 'bottom left':
      return { ...base, bottom: '16px', left: '16px' };
    case 'bottom':
      return {
        ...base,
        bottom: '16px',
        left: '50%',
        transform: 'translateX(-50%)',
      };
    case 'bottom right':
    default:
      return { ...base, bottom: '16px', right: '16px' };
  }
}

export default function App() {
  const [nav, dispatch] = useReducer(navReducer, initialNav);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const pageState = nav.current;

  const [theme, setTheme] = useState<ThemePreference>('system');
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);
  const [widgetAnchor, setWidgetAnchor] =
    useState<WidgetAnchor>('bottom right');
  const [panelAnchor, setPanelAnchor] = useState<PanelAnchor>('right');
  const systemIsDark = useSystemDarkMode();

  const resolvedDark = theme === 'dark' || (theme === 'system' && systemIsDark);

  // Load settings on mount
  useEffect(() => {
    getSettings()
      .then((data: unknown) => {
        const d = data as {
          settings?: {
            theme?: ThemePreference;
            alwaysOnTop?: boolean;
            widgetAnchor?: WidgetAnchor;
            panelAnchor?: PanelAnchor;
          };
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
        if (typeof d.settings?.alwaysOnTop === 'boolean') {
          setAlwaysOnTop(d.settings.alwaysOnTop);
        }
        if (d.settings?.widgetAnchor) {
          setWidgetAnchor(d.settings.widgetAnchor);
        }
        if (d.settings?.panelAnchor) {
          setPanelAnchor(d.settings.panelAnchor);
        }
      })
      .catch(() => {});
  }, []);

  const handleInspect = useCallback(() => {
    if (!alwaysOnTop) setDrawerOpen(false);
    setInspecting(true);
    activateInspector(
      (element: CapturedElement) => {
        setInspecting(false);
        dispatch({
          type: 'restore',
          current: { page: 'detail', element },
          history: [{ page: 'index' }],
        });
        setDrawerOpen(true);
      },
      () => {
        setInspecting(false);
      },
    );
  }, [alwaysOnTop]);

  function handleReinspect(annotationId?: string) {
    if (!alwaysOnTop) setDrawerOpen(false);
    setInspecting(true);
    activateInspector(
      (element: CapturedElement) => {
        setInspecting(false);
        dispatch({
          type: 'restore',
          current: { page: 'detail', element, annotationId },
          history: nav.history,
        });
        setDrawerOpen(true);
      },
      () => {
        setInspecting(false);
      },
    );
  }

  function renderPage() {
    switch (pageState.page) {
      case 'detail':
        return (
          <DetailPage
            element={pageState.element}
            annotationId={pageState.annotationId}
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
            onBack={
              nav.history.length > 0
                ? () => dispatch({ type: 'go_back' })
                : undefined
            }
            onSelect={(id) =>
              dispatch({
                type: 'navigate',
                to: { page: 'detail', annotationId: id },
              })
            }
            onSettings={() =>
              dispatch({ type: 'navigate', to: { page: 'settings' } })
            }
            onInspect={handleInspect}
            onBatchSend={(ids) =>
              dispatch({
                type: 'navigate',
                to: { page: 'batch-send-confirm', annotationIds: ids },
              })
            }
          />
        );

      case 'send-confirm':
        return (
          <SendConfirmPage
            annotationId={pageState.annotationId}
            onBack={() => dispatch({ type: 'go_back' })}
          />
        );

      case 'batch-send-confirm':
        return (
          <BatchSendConfirmPage
            annotationIds={pageState.annotationIds}
            onBack={() => dispatch({ type: 'go_back' })}
          />
        );

      case 'settings':
        return (
          <SettingsPage
            onBack={() => dispatch({ type: 'go_back' })}
            theme={theme}
            onThemeChange={setTheme}
            alwaysOnTop={alwaysOnTop}
            onAlwaysOnTopChange={setAlwaysOnTop}
            widgetAnchor={widgetAnchor}
            onWidgetAnchorChange={setWidgetAnchor}
            panelAnchor={panelAnchor}
            onPanelAnchorChange={setPanelAnchor}
          />
        );
    }
  }

  return (
    <div className={resolvedDark ? 'dark' : ''}>
      {/* Floating widget */}
      {!inspecting && !drawerOpen && (
        <div style={widgetAnchorStyles(widgetAnchor)}>
          <Widget
            anchor={widgetAnchor}
            onOpen={() => {
              dispatch({
                type: 'restore',
                current: { page: 'index' },
                history: [],
              });
              setDrawerOpen(true);
            }}
          />
        </div>
      )}

      {/* Side drawer */}
      <Drawer
        open={drawerOpen && (!inspecting || alwaysOnTop)}
        onClose={() => setDrawerOpen(false)}
        side={panelAnchor}
      >
        {renderPage()}
      </Drawer>
    </div>
  );
}
