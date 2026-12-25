import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AgentProvider, CustomAiExecutable } from '../shared/types.js';

const ALLOWED_PROVIDERS = new Set<AgentProvider>(['claude', 'codex', 'hermes', 'gemini', 'custom']);
const MAX_CUSTOM_EXECUTABLES = 50;

export function getCustomExecutablesPath(homeDir = os.homedir()): string {
  return path.join(homeDir, '.claude-pulse', 'custom-executables.json');
}

function normalizeSlash(input: string): string {
  return input.trim().replace(/^["']|["']$/g, '').replace(/\\/g, '/');
}

export function extractExecutableBaseName(executablePath: string): string {
  const normalized = normalizeSlash(executablePath);
  const parts = normalized.split('/').filter(Boolean);
  return parts[parts.length - 1] ?? '';
}

/**
 * Returns a strictly safe filename token for PowerShell regex filtering (no shell metacharacters).
 */
export function toSafeWindowsExeName(executablePath: string): string | null {
  const base = extractExecutableBaseName(executablePath);
  if (!base) return null;
  // Allow only plain executable filenames (letters, digits, dot, dash, underscore)
  if (!/^[A-Za-z0-9._-]{1,120}$/.test(base)) return null;
  return base.toLowerCase().endsWith('.exe') ? base : `${base}.exe`;
}

function withExistsFlag(entry: CustomAiExecutable): CustomAiExecutable {
  const cleaned = entry.executablePath.trim().replace(/^["']|["']$/g, '');
  const looksLikePath = cleaned.includes('\\') || cleaned.includes('/');
  let exists: boolean | undefined;
  if (looksLikePath) {
    try {
      exists = fs.existsSync(cleaned);
    } catch {
      exists = false;
    }
  }
  return { ...entry, exists };
}

export function loadCustomExecutables(homeDir = os.homedir()): CustomAiExecutable[] {
  const filePath = getCustomExecutablesPath(homeDir);
  if (!fs.existsSync(filePath)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown;
    if (!Array.isArray(raw)) return [];
    const list: CustomAiExecutable[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Partial<CustomAiExecutable>;
      if (typeof obj.id !== 'string' || typeof obj.executablePath !== 'string') continue;
      const executablePath = obj.executablePath.trim().replace(/^["']|["']$/g, '').slice(0, 400);
      if (!executablePath || !extractExecutableBaseName(executablePath)) continue;
      const label =
        typeof obj.label === 'string' && obj.label.trim()
          ? obj.label.trim().slice(0, 60)
          : extractExecutableBaseName(executablePath);
      const provider: AgentProvider = ALLOWED_PROVIDERS.has(obj.provider as AgentProvider)
        ? (obj.provider as AgentProvider)
        : 'custom';
      list.push(
        withExistsFlag({
          id: obj.id,
          label,
          executablePath,
          provider,
          addedAt: typeof obj.addedAt === 'number' ? obj.addedAt : Date.now(),
        })
      );
    }
    return list.slice(0, MAX_CUSTOM_EXECUTABLES);
  } catch {
    return [];
  }
}

function saveCustomExecutables(list: CustomAiExecutable[], homeDir = os.homedir()): void {
  const filePath = getCustomExecutablesPath(homeDir);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const serializable = list.map(({ exists: _exists, ...rest }) => rest);
  fs.writeFileSync(filePath, JSON.stringify(serializable, null, 2) + '\n', 'utf8');
}

export function addCustomExecutable(
  input: { label?: string; executablePath: string; provider?: AgentProvider },
  homeDir = os.homedir()
): { executable: CustomAiExecutable; list: CustomAiExecutable[] } {
  const cleanedPath = input.executablePath.trim().replace(/^["']|["']$/g, '').slice(0, 400);
  if (!cleanedPath || cleanedPath.includes('\0') || /[\r\n]/.test(cleanedPath)) {
    throw new Error('Invalid executable path');
  }
  const baseName = extractExecutableBaseName(cleanedPath);
  if (!baseName) {
    throw new Error('Executable filename could not be determined');
  }

  const label = (input.label?.trim() || baseName.replace(/\.(exe|cmd|bat|ps1|sh|py|mjs|js)$/i, '')).slice(
    0,
    60
  );
  const provider: AgentProvider = ALLOWED_PROVIDERS.has(input.provider as AgentProvider)
    ? (input.provider as AgentProvider)
    : 'custom';

  const current = loadCustomExecutables(homeDir);
  if (current.length >= MAX_CUSTOM_EXECUTABLES) {
    throw new Error(`Maximum of ${MAX_CUSTOM_EXECUTABLES} custom executables reached`);
  }

  const normalizedNew = normalizeSlash(cleanedPath).toLowerCase();
  const existingIdx = current.findIndex(
    (item) => normalizeSlash(item.executablePath).toLowerCase() === normalizedNew
  );

  const entry: CustomAiExecutable = withExistsFlag({
    id: existingIdx >= 0 ? current[existingIdx].id : `exe-${crypto.randomBytes(4).toString('hex')}`,
    label,
    executablePath: cleanedPath,
    provider,
    addedAt: Date.now(),
  });

  if (existingIdx >= 0) {
    current[existingIdx] = entry;
  } else {
    current.push(entry);
  }

  saveCustomExecutables(current, homeDir);
  return { executable: entry, list: current };
}

export function removeCustomExecutable(
  id: string,
  homeDir = os.homedir()
): { removed: boolean; list: CustomAiExecutable[] } {
  const current = loadCustomExecutables(homeDir);
  const next = current.filter((item) => item.id !== id);
  const removed = next.length !== current.length;
  if (removed) {
    saveCustomExecutables(next, homeDir);
  }
  return { removed, list: next };
}

/**
 * Matches a running OS process entry against user-registered custom AI executables.
 * Supports both full paths (e.g. D:\AI\my-agent.exe) and bare binary names (e.g. my-agent.exe).
 */
export function matchCustomExecutable(
  processName: string,
  commandLine: string,
  customList: CustomAiExecutable[]
): CustomAiExecutable | null {
  if (!customList.length) return null;
  const procBase = extractExecutableBaseName(processName).toLowerCase();
  const procNoExt = procBase.replace(/\.exe$/i, '');
  const normCmd = normalizeSlash(commandLine).toLowerCase();

  for (const item of customList) {
    const normTarget = normalizeSlash(item.executablePath).toLowerCase();
    const targetBase = extractExecutableBaseName(item.executablePath).toLowerCase();
    const targetNoExt = targetBase.replace(/\.exe$/i, '');
    const isFullPath = normTarget.includes('/');

    // 1. Exact full-path match in commandLine (strongest match when user specifies exact folder)
    if (isFullPath && normCmd.includes(normTarget)) {
      return item;
    }

    // 2. Exact executable filename match (handles tasklist.exe short name or PATH-invoked binary)
    if (targetBase && (procBase === targetBase || (targetNoExt && procNoExt === targetNoExt))) {
      // If user gave a full path AND commandLine clearly shows a DIFFERENT full path for the same name, skip
      if (isFullPath && normCmd.includes('/') && !normCmd.includes(normTarget)) {
        continue;
      }
      return item;
    }

    // 3. Bare filename/script reference inside commandLine (e.g. `python D:\AI\my_agent.py`)
    if (!isFullPath && targetBase) {
      const escaped = targetBase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const boundaryRe = new RegExp(`(?:^|[\\s/"'])${escaped}(?:$|[\\s/"'])`, 'i');
      if (boundaryRe.test(normCmd)) {
        return item;
      }
    }
  }

  return null;
}
