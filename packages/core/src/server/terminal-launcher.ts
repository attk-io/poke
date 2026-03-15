import path from 'node:path';
import { execFile } from 'node:child_process';

function escapeForShell(str: string): string {
  return str.replace(/'/g, "'\\''");
}

function escapeForAppleScript(str: string): string {
  return str.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function launchInTerminal(
  workDir: string,
  prompt: string,
  terminal: string,
  flags: string,
): Promise<void> {
  const claude = flags ? `claude ${flags}` : 'claude';
  const shellCmd = `cd '${escapeForShell(workDir)}' && echo '${escapeForShell(prompt)}' | ${claude}`;
  const escapedCmd = escapeForAppleScript(shellCmd);

  const appName = path.basename(terminal, '.app');

  let script: string;
  if (appName.toLowerCase() === 'iterm') {
    script = [
      'tell application "iTerm"',
      '  activate',
      '  tell current window',
      '    create tab with default profile',
      '    tell current session',
      `      write text "${escapedCmd}"`,
      '    end tell',
      '  end tell',
      'end tell',
    ].join('\n');
  } else if (appName.toLowerCase() === 'terminal') {
    script = [
      'tell application "Terminal"',
      '  activate',
      `  do script "${escapedCmd}"`,
      'end tell',
    ].join('\n');
  } else {
    // Generic fallback: activate the app and use System Events to type the command
    const escapedAppName = escapeForAppleScript(appName);
    script = [
      `tell application "${escapedAppName}"`,
      '  activate',
      'end tell',
      'delay 0.5',
      'tell application "System Events"',
      `  keystroke "${escapedCmd}"`,
      '  key code 36',
      'end tell',
    ].join('\n');
  }

  return new Promise((resolve, reject) => {
    execFile('osascript', ['-e', script], (err) => {
      if (err) {
        // ExecFileException extends Error; wrap for type safety
        reject(new Error(err.message));
      } else {
        resolve();
      }
    });
  });
}
