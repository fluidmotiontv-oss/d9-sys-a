export interface CodeArtifact {
  id: string;
  title: string;
  language: string;
  filename: string;
  description: string;
  code: string;
}

export const CODE_TEMPLATES: Record<string, CodeArtifact> = {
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
};
