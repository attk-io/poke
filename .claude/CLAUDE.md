# DevInspector

## Project Description

DevInspector is a macOS menu bar application that enables developers to inspect web view elements on their computer. The app allows developers to:

1. **Click on web view elements** — Point-and-click interface to select individual UI elements in any web view on the system.
2. **Capture element information** — Extract metadata about the selected element (tag, classes, styles, attributes, position, surrounding context, etc.).
3. **Generate a Claude Code prompt** — Automatically compose a context-rich prompt based on the captured element data.
4. **Launch a terminal session** — Open the developer's default terminal app with a new Claude Code session, pre-loaded with the generated prompt.

## Tech Stack

- **Framework:** Tauri (Rust backend + web frontend)
- **Frontend:** React
- **Platform:** macOS (menu bar app / status bar agent)

## Session Start

At the beginning of each session, ask the developer:

> "Would you like help setting up the Tauri + React project scaffold, or has the project already been initialized?"

If the project has not been initialized, assist with bootstrapping the Tauri + React app configured as a macOS menu bar agent (LSUIElement / status bar only).
