import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isAllowedOrigin, resolveStaticPath } from '../src/server/index.js';

describe('Local Server Security Controls', () => {
  describe('isAllowedOrigin (CSRF / CSWSH protection)', () => {
    it('allows non-browser local clients without an Origin header', () => {
      expect(isAllowedOrigin(undefined, 1453)).toBe(true);
    });

    it('allows loopback origins on server and Vite dev ports', () => {
      expect(isAllowedOrigin('http://localhost:1453', 1453)).toBe(true);
      expect(isAllowedOrigin('http://127.0.0.1:1453', 1453)).toBe(true);
      expect(isAllowedOrigin('http://[::1]:1453', 1453)).toBe(true);
      expect(isAllowedOrigin('http://localhost:5173', 1453)).toBe(true);
      expect(isAllowedOrigin('http://127.0.0.1:5173', 1453)).toBe(true);
    });

    it('blocks external websites and unauthorized local ports', () => {
      expect(isAllowedOrigin('https://evil.example.com', 1453)).toBe(false);
      expect(isAllowedOrigin('http://evil.localhost.attacker.com:1453', 1453)).toBe(false);
      expect(isAllowedOrigin('http://localhost:9999', 1453)).toBe(false);
      expect(isAllowedOrigin('null', 1453)).toBe(false);
      expect(isAllowedOrigin('file://', 1453)).toBe(false);
    });

    it('supports explicit ALLOWED_ORIGINS entries', () => {
      expect(isAllowedOrigin('http://localhost:3000', 1453, ['http://localhost:3000'])).toBe(true);
    });
  });

  describe('resolveStaticPath (path traversal protection)', () => {
    const baseDir = path.resolve('dist', 'client');

    it('resolves valid root and nested asset paths inside baseDir', () => {
      expect(resolveStaticPath(baseDir, '/')).toBe(path.join(baseDir, 'index.html'));
      expect(resolveStaticPath(baseDir, '/assets/app.js')).toBe(
        path.join(baseDir, 'assets', 'app.js')
      );
    });

    it('rejects parent traversal, sibling prefix bypass, null bytes, and malformed encoding', () => {
      expect(resolveStaticPath(baseDir, '/../server/index.js')).toBeNull();
      expect(resolveStaticPath(baseDir, '/%2e%2e/server/index.js')).toBeNull();
      expect(resolveStaticPath(baseDir, '/../client-secret/key.txt')).toBeNull();
      expect(resolveStaticPath(baseDir, '/index.html%00.js')).toBeNull();
      expect(resolveStaticPath(baseDir, '/%E0%A4%A')).toBeNull();
    });
  });
});
