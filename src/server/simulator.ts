import crypto from 'node:crypto';
import type { IncomingTelemetryEvent } from '../shared/types.js';
import type { TelemetryStore } from './store.js';

interface SimStep {
  delayMs: number;
  event: Omit<IncomingTelemetryEvent, 'sessionId' | 'source' | 'projectName' | 'cwd'>;
}

export class MultiAgentSimulator {
  private activeTimers = new Set<NodeJS.Timeout>();

  stopAll(): void {
    for (const timer of this.activeTimers) {
      clearTimeout(timer);
    }
    this.activeTimers.clear();
  }

  /**
   * Simulates a 9-agent multi-provider (Claude + Codex + Hermes) team so the 3D office
   * dynamically expands with new workstation rows in real time!
   */
  startDemoRun(store: TelemetryStore): string {
    const shortId = crypto.randomBytes(3).toString('hex');
    const sessionId = `office-${shortId}`;
    const projectName = 'ecommerce-platform';
    const cwd = '/workspace/ecommerce-platform';
    const mainAgentId = `${sessionId}:main`;

    const exploreId = `${sessionId}:explore`;
    const architectId = `${sessionId}:architect`;
    const codexWriterId = `${sessionId}:codex-dev`;
    const hermesResearchId = `${sessionId}:hermes-research`;
    const hermesMemoryId = `${sessionId}:hermes-memory`;
    const codexTestId = `${sessionId}:codex-test`;
    const securityId = `${sessionId}:security`;
    const perfId = `${sessionId}:codex-perf`;

    const steps: SimStep[] = [
      {
        delayMs: 0,
        event: {
          eventName: 'SessionStart',
          provider: 'claude',
          agentName: 'Boss',
          model: 'claude-sonnet-4-6',
          tokens: { input: 1820, output: 240, cacheRead: 7200 },
        },
      },
      {
        delayMs: 300,
        event: {
          eventName: 'UserPromptSubmit',
          provider: 'claude',
          prompt:
            'Coordinate Claude, Codex, and Hermes teams: implement Redis webhook idempotency lock, update memory/skills, and run security & load tests in parallel.',
        },
      },
      {
        delayMs: 650,
        event: {
          eventName: 'PreToolUse',
          provider: 'claude',
          toolUseId: `${sessionId}:t1`,
          toolName: 'Glob',
          toolInput: { pattern: 'src/**/*.ts' },
        },
      },
      {
        delayMs: 1650,
        event: {
          eventName: 'PostToolUse',
          provider: 'claude',
          toolUseId: `${sessionId}:t1`,
          toolName: 'Glob',
          toolOutput: 'Found 48 TypeScript files under src/payments, src/middleware, and src/tests.',
          tokens: { input: 1120, output: 260, cacheRead: 4600 },
        },
      },
      // Wave 1: Claude Explorer + Claude Architect + Hermes Researcher
      {
        delayMs: 1950,
        event: {
          eventName: 'SubagentStart',
          provider: 'claude',
          agentId: exploreId,
          parentAgentId: mainAgentId,
          agentName: 'Explorer Agent',
          agentType: 'Explore',
          model: 'claude-haiku-4-5',
          prompt: 'Locate webhook endpoints and Redis client setup.',
        },
      },
      {
        delayMs: 2250,
        event: {
          eventName: 'SubagentStart',
          provider: 'claude',
          agentId: architectId,
          parentAgentId: mainAgentId,
          agentName: 'System Architect',
          agentType: 'Plan',
          model: 'claude-opus-4-6',
          prompt: 'Design the idempotency lock state machine and TTL strategy.',
        },
      },
      {
        delayMs: 2600,
        event: {
          eventName: 'SubagentStart',
          provider: 'hermes',
          agentId: hermesResearchId,
          parentAgentId: mainAgentId,
          agentName: 'Hermes Researcher',
          agentType: 'hermes-research',
          model: 'hermes-4-70b',
          prompt: 'Search prior payment incident memory and Stripe retry documentation.',
        },
      },
      {
        delayMs: 3200,
        event: {
          eventName: 'PreToolUse',
          provider: 'claude',
          agentId: exploreId,
          toolUseId: `${sessionId}:t2`,
          toolName: 'Grep',
          toolInput: { pattern: 'webhooks\\.constructEvent', path: 'src/' },
        },
      },
      {
        delayMs: 3500,
        event: {
          eventName: 'PreToolUse',
          provider: 'claude',
          agentId: architectId,
          toolUseId: `${sessionId}:t3`,
          toolName: 'Read',
          toolInput: { file_path: 'src/config/redis.ts' },
        },
      },
      {
        delayMs: 3850,
        event: {
          eventName: 'PreToolUse',
          provider: 'hermes',
          agentId: hermesResearchId,
          toolUseId: `${sessionId}:t3b`,
          toolName: 'WebFetch',
          toolInput: { url: 'docs.stripe.com/webhooks/best-practices' },
        },
      },
      {
        delayMs: 5200,
        event: {
          eventName: 'PostToolUse',
          provider: 'claude',
          agentId: exploreId,
          toolUseId: `${sessionId}:t2`,
          toolName: 'Grep',
          toolOutput: 'src/odeme/webhook.controller.ts:48 — constructEvent bulundu.',
          tokens: { input: 2400, output: 340, cacheRead: 8800 },
        },
      },
      {
        delayMs: 5600,
        event: {
          eventName: 'PostToolUse',
          provider: 'claude',
          agentId: architectId,
          toolUseId: `${sessionId}:t3`,
          toolName: 'Read',
          toolOutput: 'ioredis cluster singleton ve keyPrefix doğrulandı.',
          tokens: { input: 3600, output: 710, cacheRead: 9800 },
        },
      },
      {
        delayMs: 6100,
        event: {
          eventName: 'PostToolUse',
          provider: 'hermes',
          agentId: hermesResearchId,
          toolUseId: `${sessionId}:t3b`,
          toolName: 'WebFetch',
          toolOutput: '200 OK + duplicate idempotent yanıt en iyi pratikleri özetlendi.',
          tokens: { input: 2900, output: 540, cacheRead: 4200 },
        },
      },
      {
        delayMs: 6600,
        event: {
          eventName: 'SubagentStop',
          provider: 'claude',
          agentId: exploreId,
          message: 'Webhook giriş noktası haritalandı.',
        },
      },
      {
        delayMs: 6950,
        event: {
          eventName: 'SubagentStop',
          provider: 'claude',
          agentId: architectId,
          message: 'SET NX EX 86400 kilit tasarımı tamamlandı.',
        },
      },
      {
        delayMs: 7300,
        event: {
          eventName: 'SubagentStop',
          provider: 'hermes',
          agentId: hermesResearchId,
          message: 'Dokümantasyon ve hafıza bulguları aktarıldı.',
        },
      },
      // Dalga 2: Codex Kod Yazıcı + Hermes Hafıza & Skill + Claude Güvenlik + Codex Test + Codex Performans
      // (Toplam 9 ajan -> 3D Ofis dinamik olarak yeni masa sırasıyla GENİŞLER!)
      {
        delayMs: 7800,
        event: {
          eventName: 'SubagentStart',
          provider: 'codex',
          agentId: codexWriterId,
          parentAgentId: mainAgentId,
          agentName: 'Codex Developer',
          agentType: 'codex-coder',
          model: 'gpt-5.3-codex',
          prompt: 'Implement RedisIdempotencyService and wire into webhook.controller.ts.',
        },
      },
      {
        delayMs: 8200,
        event: {
          eventName: 'SubagentStart',
          provider: 'hermes',
          agentId: hermesMemoryId,
          parentAgentId: mainAgentId,
          agentName: 'Hermes Memory',
          agentType: 'hermes-memory',
          model: 'hermes-4-70b',
          prompt: 'Save the new webhook idempotency pattern to ~/.hermes/memories and skills.',
        },
      },
      {
        delayMs: 8650,
        event: {
          eventName: 'PreToolUse',
          provider: 'codex',
          agentId: codexWriterId,
          toolUseId: `${sessionId}:t5`,
          toolName: 'Write',
          toolInput: { file_path: 'src/odeme/idempotency.service.ts' },
        },
      },
      {
        delayMs: 9000,
        event: {
          eventName: 'PreToolUse',
          provider: 'hermes',
          agentId: hermesMemoryId,
          toolUseId: `${sessionId}:t5b`,
          toolName: 'Write',
          toolInput: { file_path: '.hermes/skills/stripe-idempotency.md' },
        },
      },
      {
        delayMs: 11200,
        event: {
          eventName: 'PostToolUse',
          provider: 'codex',
          agentId: codexWriterId,
          toolUseId: `${sessionId}:t5`,
          toolName: 'Write',
          toolOutput: 'src/odeme/idempotency.service.ts oluşturuldu (96 satır)',
          tokens: { input: 4400, output: 1250, cacheRead: 13200 },
        },
      },
      {
        delayMs: 11600,
        event: {
          eventName: 'PostToolUse',
          provider: 'hermes',
          agentId: hermesMemoryId,
          toolUseId: `${sessionId}:t5b`,
          toolName: 'Write',
          toolOutput: 'Kalıcı skill ve hafıza kaydı güncellendi.',
          tokens: { input: 1950, output: 490, cacheRead: 5100 },
        },
      },
      {
        delayMs: 11900,
        event: {
          eventName: 'PreToolUse',
          provider: 'codex',
          agentId: codexWriterId,
          toolUseId: `${sessionId}:t6`,
          toolName: 'Edit',
          toolInput: { file_path: 'src/odeme/webhook.controller.ts' },
        },
      },
      {
        delayMs: 13600,
        event: {
          eventName: 'PostToolUse',
          provider: 'codex',
          agentId: codexWriterId,
          toolUseId: `${sessionId}:t6`,
          toolName: 'Edit',
          toolOutput: 'webhook.controller.ts güncellendi (+28 / -4 satır)',
          tokens: { input: 4100, output: 880, cacheRead: 14600 },
        },
      },
      {
        delayMs: 14000,
        event: {
          eventName: 'SubagentStop',
          provider: 'codex',
          agentId: codexWriterId,
          message: 'Idempotency servisi yazıldı ve bağlandı.',
        },
      },
      {
        delayMs: 14250,
        event: {
          eventName: 'SubagentStop',
          provider: 'hermes',
          agentId: hermesMemoryId,
          message: 'Hermes hafıza & skill deposu güncellendi.',
        },
      },
      // Dalga 3: 3 yeni ajan daha -> Ofis 9 ajana ulaşıp yeni sıra açar!
      {
        delayMs: 14700,
        event: {
          eventName: 'SubagentStart',
          provider: 'codex',
          agentId: codexTestId,
          parentAgentId: mainAgentId,
          agentName: 'Codex QA Engineer',
          agentType: 'verification',
          model: 'gpt-5.3-codex',
          prompt: 'Add concurrency unit tests and run vitest.',
        },
      },
      {
        delayMs: 15050,
        event: {
          eventName: 'SubagentStart',
          provider: 'claude',
          agentId: securityId,
          parentAgentId: mainAgentId,
          agentName: 'Security Auditor',
          agentType: 'security-review',
          model: 'claude-opus-4-6',
          prompt: 'Audit signature verification ordering and Redis key isolation.',
        },
      },
      {
        delayMs: 15450,
        event: {
          eventName: 'SubagentStart',
          provider: 'codex',
          agentId: perfId,
          parentAgentId: mainAgentId,
          agentName: 'Codex Perf',
          agentType: 'benchmark',
          model: 'gpt-5.3-codex',
          prompt: 'Run 1,000-concurrency webhook load test and measure p95 latency.',
        },
      },
      {
        delayMs: 16400,
        event: {
          eventName: 'PreToolUse',
          provider: 'codex',
          agentId: codexTestId,
          toolUseId: `${sessionId}:t7`,
          toolName: 'Bash',
          toolInput: { command: 'npx vitest run tests/webhook-idempotency.test.ts' },
        },
      },
      {
        delayMs: 16700,
        event: {
          eventName: 'PreToolUse',
          provider: 'claude',
          agentId: securityId,
          toolUseId: `${sessionId}:t8`,
          toolName: 'Read',
          toolInput: { file_path: 'src/odeme/idempotency.service.ts' },
        },
      },
      {
        delayMs: 17050,
        event: {
          eventName: 'PreToolUse',
          provider: 'codex',
          agentId: perfId,
          toolUseId: `${sessionId}:t8b`,
          toolName: 'Bash',
          toolInput: { command: 'node scripts/bench-webhooks.mjs --concurrency 1000' },
        },
      },
      {
        delayMs: 18900,
        event: {
          eventName: 'PostToolUseFailure',
          provider: 'codex',
          agentId: codexTestId,
          toolUseId: `${sessionId}:t7`,
          toolName: 'Bash',
          error: 'AssertionError: Mükerrer webhook isteğinde 409 yerine 200 bekleniyordu',
          toolOutput: 'FAIL tests/webhook-idempotency.test.ts (1 hatalı, 5 başarılı)',
        },
      },
      {
        delayMs: 19400,
        event: {
          eventName: 'PostToolUse',
          provider: 'claude',
          agentId: securityId,
          toolUseId: `${sessionId}:t8`,
          toolName: 'Read',
          toolOutput: 'Ham gövde imza kontrolünün Redis kilidinden önce çalıştığı doğrulandı.',
          tokens: { input: 3200, output: 540, cacheRead: 11800 },
        },
      },
      {
        delayMs: 19900,
        event: {
          eventName: 'PostToolUse',
          provider: 'codex',
          agentId: perfId,
          toolUseId: `${sessionId}:t8b`,
          toolName: 'Bash',
          toolOutput: 'p95 gecikme: 4.2ms · 0 mükerrer işlem · 1000/1000 başarılı',
          tokens: { input: 2400, output: 420, cacheRead: 7600 },
        },
      },
      {
        delayMs: 20400,
        event: {
          eventName: 'SubagentStop',
          provider: 'claude',
          agentId: securityId,
          message: 'Güvenlik denetimi onaylandı.',
        },
      },
      {
        delayMs: 20700,
        event: {
          eventName: 'SubagentStop',
          provider: 'codex',
          agentId: perfId,
          message: 'Yük testi geçti (p95: 4.2ms).',
        },
      },
      {
        delayMs: 21100,
        event: {
          eventName: 'PreToolUse',
          provider: 'codex',
          agentId: codexTestId,
          toolUseId: `${sessionId}:t10`,
          toolName: 'Edit',
          toolInput: { file_path: 'src/odeme/webhook.controller.ts' },
        },
      },
      {
        delayMs: 22600,
        event: {
          eventName: 'PostToolUse',
          provider: 'codex',
          agentId: codexTestId,
          toolUseId: `${sessionId}:t10`,
          toolName: 'Edit',
          toolOutput: 'Mükerrer olaylarda HTTP 200 { duplicate: true } dönülecek şekilde düzeltildi.',
          tokens: { input: 2500, output: 430, cacheRead: 10900 },
        },
      },
      {
        delayMs: 23000,
        event: {
          eventName: 'PreToolUse',
          provider: 'codex',
          agentId: codexTestId,
          toolUseId: `${sessionId}:t11`,
          toolName: 'Bash',
          toolInput: { command: 'npx vitest run' },
        },
      },
      {
        delayMs: 24900,
        event: {
          eventName: 'PostToolUse',
          provider: 'codex',
          agentId: codexTestId,
          toolUseId: `${sessionId}:t11`,
          toolName: 'Bash',
          toolOutput: 'PASS 6/6 test 1.14s içinde başarıyla geçti (%100 kapsama)',
          tokens: { input: 2100, output: 310, cacheRead: 11400 },
        },
      },
      {
        delayMs: 25400,
        event: {
          eventName: 'SubagentStop',
          provider: 'codex',
          agentId: codexTestId,
          message: 'Tüm testler başarıyla geçti.',
        },
      },
      {
        delayMs: 26000,
        event: {
          eventName: 'Stop',
          provider: 'claude',
          message:
            'Claude, Codex, and Hermes teams completed all tasks: Redis lock, skill memory, security audit, and load tests passed 100%.',
          tokens: { input: 2800, output: 610, cacheRead: 18400 },
        },
      },
    ];

    for (const step of steps) {
      const timer = setTimeout(() => {
        this.activeTimers.delete(timer);
        store.ingest({
          ...step.event,
          sessionId,
          source: 'simulator',
          projectName,
          cwd,
        });
      }, step.delayMs);
      this.activeTimers.add(timer);
    }

    return sessionId;
  }
}
