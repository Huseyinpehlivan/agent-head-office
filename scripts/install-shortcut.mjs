#!/usr/bin/env node
/**
 * Cross-platform Desktop Shortcut installer/uninstaller for Agent Head Office ("HeadOffice").
 * - Windows: Creates `HeadOffice.lnk` on the user's Desktop (supports OneDrive Desktop)
 *            launching the Start / Stop native control window (`Agent-Head-Office.vbs`).
 * - macOS:   Creates `HeadOffice.command` on `~/Desktop` with interactive Start / Stop / Open menu.
 * - Linux:   Creates `HeadOffice.desktop` on `~/Desktop`.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

export function resolveDesktopDir() {
  if (process.platform === 'win32') {
    try {
      const out = execFileSync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', "[Environment]::GetFolderPath('Desktop')"],
        { encoding: 'utf8', timeout: 4000 }
      ).trim();
      if (out && fs.existsSync(out)) return out;
    } catch {
      // fallback below
    }
  }
  return path.join(os.homedir(), 'Desktop');
}

export function installDesktopShortcut(options = {}) {
  const rootDir = options.rootDir ?? projectRoot;
  const desktopDir = options.desktopDir ?? resolveDesktopDir();
  fs.mkdirSync(desktopDir, { recursive: true });

  if (process.platform === 'win32') {
    const shortcutPath = path.join(desktopDir, 'HeadOffice.lnk');
    const vbsPath = path.join(rootDir, 'launchers', 'Agent-Head-Office.vbs');
    const iconPath = path.join(rootDir, 'assets', 'headoffice.ico');
    const wscriptExe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'wscript.exe');

    const escapePs = (s) => String(s).replace(/'/g, "''");
    const iconLine = fs.existsSync(iconPath)
      ? `$s.IconLocation = '${escapePs(iconPath)},0'`
      : `$s.IconLocation = '${escapePs(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'shell32.dll'))},13'`;

    const ps = [
      '$ws = New-Object -ComObject WScript.Shell',
      `$s = $ws.CreateShortcut('${escapePs(shortcutPath)}')`,
      `$s.TargetPath = '${escapePs(wscriptExe)}'`,
      `$s.Arguments = '"${escapePs(vbsPath)}"'`,
      `$s.WorkingDirectory = '${escapePs(rootDir)}'`,
      "$s.Description = 'Agent Head Office — Start / Stop Control Panel'",
      iconLine,
      '$s.Save()',
    ].join('; ');

    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
      timeout: 8000,
    });
    return { ok: true, shortcutPath, platform: 'win32' };
  }

  if (process.platform === 'darwin') {
    const shortcutPath = path.join(desktopDir, 'HeadOffice.command');
    const content = `#!/bin/bash
cd "${rootDir}" || exit 1
PORT=\${PORT:-1453}
echo "========================================"
echo "  Agent Head Office — Start / Stop"
echo "========================================"
if curl -sf "http://127.0.0.1:\$PORT/api/health" >/dev/null 2>&1; then
  echo "Status: RUNNING (http://localhost:\$PORT)"
  echo "[1] Open Dashboard   [2] Stop Server   [3] Quit"
  read -r -p "Choose: " choice
  if [ "\$choice" = "1" ]; then open "http://localhost:\$PORT"; fi
  if [ "\$choice" = "2" ]; then
    [ -f "\$HOME/.claude-pulse/server.pid" ] && kill "\$(cat "\$HOME/.claude-pulse/server.pid")" 2>/dev/null
    echo "Stopped."
  fi
else
  echo "Status: STOPPED"
  echo "[1] Start Server & Open Dashboard   [2] Quit"
  read -r -p "Choose: " choice
  if [ "\$choice" = "1" ]; then
    nohup node dist/server/server/index.js >/dev/null 2>&1 &
    sleep 2
    open "http://localhost:\$PORT"
  fi
fi
`;
    fs.writeFileSync(shortcutPath, content, { encoding: 'utf8', mode: 0o755 });
    return { ok: true, shortcutPath, platform: 'darwin' };
  }

  const shortcutPath = path.join(desktopDir, 'HeadOffice.desktop');
  const content = `[Desktop Entry]
Type=Application
Name=HeadOffice
Comment=Agent Head Office — 3D Live AI Agent Office (Start / Stop)
Path=${rootDir}
Exec=sh -c 'PORT=1453; if curl -sf http://127.0.0.1:1453/api/health >/dev/null 2>&1; then xdg-open http://localhost:1453; else nohup node "${rootDir}/dist/server/server/index.js" >/dev/null 2>&1 & sleep 2 && xdg-open http://localhost:1453; fi'
Terminal=false
Categories=Development;Utility;
`;
  fs.writeFileSync(shortcutPath, content, { encoding: 'utf8', mode: 0o755 });
  return { ok: true, shortcutPath, platform: 'linux' };
}

export function uninstallDesktopShortcut(desktopDir = resolveDesktopDir()) {
  const filename =
    process.platform === 'win32'
      ? 'HeadOffice.lnk'
      : process.platform === 'darwin'
        ? 'HeadOffice.command'
        : 'HeadOffice.desktop';
  const shortcutPath = path.join(desktopDir, filename);
  if (fs.existsSync(shortcutPath)) {
    fs.unlinkSync(shortcutPath);
    return { removed: true, shortcutPath };
  }
  return { removed: false, shortcutPath };
}

const isDirect =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirect) {
  const action = process.argv[2] || 'install';
  if (action === 'uninstall' || action === 'remove') {
    const res = uninstallDesktopShortcut();
    console.log(
      res.removed
        ? `🧹 Desktop shortcut removed: ${res.shortcutPath}`
        : `ℹ️ No Desktop shortcut found at: ${res.shortcutPath}`
    );
  } else {
    const res = installDesktopShortcut();
    console.log(`✅ Desktop shortcut created: ${res.shortcutPath}`);
    console.log('   Double-click "HeadOffice" on your Desktop to open the Start / Stop control window.');
  }
}
