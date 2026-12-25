#!/usr/bin/env node
/**
 * Automated repository security & privacy hygiene check.
 * Ensures no secrets, local env files, private keys, user databases,
 * or sensitive personal artifacts are staged/tracked in Git.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const FORBIDDEN_FILE_PATTERNS = [
  /^\.env($|\.(?!example$))/i,
  /\.(pem|key|p12|pfx|crt|secret|bak|db|db-wal|db-shm|sqlite|sqlite3|jsonl)$/i,
  /(^|\/)\.(claude|claude-pulse|codex|hermes|impeccable)\//i,
  /(^|\/)(?:claude-pulse|pehlivancore-office|agent-head-office)-export-.*\.json$/i,
  /(^|\/)(statusline-live|statusline-last|original-statusline|aws-billing-.*)\.json$/i,
  /(^|\/)server\.pid$/i,
];

const SECRET_CONTENT_PATTERNS = [
  { name: 'Anthropic API key', regex: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/ },
  { name: 'OpenAI/Generic sk- key', regex: /\bsk-(?:proj-)?[A-Za-z0-9]{24,}\b/ },
  { name: 'GitHub classic token', regex: /\bgh[pousr]_[A-Za-z0-9]{30,}\b/ },
  { name: 'GitHub fine-grained token', regex: /\bgithub_pat_[A-Za-z0-9_]{40,}\b/ },
  { name: 'AWS Access Key ID', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'Google API key', regex: /\bAIza[0-9A-Za-z\-_]{35}\b/ },
  { name: 'Private key block', regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/ },
  { name: 'Hardcoded Windows user path', regex: /[A-Za-z]:\\Users\\(?!<user>|example|dev|your-user)[A-Za-z0-9._-]+\\/i },
];

const SKIP_CONTENT_FILES = new Set(['package-lock.json', 'scripts/security-check.mjs']);

function getRepositoryFiles() {
  const out = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
    encoding: 'utf8',
  });
  return Array.from(new Set(out.split('\0').filter(Boolean)));
}

const files = getRepositoryFiles();
const findings = [];

for (const relPath of files) {
  for (const pattern of FORBIDDEN_FILE_PATTERNS) {
    if (pattern.test(relPath)) {
      findings.push(`Forbidden tracked file: ${relPath}`);
    }
  }

  if (SKIP_CONTENT_FILES.has(relPath)) continue;
  const fullPath = path.resolve(relPath);
  if (!fs.existsSync(fullPath)) continue;

  const stat = fs.statSync(fullPath);
  if (!stat.isFile() || stat.size > 2 * 1024 * 1024) continue;

  const content = fs.readFileSync(fullPath, 'utf8');
  // Skip binary files containing null bytes
  if (content.includes('\0')) continue;

  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const check of SECRET_CONTENT_PATTERNS) {
      if (check.regex.test(line)) {
        findings.push(`${check.name} detected in ${relPath}:${i + 1}`);
      }
    }
  }
}

if (findings.length > 0) {
  console.error('❌ Security check failed:\n');
  for (const item of findings) {
    console.error(`  - ${item}`);
  }
  process.exit(1);
}

console.log(`✅ Security check passed (${files.length} tracked files scanned, 0 leaks found).`);
