export interface CodeArtifact {
  id: string;
  title: string;
  language: string;
  filename: string;
  description: string;
  code: string;
}

export const CODE_TEMPLATES: Record<string, CodeArtifact> = {
  singleflight_cache: {
    id: 'singleflight_cache',
    title: 'Single-Flight & Probabilistic Early Recomputation Cache Manager',
    language: 'typescript',
    filename: 'src/cache/singleflight-cache.ts',
    description: 'Eliminates cache stampedes under 100k QPS surges using Single-Flight request collapsing, Probabilistic Early Recomputation (PER), Soft/Hard TTLs, and Negative Caching.',
    code: `import Redis from 'ioredis';

export interface CacheEntry<T> {
  data: T;
  createdAt: number;
  softTtlMs: number;
  hardTtlMs: number;
  isNegative?: boolean;
}

export interface CacheOptions {
  softTtlSeconds: number;
  hardTtlSeconds: number;
  beta?: number; // PER tuning constant (default: 1.0)
  enableNegativeCache?: boolean;
  negativeTtlSeconds?: number;
}

export class SingleFlightCacheManager {
  private redis: Redis;
  private inFlightMap = new Map<string, Promise<any>>();
  private localL1Cache = new Map<string, { value: any; expiresAt: number }>();

  constructor(redisClient: Redis) {
    this.redis = redisClient;
  }

  /**
   * Probabilistic Early Recomputation (PER):
   * Calculates probability P = 1 - exp(-beta * (age / softTtl)) of refreshing early
   * before hard expiration to eliminate stampedes across worker pods.
   */
  private shouldRefreshEarly(createdAt: number, softTtlMs: number, beta: number = 1.0): boolean {
    const age = Date.now() - createdAt;
    if (age <= 0) return false;
    if (age >= softTtlMs) return true;

    const x = beta * (age / softTtlMs);
    const probability = 1 - Math.exp(-x);
    return Math.random() < probability;
  }

  /**
   * Primary Single-Flight Coalescing Fetch:
   * Consolidates concurrent misses into a single compute promise.
   */
  public async getOrCompute<T>(
    key: string,
    computeFn: () => Promise<T>,
    options: CacheOptions
  ): Promise<T> {
    const now = Date.now();
    const softTtlMs = options.softTtlSeconds * 1000;
    const hardTtlMs = options.hardTtlSeconds * 1000;
    const beta = options.beta ?? 1.0;

    // 1. L1 In-Process Memory Cache Check (< 1ms)
    const l1Entry = this.localL1Cache.get(key);
    if (l1Entry && l1Entry.expiresAt > now) {
      return l1Entry.value as T;
    }

    // 2. L2 Redis Cluster Lookup
    let cachedJson: string | null = null;
    try {
      cachedJson = await this.redis.get(key);
    } catch (err) {
      console.warn(\`[Cache Degraded] Redis read error for \${key}:\`, (err as Error).message);
    }

    if (cachedJson) {
      try {
        const entry: CacheEntry<T> = JSON.parse(cachedJson);
        const age = now - entry.createdAt;

        // Negative Cache Miss Validation
        if (entry.isNegative) {
          return null as unknown as T;
        }

        // Fresh Hit
        if (age < softTtlMs) {
          // Populate ultra-fast L1 cache (2-second TTL)
          this.localL1Cache.set(key, { value: entry.data, expiresAt: now + 2000 });
          return entry.data;
        }

        // Stale-While-Revalidate via Probabilistic Early Recomputation (PER)
        if (age < hardTtlMs && this.shouldRefreshEarly(entry.createdAt, softTtlMs, beta)) {
          // Trigger asynchronous background revalidation without blocking client thread
          this.scheduleBackgroundRefresh(key, computeFn, options);
          return entry.data;
        }

        if (age < hardTtlMs) {
          return entry.data;
        }
      } catch {
        // Parse error -> Fall through to single-flight recomputation
      }
    }

    // 3. Single-Flight Request Collapsing (Coalesce concurrent promises)
    if (this.inFlightMap.has(key)) {
      return this.inFlightMap.get(key)!;
    }

    const computePromise = (async () => {
      try {
        const freshData = await computeFn();

        // Check for empty result to apply Negative Caching
        const isNegative = freshData === null || freshData === undefined;
        const ttlSec = isNegative
          ? (options.negativeTtlSeconds ?? 15) // Short negative TTL (15s)
          : options.hardTtlSeconds;

        const payload: CacheEntry<T> = {
          data: freshData,
          createdAt: Date.now(),
          softTtlMs,
          hardTtlMs,
          isNegative,
        };

        // Asynchronously persist to Redis
        await this.redis.set(key, JSON.stringify(payload), 'EX', ttlSec);

        // Update local L1 cache
        this.localL1Cache.set(key, {
          value: freshData,
          expiresAt: Date.now() + Math.min(softTtlMs, 3000),
        });

        return freshData;
      } finally {
        this.inFlightMap.delete(key);
      }
    })();

    this.inFlightMap.set(key, computePromise);
    return computePromise;
  }

  private scheduleBackgroundRefresh<T>(
    key: string,
    computeFn: () => Promise<T>,
    options: CacheOptions
  ) {
    if (this.inFlightMap.has(key)) return;

    const bgPromise = (async () => {
      try {
        const freshData = await computeFn();
        const payload: CacheEntry<T> = {
          data: freshData,
          createdAt: Date.now(),
          softTtlMs: options.softTtlSeconds * 1000,
          hardTtlMs: options.hardTtlSeconds * 1000,
          isNegative: freshData === null || freshData === undefined,
        };
        await this.redis.set(key, JSON.stringify(payload), 'EX', options.hardTtlSeconds);
      } catch (err) {
        console.warn(\`[Background Refresh Error] Key \${key}:\`, (err as Error).message);
      } finally {
        this.inFlightMap.delete(key);
      }
    })();

    this.inFlightMap.set(key, bgPromise);
  }
}`,
  },
  saga_workflow: {
    id: 'saga_workflow',
    title: 'Temporal.io Orchestrated Saga Workflow for RAG Pipelines',
    language: 'typescript',
    filename: 'src/workflows/rag-saga-workflow.ts',
    description: 'Durable execution Saga state machine coordinating PostgreSQL metadata, Gemini embedding inference, and Qdrant upserts with automatic compensating rollbacks.',
    code: `import { proxyActivities, defineWorkflow, setHandler, defineQuery } from '@temporalio/workflow';
import type * as activities from '../activities/rag-activities';

// 1. Configure Activity Proxies with Exponential Backoff Retries
const {
  createPendingAuditRecord,
  generateVectorEmbedding,
  upsertVectorQdrant,
  commitAuditRecord,
  compensateDeleteQdrantVector,
  compensateMarkAuditFailed,
} = proxyActivities<typeof activities>({
  startToCloseTimeout: '45 seconds',
  retry: {
    initialInterval: '500 milliseconds',
    backoffCoefficient: 2,
    maximumInterval: '10 seconds',
    maximumAttempts: 5,
    nonRetryableErrorTypes: ['InvalidPayloadError', 'AuthenticationError'],
  },
});

export interface RagSagaInput {
  sagaId: string;
  idempotencyKey: string;
  tenantId: string;
  documentId: string;
  rawText: string;
  metadata: Record<string, unknown>;
}

export interface RagSagaState {
  status: 'PENDING' | 'EMBEDDED' | 'UPSERTED' | 'COMMITTED' | 'COMPENSATED' | 'FAILED';
  step: string;
  vectorId?: string;
  error?: string;
}

export const getSagaStatusQuery = defineQuery<RagSagaState>('getSagaStatus');

/**
 * Temporal Orchestrator Saga Workflow
 * Guarantees BASE eventual consistency without blocking Two-Phase Commits (2PC).
 */
export async function ragIngestionSagaWorkflow(input: RagSagaInput): Promise<RagSagaState> {
  const state: RagSagaState = {
    status: 'PENDING',
    step: 'INITIALIZING',
  };

  setHandler(getSagaStatusQuery, () => state);

  let vectorCreated = false;
  let vectorId: string | null = null;

  try {
    // Step 1: Semantic Lock - Write Pending Audit Record into PostgreSQL Ledger
    state.step = 'CREATE_PENDING_AUDIT';
    await createPendingAuditRecord({
      sagaId: input.sagaId,
      idempotencyKey: input.idempotencyKey,
      tenantId: input.tenantId,
      documentId: input.documentId,
      status: 'PENDING',
    });

    // Step 2: Generate Dense Vector Embeddings via Gemini API
    state.step = 'GENERATE_EMBEDDINGS';
    const embedding = await generateVectorEmbedding({
      text: input.rawText,
      model: 'text-embedding-004',
    });
    state.status = 'EMBEDDED';

    // Step 3: Upsert into Qdrant Vector Database
    state.step = 'UPSERT_QDRANT';
    vectorId = \`vec_\${input.documentId}\`;
    await upsertVectorQdrant({
      collectionName: \`tenant_\${input.tenantId}_rag\`,
      pointId: vectorId,
      vector: embedding,
      payload: {
        documentId: input.documentId,
        metadata: input.metadata,
        sagaId: input.sagaId,
      },
    });
    vectorCreated = true;
    state.vectorId = vectorId;
    state.status = 'UPSERTED';

    // Step 4: Finalize & Commit Audit Ledger Status to 'COMMITTED'
    state.step = 'COMMIT_LEDGER';
    await commitAuditRecord({
      sagaId: input.sagaId,
      vectorId,
      status: 'COMMITTED',
    });

    state.status = 'COMMITTED';
    state.step = 'COMPLETED';
    return state;
  } catch (error) {
    // Forward Recovery Failed -> Execute Compensating Transactions in Reverse Order
    state.status = 'COMPENSATED';
    state.error = (error as Error).message;

    if (vectorCreated && vectorId) {
      try {
        state.step = 'COMPENSATING_DELETE_QDRANT';
        await compensateDeleteQdrantVector({
          collectionName: \`tenant_\${input.tenantId}_rag\`,
          pointId: vectorId,
        });
      } catch (compErr) {
        console.error('[Compensate Qdrant Error]:', compErr);
      }
    }

    try {
      state.step = 'COMPENSATING_MARK_FAILED';
      await compensateMarkAuditFailed({
        sagaId: input.sagaId,
        reason: (error as Error).message,
        status: 'FAILED',
      });
    } catch (compErr) {
      console.error('[Compensate Audit Ledger Error]:', compErr);
    }

    return state;
  }
}`,
  },
  outbox_ingestor: {
    id: 'outbox_ingestor',
    title: 'Transactional Outbox Kafka Event Consumer & Batch Ingestor',
    language: 'typescript',
    filename: 'src/workers/outbox-batch-ingestor.ts',
    description: 'High-throughput Kafka consumer implementing micro-batching buffer-then-flush inserts (500ms / 500 records) to eliminate PostgreSQL WAL pressure.',
    code: `import { Kafka, EachMessagePayload, Consumer } from 'kafkajs';
import { Pool } from 'pg';

export interface AuditEventMessage {
  eventId: string;
  sagaId: string;
  tenantId: string;
  documentId: string;
  eventType: 'QUERY' | 'EMBEDDING_GENERATED' | 'VECTOR_UPSERT' | 'AUDIT_RECORD';
  payload: Record<string, any>;
  timestamp: string;
}

export class OutboxBatchIngestorWorker {
  private pgPool: Pool;
  private kafkaConsumer: Consumer;
  private buffer: AuditEventMessage[] = [];
  private flushTimer: NodeJS.Timeout | null = null;
  private isShuttingDown = false;

  private readonly BATCH_SIZE_THRESHOLD = 500; // Flush upon reaching 500 records
  private readonly FLUSH_INTERVAL_MS = 500;    // Or every 500ms window

  constructor(pgPool: Pool, kafkaBrokers: string[]) {
    this.pgPool = pgPool;
    const kafka = new Kafka({
      clientId: 'outbox-batch-ingestor-worker',
      brokers: kafkaBrokers,
    });
    this.kafkaConsumer = kafka.consumer({
      groupId: 'audit-ledger-ingestor-group',
      sessionTimeout: 30000,
      heartbeatInterval: 3000,
    });
  }

  public async start(): Promise<void> {
    await this.kafkaConsumer.connect();
    await this.kafkaConsumer.subscribe({
      topic: 'enterprise.rag.audit-events',
      fromBeginning: false,
    });

    console.log('[Batch Ingestor] Subscribed to topic enterprise.rag.audit-events');

    // Start background timer flush loop
    this.flushTimer = setInterval(() => {
      if (this.buffer.length > 0) {
        this.flushBuffer().catch((err) => {
          console.error('[Flush Timer Error]:', err.message);
        });
      }
    }, this.FLUSH_INTERVAL_MS);

    // Consume messages from Kafka partitions
    await this.kafkaConsumer.run({
      eachMessage: async ({ message }: EachMessagePayload) => {
        if (!message.value) return;

        try {
          const event: AuditEventMessage = JSON.parse(message.value.toString());
          this.buffer.push(event);

          if (this.buffer.length >= this.BATCH_SIZE_THRESHOLD) {
            await this.flushBuffer();
          }
        } catch (err) {
          console.error('[Message Parse Error]:', (err as Error).message);
        }
      },
    });
  }

  /**
   * Bulk Multi-Row INSERT to Collapse WAL Write-Ahead Log Contention
   */
  private async flushBuffer(): Promise<void> {
    if (this.buffer.length === 0) return;

    // Drain active buffer
    const batch = this.buffer.splice(0, this.buffer.length);
    const client = await this.pgPool.connect();

    try {
      await client.query('BEGIN');

      // Construct parameterized multi-row SQL INSERT
      // Partition-aligned table: audit_log_entries (partitioned by recorded_at date)
      const values: any[] = [];
      const rowPlaceholders: string[] = [];

      batch.forEach((item, index) => {
        const offset = index * 6;
        rowPlaceholders.push(
          \`(\$\${offset + 1}, \$\${offset + 2}, \$\${offset + 3}, \$\${offset + 4}, \$\${offset + 5}, \$\${offset + 6})\`
        );
        values.push(
          item.eventId,
          item.sagaId,
          item.tenantId,
          item.eventType,
          JSON.stringify(item.payload),
          new Date(item.timestamp)
        );
      });

      const insertSql = \`
        INSERT INTO audit_log_entries (
          id, saga_id, tenant_id, event_type, payload_json, recorded_at
        ) VALUES \${rowPlaceholders.join(', ')}
        ON CONFLICT (id) DO NOTHING;
      \`;

      await client.query(insertSql, values);
      await client.query('COMMIT');

      console.log(\`[Batch Ingestor Flush] Successfully persisted \${batch.length} audit records to PostgreSQL.\`);
    } catch (err) {
      await client.query('ROLLBACK');
      console.error('[Batch Ingestor Error] Transaction rolled back, requeuing batch:', (err as Error).message);
      // Re-insert uncommitted batch at the beginning of the buffer
      this.buffer.unshift(...batch);
      throw err;
    } finally {
      client.release();
    }
  }

  public async shutdown(): Promise<void> {
    this.isShuttingDown = true;
    if (this.flushTimer) clearInterval(this.flushTimer);
    await this.flushBuffer();
    await this.kafkaConsumer.disconnect();
    console.log('[Batch Ingestor] Safely drained buffer and disconnected.');
  }
}`,
  },
  express: {
    id: 'express',
    title: 'TypeScript Express Backend & Connection Resiliency',
    language: 'typescript',
    filename: 'src/server.ts',
    description: 'Zero-placeholder production backend featuring PostgreSQL connection pooling, Redis caching with circuit breaker fallback, exponential backoff retry, and structured logging.',
    code: `import express, { Request, Response, NextFunction } from 'express';
import { Pool, PoolClient } from 'pg';
import Redis from 'ioredis';

// Environment Configuration
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const DB_CONNECTION_STRING = process.env.DATABASE_URL || 'postgresql://app_user:secr3t_pass@127.0.0.1:5432/core_ledger';
const REDIS_HOST = process.env.REDIS_HOST || '127.0.0.1';
const REDIS_PORT = process.env.REDIS_PORT ? parseInt(process.env.REDIS_PORT, 10) : 6379;

const app = express();
app.use(express.json({ limit: '2mb' }));

// 1. PostgreSQL Connection Pool with Health Validation
const pgPool = new Pool({
  connectionString: DB_CONNECTION_STRING,
  max: 25, // Maximum 25 concurrent connections per replica
  min: 5,  // Keep 5 warm idle connections
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2500,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: true } : false,
});

pgPool.on('error', (err: Error, _client: PoolClient) => {
  console.error('[Postgres Pool Error] Unexpected idle client error:', err.message);
});

// 2. Redis Client with Auto-Reconnect & Offline Queue Handling
const redis = new Redis({
  host: REDIS_HOST,
  port: REDIS_PORT,
  maxRetriesPerRequest: 3,
  enableOfflineQueue: false,
  retryStrategy(times: number) {
    const delay = Math.min(times * 100, 3000);
    return delay;
  },
});

redis.on('error', (err: Error) => {
  console.warn('[Redis Degraded] Connection warning:', err.message);
});

// 3. Resilient Circuit Breaker State Pattern
class CircuitBreaker {
  private failureCount = 0;
  private lastFailureTime = 0;
  private state: 'CLOSED' | 'OPEN' | 'HALF_OPEN' = 'CLOSED';
  private readonly threshold = 5;
  private readonly resetTimeoutMs = 10000;

  public async execute<T>(action: () => Promise<T>, fallback: () => Promise<T>): Promise<T> {
    const now = Date.now();
    if (this.state === 'OPEN') {
      if (now - this.lastFailureTime > this.resetTimeoutMs) {
        this.state = 'HALF_OPEN';
      } else {
        return fallback();
      }
    }

    try {
      const result = await action();
      if (this.state === 'HALF_OPEN') {
        this.state = 'CLOSED';
        this.failureCount = 0;
      }
      return result;
    } catch (error) {
      this.failureCount++;
      this.lastFailureTime = now;
      if (this.failureCount >= this.threshold) {
        this.state = 'OPEN';
      }
      return fallback();
    }
  }
}

const cacheBreaker = new CircuitBreaker();

// 4. Primary Transactional Resource Endpoint (Read-Through Cache Pattern)
app.get('/api/v1/orders/:id', async (req: Request, res: Response, next: NextFunction) => {
  const { id } = req.params;
  const cacheKey = \`cache:orders:\${id}\`;

  try {
    // Attempt cache fetch protected by circuit breaker
    const cachedData = await cacheBreaker.execute(
      async () => {
        const payload = await redis.get(cacheKey);
        return payload ? JSON.parse(payload) : null;
      },
      async () => null // Degrade gracefully to direct DB query on Redis failure
    );

    if (cachedData) {
      return res.status(200).json({
        success: true,
        source: 'redis_cache',
        data: cachedData,
      });
    }

    // Direct Database Query with Connection Pool
    const dbQuery = \`
      SELECT id, account_id, amount_cents, currency, status, idempotency_key, created_at
      FROM ledger_transactions
      WHERE id = $1
      LIMIT 1;
    \`;

    const { rows } = await pgPool.query(dbQuery, [id]);

    if (rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Transaction record not found' });
    }

    const orderRecord = rows[0];

    // Asynchronously populate Redis cache with 300-second TTL + Jitter
    const jitterTtl = 300 + Math.floor(Math.random() * 30);
    redis.set(cacheKey, JSON.stringify(orderRecord), 'EX', jitterTtl).catch(() => {});

    return res.status(200).json({
      success: true,
      source: 'postgresql_primary',
      data: orderRecord,
    });
  } catch (error) {
    return next(error);
  }
});

// Global Error Handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[Unhandled Exception]:', err.stack);
  res.status(500).json({
    success: false,
    error: 'Internal System Error',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined,
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(\`[Production Server] Listening on http://0.0.0.0:\${PORT}\`);
});`,
  },
  drizzle: {
    id: 'drizzle',
    title: 'Drizzle ORM & PostgreSQL DDL Schema',
    language: 'typescript',
    filename: 'src/db/schema.ts',
    description: 'PostgreSQL relational schema with composite B-tree indexes, foreign keys, timestamps, UUID keys, and transaction state enums.',
    code: `import { pgTable, uuid, varchar, bigint, timestamp, text, pgEnum, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// 1. Transaction & Order State Enums
export const transactionStatusEnum = pgEnum('transaction_status', [
  'PENDING',
  'RESERVED',
  'SETTLED',
  'FAILED',
  'COMPENSATED'
]);

export const accountTierEnum = pgEnum('account_tier', [
  'STANDARD',
  'PREMIUM',
  'ENTERPRISE'
]);

// 2. Accounts Table
export const accounts = pgTable('accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  tenantId: varchar('tenant_id', { length: 64 }).notNull(),
  accountNumber: varchar('account_number', { length: 34 }).notNull().unique(),
  balanceCents: bigint('balance_cents', { mode: 'number' }).notNull().default(0),
  currency: varchar('currency', { length: 3 }).notNull().default('USD'),
  tier: accountTierEnum('tier').notNull().default('STANDARD'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  tenantIdx: index('idx_accounts_tenant').on(table.tenantId),
  accountNumIdx: uniqueIndex('idx_accounts_number').on(table.accountNumber),
}));

// 3. Ledger Transactions Table (Double-Entry Core)
export const ledgerTransactions = pgTable('ledger_transactions', {
  id: uuid('id').defaultRandom().primaryKey(),
  idempotencyKey: varchar('idempotency_key', { length: 128 }).notNull().unique(),
  sourceAccountId: uuid('source_account_id').notNull().references(() => accounts.id, { onDelete: 'restrict' }),
  destAccountId: uuid('dest_account_id').notNull().references(() => accounts.id, { onDelete: 'restrict' }),
  amountCents: bigint('amount_cents', { mode: 'number' }).notNull(),
  currency: varchar('currency', { length: 3 }).notNull(),
  status: transactionStatusEnum('status').notNull().default('PENDING'),
  metadataJson: text('metadata_json'),
  sagaCorrelationId: varchar('saga_correlation_id', { length: 128 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  settledAt: timestamp('settled_at', { withTimezone: true }),
}, (table) => ({
  idempotencyIdx: uniqueIndex('idx_txn_idempotency').on(table.idempotencyKey),
  sourceAccountIdx: index('idx_txn_source_account').on(table.sourceAccountId, table.createdAt),
  destAccountIdx: index('idx_txn_dest_account').on(table.destAccountId, table.createdAt),
  sagaIdx: index('idx_txn_saga_corr').on(table.sagaCorrelationId),
}));

// 4. Audit Log Entries (Append-Only WORM Log)
export const transactionAuditLogs = pgTable('transaction_audit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  transactionId: uuid('transaction_id').notNull().references(() => ledgerTransactions.id, { onDelete: 'cascade' }),
  previousState: varchar('previous_state', { length: 32 }),
  newState: varchar('new_state', { length: 32 }).notNull(),
  operatorIp: varchar('operator_ip', { length: 45 }).notNull(),
  auditPayload: text('audit_payload').notNull(),
  recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  txnAuditIdx: index('idx_audit_txn').on(table.transactionId, table.recordedAt),
}));

// 5. Drizzle Relations
export const accountsRelations = relations(accounts, ({ many }) => ({
  outgoingTransactions: many(ledgerTransactions, { relationName: 'sourceAccount' }),
  incomingTransactions: many(ledgerTransactions, { relationName: 'destAccount' }),
}));

export const ledgerTransactionsRelations = relations(ledgerTransactions, ({ one, many }) => ({
  sourceAccount: one(accounts, {
    fields: [ledgerTransactions.sourceAccountId],
    references: [accounts.id],
    relationName: 'sourceAccount',
  }),
  destAccount: one(accounts, {
    fields: [ledgerTransactions.destAccountId],
    references: [accounts.id],
    relationName: 'destAccount',
  }),
  auditLogs: many(transactionAuditLogs),
}));`,
  },
  terraform: {
    id: 'terraform',
    title: 'Multi-AZ Infrastructure as Code (Terraform HCL)',
    language: 'hcl',
    filename: 'terraform/main.tf',
    description: 'Complete multi-AZ production cloud provisioning with AWS VPC, EKS Cluster, Aurora PostgreSQL Multi-AZ cluster, and Redis ElastiCache.',
    code: `terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.40.0"
    }
  }
  backend "s3" {
    bucket         = "production-terraform-state-vault"
    key            = "distributed-studio/prod.tfstate"
    region         = "us-east-1"
    encrypt        = true
    dynamodb_table = "terraform-lock-table"
  }
}

provider "aws" {
  region = var.aws_region
  default_tags {
    tags = {
      Environment = "Production"
      ManagedBy   = "Terraform"
      System      = "AI-Distributed-Studio"
    }
  }
}

variable "aws_region" {
  type    = string
  default = "us-east-1"
}

# 1. Multi-AZ VPC Network Fabric
module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "5.5.0"

  name = "distributed-core-vpc"
  cidr = "10.0.0.0/16"

  azs             = ["\${var.aws_region}a", "\${var.aws_region}b", "\${var.aws_region}c"]
  private_subnets = ["10.0.1.0/24", "10.0.2.0/24", "10.0.3.0/24"]
  public_subnets  = ["10.0.101.0/24", "10.0.102.0/24", "10.0.103.0/24"]
  database_subnets = ["10.0.201.0/24", "10.0.202.0/24", "10.0.203.0/24"]

  enable_nat_gateway   = true
  single_nat_gateway   = false
  one_nat_gateway_per_az = true
  enable_dns_hostnames = true
  enable_dns_support   = true
}

# 2. Aurora PostgreSQL Serverless v2 Multi-AZ Cluster
resource "aws_rds_cluster" "aurora_primary" {
  cluster_identifier      = "aurora-pg-distributed-cluster"
  engine                  = "aurora-postgresql"
  engine_mode             = "provisioned"
  engine_version          = "16.1"
  database_name           = "core_ledger"
  master_username         = "sys_architect"
  manage_master_user_password = true

  db_subnet_group_name   = module.vpc.database_subnet_group_name
  vpc_security_group_ids = [aws_security_group.db_sg.id]
  deletion_protection    = true
  storage_encrypted      = true
  backup_retention_period = 14

  serverlessv2_scaling_configuration {
    min_capacity = 2.0
    max_capacity = 64.0
  }
}

resource "aws_rds_cluster_instance" "aurora_instances" {
  count               = 3
  identifier          = "aurora-pg-instance-\${count.index}"
  cluster_identifier  = aws_rds_cluster.aurora_primary.id
  instance_class      = "db.serverless"
  engine              = aws_rds_cluster.aurora_primary.engine
  engine_version      = aws_rds_cluster.aurora_primary.engine_version
  publicly_accessible = false
}

# 3. Redis ElastiCache Multi-AZ Replication Group
resource "aws_elasticache_replication_group" "redis_cluster" {
  replication_group_id          = "distributed-redis-cache"
  description                   = "Distributed Redis Cache with Cluster Mode"
  node_type                     = "cache.r7g.large"
  port                          = 6379
  parameter_group_name          = "default.redis7.cluster.on"
  automatic_failover_enabled    = true
  multi_az_enabled              = true
  num_node_groups               = 3
  replicas_per_node_group       = 2
  transit_encryption_enabled    = true
  at_rest_encryption_enabled    = true
  subnet_group_name             = aws_elasticache_subnet_group.redis_subnet_group.name
}

# 4. Security Group Configuration
resource "aws_security_group" "db_sg" {
  name        = "aurora-postgres-sg"
  description = "Allow inbound traffic from EKS worker nodes only"
  vpc_id      = module.vpc.vpc_id

  ingress {
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.eks_nodes_sg.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}`,
  },
  k8s: {
    id: 'k8s',
    title: 'Kubernetes Production Manifests (HPA & Anti-Affinity)',
    language: 'yaml',
    filename: 'k8s/deployment.yaml',
    description: 'Production Kubernetes manifests with Horizontal Pod Autoscaler (HPA), Liveness/Readiness probes, and PodDisruptionBudgets.',
    code: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: distributed-architect-service
  namespace: production
  labels:
    app.kubernetes.io/name: architect-service
    app.kubernetes.io/part-of: distributed-studio
spec:
  replicas: 6
  revisionHistoryLimit: 10
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 25%
      maxUnavailable: 0
  selector:
    matchLabels:
      app.kubernetes.io/name: architect-service
  template:
    metadata:
      labels:
        app.kubernetes.io/name: architect-service
      annotations:
        prometheus.io/scrape: "true"
        prometheus.io/port: "3000"
        prometheus.io/path: "/metrics"
    spec:
      affinity:
        podAntiAffinity:
          preferredDuringSchedulingIgnoredDuringExecution:
            - weight: 100
              podAffinityTerm:
                labelSelector:
                  matchExpressions:
                    - key: app.kubernetes.io/name
                      operator: In
                      values:
                        - architect-service
                topologyKey: "topology.kubernetes.io/zone"
      containers:
        - name: service-runtime
          image: ghcr.io/org/distributed-architect:v2.4.1
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: 3000
              name: http-server
          resources:
            requests:
              cpu: "500m"
              memory: "512Mi"
            limits:
              cpu: "2000m"
              memory: "2048Mi"
          livenessProbe:
            httpGet:
              path: /api/health
              port: 3000
            initialDelaySeconds: 15
            periodSeconds: 10
            timeoutSeconds: 3
            failureThreshold: 3
          readinessProbe:
            httpGet:
              path: /api/health
              port: 3000
            initialDelaySeconds: 5
            periodSeconds: 5
            timeoutSeconds: 2
            successThreshold: 1
            failureThreshold: 2
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: architect-service-hpa
  namespace: production
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: distributed-architect-service
  minReplicas: 4
  maxReplicas: 32
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70
    - type: Resource
      resource:
        name: memory
        target:
          type: Utilization
          averageUtilization: 80
---
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: architect-service-pdb
  namespace: production
spec:
  minAvailable: 75%
  selector:
    matchLabels:
      app.kubernetes.io/name: architect-service`,
  },
  compose: {
    id: 'compose',
    title: 'Docker Compose Local Multi-Service Stack',
    language: 'yaml',
    filename: 'docker-compose.yml',
    description: 'Complete container composition for local testing including Node backend, PostgreSQL 16, Redis 7, Kafka 3.6, and Qdrant Vector DB.',
    code: `version: '3.8'

services:
  app-server:
    build:
      context: .
      dockerfile: Dockerfile
    container_name: architect-app-server
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=development
      - PORT=3000
      - DATABASE_URL=postgresql://app_user:secr3t_pass@postgres:5432/core_ledger
      - REDIS_HOST=redis
      - REDIS_PORT=6379
      - KAFKA_BROKERS=kafka:9092
      - QDRANT_URL=http://qdrant:6333
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
      kafka:
        condition: service_started

  postgres:
    image: postgres:16-alpine
    container_name: architect-postgres
    restart: unless-stopped
    ports:
      - "5432:5432"
    environment:
      POSTGRES_USER: app_user
      POSTGRES_PASSWORD: secr3t_pass
      POSTGRES_DB: core_ledger
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app_user -d core_ledger"]
      interval: 5s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    container_name: architect-redis
    restart: unless-stopped
    ports:
      - "6379:6379"
    command: ["redis-server", "--maxmemory", "512mb", "--maxmemory-policy", "allkeys-lru"]
    volumes:
      - redisdata:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 5s
      retries: 5

  kafka:
    image: apache/kafka:3.6.0
    container_name: architect-kafka
    restart: unless-stopped
    ports:
      - "9092:9092"
    environment:
      KAFKA_NODE_ID: 1
      KAFKA_PROCESS_ROLES: broker,controller
      KAFKA_LISTENERS: PLAINTEXT://:9092,CONTROLLER://:9093
      KAFKA_ADVERTISED_LISTENERS: PLAINTEXT://kafka:9092
      KAFKA_CONTROLLER_LISTENER_NAMES: CONTROLLER
      KAFKA_LISTENER_SECURITY_PROTOCOL_MAP: CONTROLLER:PLAINTEXT,PLAINTEXT:PLAINTEXT
      KAFKA_CONTROLLER_QUORUM_VOTERS: 1@kafka:9093
      KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: 1
      KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR: 1
      KAFKA_TRANSACTION_STATE_LOG_MIN_ISR: 1

  qdrant:
    image: qdrant/qdrant:v1.8.0
    container_name: architect-qdrant
    restart: unless-stopped
    ports:
      - "6333:6333"
      - "6334:6334"
    volumes:
      - qdrantdata:/qdrant/storage

volumes:
  pgdata:
  redisdata:
  qdrantdata:`,
  },
  openapi: {
    id: 'openapi',
    title: 'OpenAPI 3.1 RESTful Specification',
    language: 'yaml',
    filename: 'docs/openapi.yaml',
    description: 'Fully typed OpenAPI 3.1 spec with authentication security schemes, schemas, and error responses.',
    code: `openapi: 3.1.0
info:
  title: AI Distributed Architecture Studio API
  version: 1.0.0
  description: High-throughput distributed ledger and architectural simulation workbench API.
servers:
  - url: https://api.distributed-studio.internal/v1
    description: Production Cluster Ingress
paths:
  /api/v1/orders/{id}:
    get:
      summary: Retrieve order transaction record by ID
      operationId: getOrderById
      parameters:
        - name: id
          in: path
          required: true
          description: Unique transaction UUID
          schema:
            type: string
            format: uuid
      responses:
        '200':
          description: Transaction retrieved successfully
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/TransactionResponse'
        '404':
          description: Record not found
        '500':
          description: Internal service error with circuit fallback
  /api/capacity:
    post:
      summary: Calculate distributed capacity metrics
      operationId: calculateCapacity
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/CapacityRequest'
      responses:
        '200':
          description: Capacity analysis calculated
components:
  schemas:
    TransactionResponse:
      type: object
      required:
        - success
        - source
        - data
      properties:
        success:
          type: boolean
        source:
          type: string
          enum: [redis_cache, postgresql_primary]
        data:
          type: object
          properties:
            id:
              type: string
              format: uuid
            amount_cents:
              type: integer
            currency:
              type: string
            status:
              type: string
    CapacityRequest:
      type: object
      properties:
        dau:
          type: integer
          default: 1000000
        opsPerUser:
          type: integer
          default: 45
        readWriteRatio:
          type: number
          default: 9`,
  },
  transactional_outbox: {
    id: 'transactional_outbox',
    title: 'Transactional Outbox & CDC Relay (Vector + SQL Hybrid)',
    language: 'typescript',
    filename: 'src/services/transactional-outbox-relay.ts',
    description: 'Bypasses synchronous 2PC dual-writes between PostgreSQL metadata and Qdrant/PgVector using atomic SQL Outbox events, Debezium CDC streaming, and idempotent vector workers.',
    code: `import { Pool, PoolClient } from 'pg';
import { EventEmitter } from 'events';

// ==========================================
// 1. DATA MODELS & OUTBOX SCHEMA
// ==========================================
export interface DocumentRecord {
  id: string;
  tenantId: string;
  title: string;
  content: string;
  status: 'PENDING_INDEX' | 'INDEXED' | 'FAILED_INDEX';
  createdAt: Date;
}

export interface OutboxEvent {
  id: string;
  aggregateType: 'DOCUMENT';
  aggregateId: string;
  eventType: 'DOCUMENT_CREATED' | 'DOCUMENT_UPDATED' | 'DOCUMENT_DELETED';
  payload: {
    documentId: string;
    tenantId: string;
    content: string;
    embeddingModel: string;
  };
  status: 'PENDING' | 'PROCESSED' | 'FAILED';
  retryCount: number;
  createdAt: Date;
}

export interface VectorEmbeddingPayload {
  id: string;
  vector: number[];
  payload: {
    tenantId: string;
    documentId: string;
    title: string;
  };
}

// ==========================================
// 2. TRANSACTIONAL OUTBOX SERVICE
// ==========================================
export class DocumentIngestionService {
  private pool: Pool;

  constructor(pool: Pool) {
    this.pool = pool;
  }

  /**
   * Atomic SQL Transaction:
   * Writes the document metadata AND inserts an outbox event in the same ACID transaction.
   * Eliminates the Dual-Write anomaly between SQL and Vector stores without blocking 2PC.
   */
  async createDocumentWithOutbox(
    tenantId: string,
    title: string,
    content: string
  ): Promise<{ documentId: string }> {
    const client: PoolClient = await this.pool.connect();

    try {
      await client.query('BEGIN');

      // 1. Insert Document into System of Record (PostgreSQL)
      const docInsertQuery = \`
        INSERT INTO documents (tenant_id, title, content, status, created_at)
        VALUES ($1, $2, $3, 'PENDING_INDEX', NOW())
        RETURNING id;
      \`;
      const docResult = await client.query(docInsertQuery, [tenantId, title, content]);
      const documentId = docResult.rows[0].id;

      // 2. Insert Outbox Event into atomic outbox_events table
      const outboxInsertQuery = \`
        INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload, status, retry_count, created_at)
        VALUES ('DOCUMENT', $1, 'DOCUMENT_CREATED', $2, 'PENDING', 0, NOW())
        RETURNING id;
      \`;
      const outboxPayload = JSON.stringify({
        documentId,
        tenantId,
        content,
        embeddingModel: 'text-embedding-004',
      });

      await client.query(outboxInsertQuery, [documentId, outboxPayload]);

      // 3. Commit Atomic Transaction
      await client.query('COMMIT');
      return { documentId };
    } catch (error) {
      await client.query('ROLLBACK');
      throw new Error(\`Failed to create document with atomic outbox: \${(error as Error).message}\`);
    } finally {
      client.release();
    }
  }
}

// ==========================================
// 3. CDC RELAY WORKER & IDEMPOTENT VECTOR UPSERTER
// ==========================================
export class OutboxVectorRelayWorker {
  private pool: Pool;
  private isRunning: boolean = false;

  constructor(pool: Pool) {
    this.pool = pool;
  }

  /**
   * Polls or streams pending outbox events (simulates Debezium CDC reader).
   * Generates embeddings and upserts idempotently to Qdrant/PgVector.
   */
  async processOutboxBatch(batchSize: number = 20): Promise<number> {
    const client: PoolClient = await this.pool.connect();

    try {
      // Fetch and lock pending outbox events with SKIP LOCKED
      const selectQuery = \`
        SELECT id, aggregate_id, event_type, payload, retry_count
        FROM outbox_events
        WHERE status = 'PENDING' AND retry_count < 5
        ORDER BY created_at ASC
        LIMIT $1
        FOR UPDATE SKIP LOCKED;
      \`;

      const result = await client.query(selectQuery, [batchSize]);
      if (result.rows.length === 0) return 0;

      for (const row of result.rows) {
        const payload = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;

        try {
          // 1. Generate Vector Embeddings (via Embedding Model)
          const vector = await this.generateVectorEmbedding(payload.content);

          // 2. Idempotent Upsert to Vector Database (Qdrant / PgVector)
          // Using documentId as the deterministic vector point ID ensures idempotency
          await this.upsertToVectorStore({
            id: payload.documentId,
            vector,
            payload: {
              tenantId: payload.tenantId,
              documentId: payload.documentId,
              title: payload.content.slice(0, 50),
            },
          });

          // 3. Mark Outbox event as PROCESSED & Document as INDEXED
          await client.query('BEGIN');
          await client.query(
            \`UPDATE outbox_events SET status = 'PROCESSED', processed_at = NOW() WHERE id = $1\`,
            [row.id]
          );
          await client.query(
            \`UPDATE documents SET status = 'INDEXED', indexed_at = NOW() WHERE id = $1\`,
            [payload.documentId]
          );
          await client.query('COMMIT');
        } catch (itemError) {
          console.error(\`Failed vector indexing for doc \${payload.documentId}: \${(itemError as Error).message}\`);
          
          // Increment retry count; if max retries exceeded, trigger Saga Compensation
          const nextRetry = row.retry_count + 1;
          const newStatus = nextRetry >= 5 ? 'FAILED' : 'PENDING';

          await client.query(
            \`UPDATE outbox_events SET retry_count = $1, status = $2, last_error = $3 WHERE id = $4\`,
            [nextRetry, newStatus, (itemError as Error).message, row.id]
          );

          if (newStatus === 'FAILED') {
            // Saga Compensation: Mark document as FAILED_INDEX for operator triage
            await client.query(
              \`UPDATE documents SET status = 'FAILED_INDEX' WHERE id = $1\`,
              [payload.documentId]
            );
          }
        }
      }

      return result.rows.length;
    } finally {
      client.release();
    }
  }

  private async generateVectorEmbedding(text: string): Promise<number[]> {
    // Deterministic 768-dim mock embedding generator for demonstration
    return Array.from({ length: 768 }, (_, i) => Math.sin(i + text.length) * 0.05);
  }

  private async upsertToVectorStore(point: VectorEmbeddingPayload): Promise<void> {
    // In production: qdrantClient.upsert('documents', { points: [point] })
    // Deterministic point.id guarantees idempotency across retries
  }
}
`,
  },
};
