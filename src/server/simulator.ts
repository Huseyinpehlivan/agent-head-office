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

  startDemoRun(store: TelemetryStore): string {
    const shortId = crypto.randomBytes(3).toString('hex');
    const sessionId = `sim-${shortId}`;
    const projectName = 'ecommerce-api';
    const cwd = '/workspace/ecommerce-api';
    const mainAgentId = `${sessionId}:main`;

    const exploreId = `${sessionId}:explore`;
    const architectId = `${sessionId}:architect`;
    const coderId = `${sessionId}:coder`;
    const testerId = `${sessionId}:tester`;
    const securityId = `${sessionId}:security`;

    const steps: SimStep[] = [
      {
        delayMs: 0,
        event: {
          eventName: 'SessionStart',
          model: 'claude-sonnet-4-6',
          tokens: { input: 1420, output: 180, cacheRead: 6200 },
        },
      },
      {
        delayMs: 250,
        event: {
          eventName: 'UserPromptSubmit',
          prompt:
            'Add Stripe webhook idempotency with Redis locks, parallelize codebase exploration, write unit tests, and audit security.',
        },
      },
      {
        delayMs: 500,
        event: {
          eventName: 'PreToolUse',
          toolUseId: `${sessionId}:t1`,
          toolName: 'Glob',
          toolInput: { pattern: 'src/**/*.ts' },
        },
      },
      {
        delayMs: 950,
        event: {
          eventName: 'PostToolUse',
          toolUseId: `${sessionId}:t1`,
          toolName: 'Glob',
          toolOutput: 'Found 42 TypeScript files across src/payments, src/middleware, src/tests',
          tokens: { input: 980, output: 240, cacheRead: 4200 },
        },
      },
      // Spawn Explore + Security Audit subagents in parallel
      {
        delayMs: 1200,
        event: {
          eventName: 'SubagentStart',
          agentId: exploreId,
          parentAgentId: mainAgentId,
          agentName: 'Explore Agent',
          agentType: 'Explore',
          model: 'claude-haiku-4-5',
          prompt: 'Locate existing Stripe webhook handlers and Redis client configuration.',
        },
      },
      {
        delayMs: 1350,
        event: {
          eventName: 'SubagentStart',
          agentId: architectId,
          parentAgentId: mainAgentId,
          agentName: 'Architect Agent',
          agentType: 'Plan',
          model: 'claude-opus-4-6',
          prompt: 'Design idempotency key lifecycle, TTL policy, and retry semantics.',
        },
      },
      {
        delayMs: 1650,
        event: {
          eventName: 'PreToolUse',
          agentId: exploreId,
          toolUseId: `${sessionId}:t2`,
          toolName: 'Grep',
          toolInput: { pattern: 'stripe\\.webhooks\\.constructEvent', path: 'src/' },
        },
      },
      {
        delayMs: 1850,
        event: {
          eventName: 'PreToolUse',
          agentId: architectId,
          toolUseId: `${sessionId}:t3`,
          toolName: 'Read',
          toolInput: { file_path: 'src/config/redis.ts' },
        },
      },
      {
        delayMs: 2450,
        event: {
          eventName: 'PostToolUse',
          agentId: exploreId,
          toolUseId: `${sessionId}:t2`,
          toolName: 'Grep',
          toolOutput: 'src/payments/webhook.controller.ts:48 — constructEvent(req.rawBody, sig, secret)',
          tokens: { input: 2100, output: 310, cacheRead: 8100 },
        },
      },
      {
        delayMs: 2700,
        event: {
          eventName: 'PreToolUse',
          agentId: exploreId,
          toolUseId: `${sessionId}:t4`,
          toolName: 'Read',
          toolInput: { file_path: 'src/payments/webhook.controller.ts' },
        },
      },
      {
        delayMs: 2950,
        event: {
          eventName: 'PostToolUse',
          agentId: architectId,
          toolUseId: `${sessionId}:t3`,
          toolName: 'Read',
          toolOutput: 'Exported ioredis singleton with cluster retry strategy and keyPrefix "ecom:"',
          tokens: { input: 3400, output: 690, cacheRead: 9500 },
        },
      },
      {
        delayMs: 3600,
        event: {
          eventName: 'PostToolUse',
          agentId: exploreId,
          toolUseId: `${sessionId}:t4`,
          toolName: 'Read',
          toolOutput: 'Read 186 lines of webhook.controller.ts — no duplicate event guard found.',
          tokens: { input: 1850, output: 420, cacheRead: 5200 },
        },
      },
      {
        delayMs: 3900,
        event: {
          eventName: 'SubagentStop',
          agentId: exploreId,
          message: 'Mapped webhook entrypoint and Redis wrapper.',
        },
      },
      {
        delayMs: 4200,
        event: {
          eventName: 'SubagentStop',
          agentId: architectId,
          message: 'Designed SET NX EX 86400 lock + processing/completed state machine.',
        },
      },
      // Spawn CodeWriter agent
      {
        delayMs: 4550,
        event: {
          eventName: 'SubagentStart',
          agentId: coderId,
          parentAgentId: mainAgentId,
          agentName: 'Implementation Agent',
          agentType: 'general-purpose',
          model: 'claude-sonnet-4-6',
          prompt: 'Implement RedisIdempotencyStore and integrate into webhook.controller.ts.',
        },
      },
      {
        delayMs: 4900,
        event: {
          eventName: 'PreToolUse',
          agentId: coderId,
          toolUseId: `${sessionId}:t5`,
          toolName: 'Write',
          toolInput: { file_path: 'src/payments/idempotency.service.ts' },
        },
      },
      {
        delayMs: 6150,
        event: {
          eventName: 'PostToolUse',
          agentId: coderId,
          toolUseId: `${sessionId}:t5`,
          toolName: 'Write',
          toolOutput: 'Created src/payments/idempotency.service.ts (94 lines)',
          tokens: { input: 4200, output: 1180, cacheRead: 12400 },
        },
      },
      {
        delayMs: 6500,
        event: {
          eventName: 'PreToolUse',
          agentId: coderId,
          toolUseId: `${sessionId}:t6`,
          toolName: 'Edit',
          toolInput: { file_path: 'src/payments/webhook.controller.ts' },
        },
      },
      {
        delayMs: 7600,
        event: {
          eventName: 'PostToolUse',
          agentId: coderId,
          toolUseId: `${sessionId}:t6`,
          toolName: 'Edit',
          toolOutput: 'Updated webhook.controller.ts (+28 / -4 lines)',
          tokens: { input: 3900, output: 860, cacheRead: 14100 },
        },
      },
      {
        delayMs: 7900,
        event: {
          eventName: 'SubagentStop',
          agentId: coderId,
          message: 'Implemented idempotency lock service and wired webhook controller.',
        },
      },
      // Parallel TestRunner + SecurityAudit agents
      {
        delayMs: 8250,
        event: {
          eventName: 'SubagentStart',
          agentId: testerId,
          parentAgentId: mainAgentId,
          agentName: 'Test Runner',
          agentType: 'verification',
          model: 'claude-sonnet-4-6',
          prompt: 'Add concurrency unit tests and run vitest suite.',
        },
      },
      {
        delayMs: 8400,
        event: {
          eventName: 'SubagentStart',
          agentId: securityId,
          parentAgentId: mainAgentId,
          agentName: 'Security Auditor',
          agentType: 'security-review',
          model: 'claude-opus-4-6',
          prompt: 'Audit webhook signature validation, timing attacks, and Redis key collisions.',
        },
      },
      {
        delayMs: 8750,
        event: {
          eventName: 'PreToolUse',
          agentId: testerId,
          toolUseId: `${sessionId}:t7`,
          toolName: 'Write',
          toolInput: { file_path: 'tests/webhook-idempotency.test.ts' },
        },
      },
      {
        delayMs: 8950,
        event: {
          eventName: 'PreToolUse',
          agentId: securityId,
          toolUseId: `${sessionId}:t8`,
          toolName: 'Read',
          toolInput: { file_path: 'src/payments/idempotency.service.ts' },
        },
      },
      {
        delayMs: 9800,
        event: {
          eventName: 'PostToolUse',
          agentId: testerId,
          toolUseId: `${sessionId}:t7`,
          toolName: 'Write',
          toolOutput: 'Created tests/webhook-idempotency.test.ts (112 lines)',
          tokens: { input: 2800, output: 940, cacheRead: 9800 },
        },
      },
      {
        delayMs: 10100,
        event: {
          eventName: 'PostToolUse',
          agentId: securityId,
          toolUseId: `${sessionId}:t8`,
          toolName: 'Read',
          toolOutput: 'Verified raw body signature check runs before Redis lock acquisition.',
          tokens: { input: 3100, output: 520, cacheRead: 11200 },
        },
      },
      // First test run fails on a mock Redis timeout, demonstrating failure visualization!
      {
        delayMs: 10350,
        event: {
          eventName: 'PreToolUse',
          agentId: testerId,
          toolUseId: `${sessionId}:t9`,
          toolName: 'Bash',
          toolInput: { command: 'npx vitest run tests/webhook-idempotency.test.ts' },
        },
      },
      {
        delayMs: 11500,
        event: {
          eventName: 'PostToolUseFailure',
          agentId: testerId,
          toolUseId: `${sessionId}:t9`,
          toolName: 'Bash',
          error: 'AssertionError: expected 409 to equal 200 on duplicate Stripe event replay',
          toolOutput: 'FAIL tests/webhook-idempotency.test.ts (1 failed, 5 passed)',
        },
      },
      {
        delayMs: 11750,
        event: {
          eventName: 'SubagentStop',
          agentId: securityId,
          message: 'No critical vulnerabilities found. Recommended namespace prefixing.',
        },
      },
      {
        delayMs: 11950,
        event: {
          eventName: 'PreToolUse',
          agentId: testerId,
          toolUseId: `${sessionId}:t10`,
          toolName: 'Edit',
          toolInput: { file_path: 'src/payments/webhook.controller.ts' },
        },
      },
      {
        delayMs: 12800,
        event: {
          eventName: 'PostToolUse',
          agentId: testerId,
          toolUseId: `${sessionId}:t10`,
          toolName: 'Edit',
          toolOutput: 'Return HTTP 200 with { duplicate: true } so Stripe stops retrying.',
          tokens: { input: 2300, output: 410, cacheRead: 10300 },
        },
      },
      {
        delayMs: 13100,
        event: {
          eventName: 'PreToolUse',
          agentId: testerId,
          toolUseId: `${sessionId}:t11`,
          toolName: 'Bash',
          toolInput: { command: 'npx vitest run' },
        },
      },
      {
        delayMs: 14450,
        event: {
          eventName: 'PostToolUse',
          agentId: testerId,
          toolUseId: `${sessionId}:t11`,
          toolName: 'Bash',
          toolOutput: 'PASS 6/6 tests passed in 1.18s (100% branch coverage on idempotency.service.ts)',
          tokens: { input: 1900, output: 280, cacheRead: 10900 },
        },
      },
      {
        delayMs: 14750,
        event: {
          eventName: 'SubagentStop',
          agentId: testerId,
          message: 'All 6 concurrency & replay tests pass.',
        },
      },
      {
        delayMs: 15150,
        event: {
          eventName: 'Stop',
          message:
            'Stripe webhook idempotency implemented with Redis NX locks, audited by Security Auditor, and verified with 6/6 passing tests.',
          tokens: { input: 2400, output: 520, cacheRead: 16200 },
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
