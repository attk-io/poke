# Pivot DevInspector from Tauri to Browser Extension

**Status:** Proposed
**Date:** 2026-03-14

## Problem

DevInspector's core feature — clicking on a web element and extracting DOM-level detail (tag, classes, attributes, styles, surrounding context) — is not feasible from a native Tauri app. macOS provides no cross-process DOM API. The Accessibility tree (`AXUIElement`) is a lossy abstraction that strips CSS classes, data attributes, inline styles, and most of the context needed to generate useful Claude Code prompts.

A browser extension has direct, in-page DOM access via content scripts, making element inspection trivial.

## Scope

Migrate DevInspector from a Tauri menu bar app to a cross-browser extension (Chrome-first, with Firefox and Safari support planned). The existing prior art in `invoicing-app/packages/dev-inspector` provides a reference implementation for prompt building and terminal launch.

## Target Browsers

1. **Chrome / Chromium** (Chrome, Arc, Edge, Brave) — primary target, ship first
2. **Firefox** — WebExtensions API is compatible, minor differences
3. **Safari** — requires Xcode wrapper via `safari-web-extension-converter`, defer to later phase

## Architecture

```
┌─────────────────────────────────────────────┐
│  Browser Extension                          │
│                                             │
│  ┌─────────────┐     ┌──────────────────┐   │
│  │ Content      │◄───►│ Background       │   │
│  │ Script       │     │ Service Worker   │   │
│  │              │     │                  │   │
│  │ - hover      │     │ - state mgmt    │   │
│  │   highlight  │     │ - prompt build  │   │
│  │ - click      │     │ - native msg    │   │
│  │   capture    │     │   (optional)    │   │
│  │ - DOM read   │     │                  │   │
│  └─────────────┘     └──────────────────┘   │
│                             │               │
│                       ┌─────┴──────┐        │
│                       │ Popup /    │        │
│                       │ Side Panel │        │
│                       │            │        │
│                       │ - Review   │        │
│                       │   captured │        │
│                       │   element  │        │
│                       │ - Edit     │        │
│                       │   prompt   │        │
│                       │ - Config   │        │
│                       │ - Launch   │        │
│                       └────────────┘        │
└─────────────────────────────────────────────┘
         │ (optional)
         ▼
┌─────────────────┐
│ Native Messaging │
│ Host (Node.js)  │
│                 │
│ - Launch iTerm  │
│   /Terminal.app │
│ - Pipe prompt   │
│   to `claude`   │
└─────────────────┘
```

### Component Responsibilities

**Content Script** — Injected into every page. Handles the inspection UX:

- Activated via toolbar icon click or keyboard shortcut
- Adds a hover overlay that highlights the element under the cursor
- On click, captures: tag name, id, classes, data attributes, inline styles, computed styles (subset), text content, bounding box, ancestor chain (up to 3 levels), sibling context
- Sends captured data to the background service worker via `chrome.runtime.sendMessage`

**Background Service Worker** — Extension lifecycle and coordination:

- Receives captured element data from content script
- Builds the Claude Code prompt (ported from `invoicing-app/packages/dev-inspector/src/lib/launch-claude.ts`)
- Stores configuration (working directory, Claude flags, terminal preference)
- Communicates with the popup/side panel
- Optionally communicates with a native messaging host for terminal launch

**Popup / Side Panel** — React UI (reuses existing component infrastructure):

- Displays captured element metadata
- Shows generated prompt with ability to edit
- Configuration: working directory, Claude model, flags
- "Copy to clipboard" button (always available)
- "Launch in terminal" button (requires native messaging host)

**Native Messaging Host** (optional, Phase 2) — Small Node.js script:

- Registered with the browser via native messaging manifest
- Receives prompt + config from the extension
- Executes AppleScript to open iTerm/Terminal.app and pipe prompt to `claude`
- Reference implementation: `invoicing-app/packages/dev-inspector/src/lib/launch-claude.ts`

## Migration Plan

### Phase 1: Extension scaffold + element inspection (MVP)

**Goal:** Click an element in Chrome, see its DOM metadata in the popup, copy a generated prompt.

#### Step 1: Remove Tauri, set up extension project structure

- Delete `src-tauri/` directory
- Remove Tauri dependencies from `package.json` (`@tauri-apps/api`, `@tauri-apps/plugin-opener`)
- Remove Tauri-specific Vite config (host, port, HMR settings for Tauri)
- Create extension manifest at `public/manifest.json` (Manifest V3)
- Update Vite config to build for extension output (popup entry point, content script entry point)
- **Verify:** `bun run build` produces a `dist/` with `manifest.json`, popup HTML/JS, and content script JS

#### Step 2: Content script — element inspector

- Create `src/content/inspector.ts`
- Implement activation toggle (listen for message from background to start/stop inspection mode)
- On activation: attach `mousemove` listener, render a highlight overlay (`position: fixed`, `pointer-events: none`, `z-index: 2147483647`) matching the hovered element's bounding rect
- On click (while active): capture element metadata:
  - `tagName`, `id`, `className`, `dataset`, `attributes` (all)
  - Computed styles: `display`, `position`, `width`, `height`, `color`, `backgroundColor`, `fontSize`, `fontFamily`, `padding`, `margin`, `border`
  - `textContent` (truncated to 200 chars)
  - `innerHTML` (truncated to 500 chars)
  - Ancestor chain: up to 3 parent elements with tag + classes
  - Sibling summary: previous and next sibling tag + classes
- Send captured data via `chrome.runtime.sendMessage`
- Deactivate inspection mode after capture
- **Verify:** Load unpacked extension in Chrome, activate inspector, click an element, confirm data arrives in background script (log to service worker console)

#### Step 3: Background service worker

- Create `src/background/service-worker.ts`
- Listen for messages from content script
- Store last captured element data in `chrome.storage.session`
- Listen for toolbar icon click → send activation message to content script on active tab
- **Verify:** Click toolbar icon, inspect an element, confirm data is stored in session storage

#### Step 4: Popup UI — display captured element + generated prompt

- Adapt existing React app as the popup entry point (350px wide, appropriate for popup)
- Display captured element metadata in a structured view
- Port prompt generation logic from `invoicing-app/packages/dev-inspector/src/lib/launch-claude.ts` — adapt `buildPrompt` to work with DOM element metadata instead of annotations
- Display generated prompt in a copyable text area
- Add "Copy to clipboard" button using `navigator.clipboard.writeText()`
- **Verify:** Full flow works — click icon → hover → click element → open popup → see metadata + prompt → copy to clipboard

#### Step 5: Configuration

- Add settings page or section in popup for:
  - Working directory (stored in `chrome.storage.sync`)
  - Claude model preference
  - Additional Claude flags
- Incorporate config into generated prompt (e.g., prepend `cd` instruction)
- **Verify:** Change settings, generate a prompt, confirm settings are reflected

### Phase 2: Terminal launch via native messaging

**Goal:** One-click launch of Claude Code in the developer's terminal with the generated prompt.

#### Step 6: Native messaging host

- Create `native-host/` directory with:
  - `host.js` — Node.js script that reads stdin (JSON from extension), executes AppleScript to launch iTerm/Terminal.app with the prompt piped to `claude`
  - `com.attk.devinspector.json` — Native messaging manifest
  - `install.sh` — Script to register the manifest with Chrome/Firefox
- Port terminal launch logic from `invoicing-app/packages/dev-inspector/src/lib/launch-claude.ts`
- **Verify:** Manually invoke `host.js` with test JSON, confirm iTerm opens with the expected command

#### Step 7: Wire native messaging into extension

- Add `"nativeMessaging"` permission to manifest
- Add "Launch in terminal" button to popup
- On click: send prompt + config to native messaging host via `chrome.runtime.sendNativeMessage`
- Handle errors (host not installed, iTerm not available)
- **Verify:** Full end-to-end flow — inspect element → generate prompt → click launch → iTerm opens with Claude Code session

### Phase 3: Cross-browser support

#### Step 8: Firefox compatibility

- Create a Firefox-compatible manifest (Manifest V2 or V3 depending on Firefox support at the time)
- Replace `chrome.*` API calls with `browser.*` (or use webextension-polyfill)
- Test and fix any behavioral differences
- **Verify:** Full flow works in Firefox

#### Step 9: Safari compatibility

- Use `safari-web-extension-converter` to create Xcode wrapper
- Address Safari-specific API differences
- Test and fix
- **Verify:** Full flow works in Safari

### Phase 4: Polish

#### Step 10: Keyboard shortcuts

- Register `Ctrl+Shift+I` (or configurable) as extension shortcut via `commands` in manifest
- Allow customization in settings
- **Verify:** Shortcut activates inspector mode

#### Step 11: Side panel (Chrome)

- Move the main UI from popup to Chrome Side Panel API for persistent display
- Keep popup as a quick-access summary
- **Verify:** Side panel opens and displays captured element data

#### Step 12: Enhanced element context

- Capture additional context: CSS custom properties, closest `[data-testid]`, React component name (from `__reactFiber$` or `_reactRootContainer`), closest landmark/semantic element
- Allow user to configure which metadata to include
- **Verify:** Additional context appears in generated prompt

## What to Keep from the Current Codebase

- **React + TypeScript setup** — core dependencies, tsconfig, ESLint config
- **Tailwind CSS + shadcn/ui** — styling system and component library
- **TanStack Query** — useful for managing extension state
- **Vite** — adapt build config for extension output
- **Husky + Prettier** — dev tooling

## What to Remove

- `src-tauri/` — entire Rust backend
- `@tauri-apps/*` dependencies
- Tauri-specific Vite config (clearScreen, server host/port/HMR, envPrefix)
- TanStack Router — extensions don't need client-side routing (popup is a single view)
- `index.html` — replaced by extension-specific entry points

## Open Questions

1. **Side panel vs. popup?** Chrome's Side Panel API allows persistent UI. The popup closes when you click away. Side panel might be better UX for reviewing/editing prompts. Could start with popup for simplicity.

2. **Manifest V3 timeline for Firefox?** Firefox has partial MV3 support. May need to maintain MV2 compatibility or use webextension-polyfill.

3. **Terminal app support beyond iTerm?** The POC only supports iTerm via AppleScript. Should we also support Terminal.app, Warp, Kitty, Alacritty? Each has different automation APIs.

4. **Should the prompt include a screenshot?** Content scripts can't take screenshots, but the extension API (`chrome.tabs.captureVisibleTab`) can capture the viewport. Could annotate the screenshot with the selected element's bounding box.
