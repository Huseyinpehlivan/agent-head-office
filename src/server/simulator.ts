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
    const sessionId = `ofis-${shortId}`;
    const projectName = 'eticaret-api';
    const cwd = '/workspace/eticaret-api';
    const mainAgentId = `${sessionId}:main`;

    const exploreId = `${sessionId}:kesif`;
    const architectId = `${sessionId}:mimar`;
    const coderId = `${sessionId}:gelistirici`;
    const testerId = `${sessionId}:test`;
    const securityId = `${sessionId}:guvenlik`;

    const steps: SimStep[] = [
      {
        delayMs: 0,
        event: {
          eventName: 'SessionStart',
          agentName: 'Patron Hüseyin',
          model: 'claude-sonnet-4-6',
          tokens: { input: 1420, output: 180, cacheRead: 6200 },
        },
      },
      {
        delayMs: 300,
        event: {
          eventName: 'UserPromptSubmit',
          prompt:
            'Redis kilidiyle ödeme webhook tekrar korumasını ekle, kodu paralel tara, testleri yaz ve güvenlik denetimi yap.',
        },
      },
      {
        delayMs: 650,
        event: {
          eventName: 'PreToolUse',
          toolUseId: `${sessionId}:t1`,
          toolName: 'Glob',
          toolInput: { pattern: 'src/**/*.ts' },
        },
      },
      {
        delayMs: 1700,
        event: {
          eventName: 'PostToolUse',
          toolUseId: `${sessionId}:t1`,
          toolName: 'Glob',
          toolOutput: 'src/odeme, src/middleware ve src/tests altında 42 TypeScript dosyası bulundu.',
          tokens: { input: 980, output: 240, cacheRead: 4200 },
        },
      },
      // Keşif ve Mimar ajanları aynı anda ofisteki masalarına yürüyüp göreve başlar
      {
        delayMs: 2000,
        event: {
          eventName: 'SubagentStart',
          agentId: exploreId,
          parentAgentId: mainAgentId,
          agentName: 'Keşif Ajanı',
          agentType: 'Explore',
          model: 'claude-haiku-4-5',
          prompt: 'Mevcut webhook uç noktalarını ve Redis istemci yapılandırmasını tespit et.',
        },
      },
      {
        delayMs: 2250,
        event: {
          eventName: 'SubagentStart',
          agentId: architectId,
          parentAgentId: mainAgentId,
          agentName: 'Mimari Tasarımcı',
          agentType: 'Plan',
          model: 'claude-opus-4-6',
          prompt: 'Idempotency anahtar yaşam döngüsünü, TTL politikasını ve yeniden deneme akışını tasarla.',
        },
      },
      {
        delayMs: 3200,
        event: {
          eventName: 'PreToolUse',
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
          agentId: architectId,
          toolUseId: `${sessionId}:t3`,
          toolName: 'Read',
          toolInput: { file_path: 'src/config/redis.ts' },
        },
      },
      {
        delayMs: 5100,
        event: {
          eventName: 'PostToolUse',
          agentId: exploreId,
          toolUseId: `${sessionId}:t2`,
          toolName: 'Grep',
          toolOutput: 'src/odeme/webhook.controller.ts:48 — constructEvent(req.rawBody, sig, secret)',
          tokens: { input: 2100, output: 310, cacheRead: 8100 },
        },
      },
      {
        delayMs: 5450,
        event: {
          eventName: 'PreToolUse',
          agentId: exploreId,
          toolUseId: `${sessionId}:t4`,
          toolName: 'Read',
          toolInput: { file_path: 'src/odeme/webhook.controller.ts' },
        },
      },
      {
        delayMs: 5900,
        event: {
          eventName: 'PostToolUse',
          agentId: architectId,
          toolUseId: `${sessionId}:t3`,
          toolName: 'Read',
          toolOutput: 'ioredis singleton ve "eticaret:" anahtar ön eki doğrulandı.',
          tokens: { input: 3400, output: 690, cacheRead: 9500 },
        },
      },
      {
        delayMs: 7300,
        event: {
          eventName: 'PostToolUse',
          agentId: exploreId,
          toolUseId: `${sessionId}:t4`,
          toolName: 'Read',
          toolOutput: 'webhook.controller.ts (186 satır) okundu — mükerrer olay koruması eksik.',
          tokens: { input: 1850, output: 420, cacheRead: 5200 },
        },
      },
      {
        delayMs: 7800,
        event: {
          eventName: 'SubagentStop',
          agentId: exploreId,
          message: 'Webhook giriş noktası ve Redis bağlantısı haritalandı.',
        },
      },
      {
        delayMs: 8200,
        event: {
          eventName: 'SubagentStop',
          agentId: architectId,
          message: 'SET NX EX 86400 kilidi ve işleniyor/tamamlandı durum makinesi tasarlandı.',
        },
      },
      // Yazılım Geliştirici ajanı masasına geçip kod yazıyor
      {
        delayMs: 8700,
        event: {
          eventName: 'SubagentStart',
          agentId: coderId,
          parentAgentId: mainAgentId,
          agentName: 'Yazılım Geliştirici',
          agentType: 'general-purpose',
          model: 'claude-sonnet-4-6',
          prompt: 'RedisIdempotencyService sınıfını yaz ve webhook.controller.ts içine bağla.',
        },
      },
      {
        delayMs: 9800,
        event: {
          eventName: 'PreToolUse',
          agentId: coderId,
          toolUseId: `${sessionId}:t5`,
          toolName: 'Write',
          toolInput: { file_path: 'src/odeme/idempotency.service.ts' },
        },
      },
      {
        delayMs: 12200,
        event: {
          eventName: 'PostToolUse',
          agentId: coderId,
          toolUseId: `${sessionId}:t5`,
          toolName: 'Write',
          toolOutput: 'src/odeme/idempotency.service.ts oluşturuldu (94 satır)',
          tokens: { input: 4200, output: 1180, cacheRead: 12400 },
        },
      },
      {
        delayMs: 12600,
        event: {
          eventName: 'PreToolUse',
          agentId: coderId,
          toolUseId: `${sessionId}:t6`,
          toolName: 'Edit',
          toolInput: { file_path: 'src/odeme/webhook.controller.ts' },
        },
      },
      {
        delayMs: 14700,
        event: {
          eventName: 'PostToolUse',
          agentId: coderId,
          toolUseId: `${sessionId}:t6`,
          toolName: 'Edit',
          toolOutput: 'webhook.controller.ts güncellendi (+28 / -4 satır)',
          tokens: { input: 3900, output: 860, cacheRead: 14100 },
        },
      },
      {
        delayMs: 15200,
        event: {
          eventName: 'SubagentStop',
          agentId: coderId,
          message: 'Idempotency servisi yazıldı ve webhook denetleyicisine entegre edildi.',
        },
      },
      // Test Uzmanı + Güvenlik Denetçisi paralel çalışıyor
      {
        delayMs: 15700,
        event: {
          eventName: 'SubagentStart',
          agentId: testerId,
          parentAgentId: mainAgentId,
          agentName: 'Test Uzmanı',
          agentType: 'verification',
          model: 'claude-sonnet-4-6',
          prompt: 'Eşzamanlılık birim testlerini ekle ve vitest paketini çalıştır.',
        },
      },
      {
        delayMs: 16000,
        event: {
          eventName: 'SubagentStart',
          agentId: securityId,
          parentAgentId: mainAgentId,
          agentName: 'Güvenlik Denetçisi',
          agentType: 'security-review',
          model: 'claude-opus-4-6',
          prompt: 'İmza doğrulama sırasını, zamanlama saldırılarını ve Redis anahtar çakışmalarını denetle.',
        },
      },
      {
        delayMs: 17100,
        event: {
          eventName: 'PreToolUse',
          agentId: testerId,
          toolUseId: `${sessionId}:t7`,
          toolName: 'Write',
          toolInput: { file_path: 'tests/webhook-idempotency.test.ts' },
        },
      },
      {
        delayMs: 17400,
        event: {
          eventName: 'PreToolUse',
          agentId: securityId,
          toolUseId: `${sessionId}:t8`,
          toolName: 'Read',
          toolInput: { file_path: 'src/odeme/idempotency.service.ts' },
        },
      },
      {
        delayMs: 19300,
        event: {
          eventName: 'PostToolUse',
          agentId: testerId,
          toolUseId: `${sessionId}:t7`,
          toolName: 'Write',
          toolOutput: 'tests/webhook-idempotency.test.ts yazıldı (112 satır)',
          tokens: { input: 2800, output: 940, cacheRead: 9800 },
        },
      },
      {
        delayMs: 19800,
        event: {
          eventName: 'PostToolUse',
          agentId: securityId,
          toolUseId: `${sessionId}:t8`,
          toolName: 'Read',
          toolOutput: 'Ham gövde imza kontrolünün Redis kilidinden önce çalıştığı doğrulandı.',
          tokens: { input: 3100, output: 520, cacheRead: 11200 },
        },
      },
      // İlk test koşusunda hata yakalanır (ofiste kırmızı monitör + düzeltme animasyonu!)
      {
        delayMs: 20200,
        event: {
          eventName: 'PreToolUse',
          agentId: testerId,
          toolUseId: `${sessionId}:t9`,
          toolName: 'Bash',
          toolInput: { command: 'npx vitest run tests/webhook-idempotency.test.ts' },
        },
      },
      {
        delayMs: 22300,
        event: {
          eventName: 'PostToolUseFailure',
          agentId: testerId,
          toolUseId: `${sessionId}:t9`,
          toolName: 'Bash',
          error: 'AssertionError: Mükerrer webhook isteğinde 409 yerine 200 bekleniyordu',
          toolOutput: 'FAIL tests/webhook-idempotency.test.ts (1 hatalı, 5 başarılı)',
        },
      },
      {
        delayMs: 22700,
        event: {
          eventName: 'SubagentStop',
          agentId: securityId,
          message: 'Kritik güvenlik açığı bulunmadı. Anahtar isim alanı ön eki onaylandı.',
        },
      },
      {
        delayMs: 23300,
        event: {
          eventName: 'PreToolUse',
          agentId: testerId,
          toolUseId: `${sessionId}:t10`,
          toolName: 'Edit',
          toolInput: { file_path: 'src/odeme/webhook.controller.ts' },
        },
      },
      {
        delayMs: 25100,
        event: {
          eventName: 'PostToolUse',
          agentId: testerId,
          toolUseId: `${sessionId}:t10`,
          toolName: 'Edit',
          toolOutput: 'Mükerrer olaylarda { duplicate: true } ile HTTP 200 dönülecek şekilde düzeltildi.',
          tokens: { input: 2300, output: 410, cacheRead: 10300 },
        },
      },
      {
        delayMs: 25600,
        event: {
          eventName: 'PreToolUse',
          agentId: testerId,
          toolUseId: `${sessionId}:t11`,
          toolName: 'Bash',
          toolInput: { command: 'npx vitest run' },
        },
      },
      {
        delayMs: 27700,
        event: {
          eventName: 'PostToolUse',
          agentId: testerId,
          toolUseId: `${sessionId}:t11`,
          toolName: 'Bash',
          toolOutput: 'PASS 6/6 test 1.18s içinde başarıyla geçti (%100 kapsama)',
          tokens: { input: 1900, output: 280, cacheRead: 10900 },
        },
      },
      {
        delayMs: 28200,
        event: {
          eventName: 'SubagentStop',
          agentId: testerId,
          message: '6 eşzamanlılık ve tekrar testinin tamamı geçti.',
        },
      },
      {
        delayMs: 28900,
        event: {
          eventName: 'Stop',
          message:
            'Redis NX kilitli webhook tekrar koruması yazıldı, Güvenlik Denetçisi tarafından onaylandı ve 6/6 testten geçti.',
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
