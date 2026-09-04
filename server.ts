import express, { Request, Response } from 'express';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));

// Lazy/Safe Gemini initialization with User-Agent telemetry
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

/**
 * Deterministic Capacity & Storage Calculator
 */
interface CapacityInput {
  dau?: number;
  opsPerUser?: number;
  readWriteRatio?: number;
  payloadSizeKb?: number;
  retentionMonths?: number;
  peakMultiplier?: number;
  cacheWorkingSetRatio?: number;
}

function calculateDistributedCapacity(input: CapacityInput) {
  const {
    dau = 1000000,
    opsPerUser = 45,
    readWriteRatio = 9, // 9:1 Read to Write
    payloadSizeKb = 3.5,
    retentionMonths = 12,
    peakMultiplier = 3.2,
    cacheWorkingSetRatio = 0.2, // 80/20 rule
  } = input;

  const totalDailyOps = Math.max(1, dau * opsPerUser);
  const avgQps = Math.ceil(totalDailyOps / 86400);
  const peakQps = Math.ceil(avgQps * peakMultiplier);

  const writeFraction = 1 / (readWriteRatio + 1);
  const readFraction = readWriteRatio / (readWriteRatio + 1);

  const peakWriteQps = Math.ceil(peakQps * writeFraction);
  const peakReadQps = Math.ceil(peakQps * readFraction);

  const dailyIngestionGb = (totalDailyOps * writeFraction * payloadSizeKb) / (1024 * 1024);
  const monthlyStorageGb = dailyIngestionGb * 30.5;
  const yearlyStorageTb = (dailyIngestionGb * 365 * (retentionMonths / 12)) / 1024;

  const redisRamGb = Math.max(1, Math.ceil(dailyIngestionGb * cacheWorkingSetRatio * 1.3)); // +30% overhead
  const ingressMbps = Math.ceil((peakWriteQps * payloadSizeKb * 8) / 1024);
  const egressMbps = Math.ceil((peakReadQps * payloadSizeKb * 8) / 1024);
  const totalBandwidthMbps = ingressMbps + egressMbps;

  return {
    avgQps,
    peakQps,
    peakWriteQps,
    peakReadQps,
    dailyIngestionGb: parseFloat(dailyIngestionGb.toFixed(2)),
    monthlyStorageGb: parseFloat(monthlyStorageGb.toFixed(2)),
    yearlyStorageTb: parseFloat(yearlyStorageTb.toFixed(2)),
    redisRamGb,
    ingressMbps,
    egressMbps,
    totalBandwidthMbps,
  };
}

// REST: Health Check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    geminiConfigured: !!process.env.GEMINI_API_KEY,
  });
});

// REST: Capacity Planning Calculation
app.post('/api/capacity', (req: Request, res: Response) => {
  try {
    const results = calculateDistributedCapacity(req.body || {});
    res.json({ success: true, data: results });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || 'Calculation error' });
  }
});

// Helper for multi-model Gemini execution with automatic failover
async function runGeminiWithFallback(prompt: string, responseMimeType?: string) {
  const ai = getGeminiClient();
  if (!ai) return null;

  const candidateModels = ['gemini-2.5-flash', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'];

  for (const model of candidateModels) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: responseMimeType ? { responseMimeType } : undefined,
      });
      if (response && response.text) {
        return response.text;
      }
    } catch {
      // Continue to next model on transient failure or capacity exhaustion
      continue;
    }
  }
  return null;
}

// REST: Architectural Audit Engine
app.post('/api/audit', async (req: Request, res: Response) => {
  try {
    const { nodes = [], connections = [], blueprintName = 'Custom Distributed Topology' } = req.body;

    const nodeSummary = nodes.map((n: any) => `- [${n.type}] ${n.label} (ID: ${n.id})`).join('\n');
    const connSummary = connections.map((c: any) => {
      const fromNode = nodes.find((n: any) => n.id === c.from);
      const toNode = nodes.find((n: any) => n.id === c.to);
      return `- ${fromNode?.label || c.from} --[${c.protocol}]--> ${toNode?.label || c.to}`;
    }).join('\n');

    const prompt = `You are a Principal Distributed Systems Architect. Perform an in-depth architectural audit of this system:
Blueprint: ${blueprintName}

NODES (${nodes.length}):
${nodeSummary || 'No nodes defined'}

DATA FLOW CONNECTIONS (${connections.length}):
${connSummary || 'No connections defined'}

Evaluate the architecture for:
1. Single Points of Failure (SPOFs)
2. Throughput & data rate bottlenecks
3. CAP / PACELC partition risks & consistency hazards
4. Security boundaries & ingress vulnerabilities
5. Actionable production engineering recommendations

Return strictly valid JSON matching this schema:
{
  "spof": ["Item 1", "Item 2"],
  "bottlenecks": ["Item 1", "Item 2"],
  "partitionRisks": ["Item 1", "Item 2"],
  "securityBoundaries": ["Item 1", "Item 2"],
  "overallScore": 88,
  "recommendations": ["Recommendation 1", "Recommendation 2", "Recommendation 3"],
  "capCategory": "CP (Consistency / Partition Tolerance) with eventual consistency read-replicas",
  "summary": "Concise 2-sentence executive architectural summary."
}`;

    const rawText = await runGeminiWithFallback(prompt, 'application/json');

    if (rawText) {
      try {
        const cleaned = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
        const auditData = JSON.parse(cleaned);
        return res.json({ success: true, audit: auditData, source: 'gemini' });
      } catch {
        // Fallback to heuristic audit if JSON parsing fails
      }
    }

    // High-fidelity heuristic fallback when API is unconfigured or unavailable
    const hasCache = nodes.some((n: any) => n.type === 'Caching Tier' || n.type?.toLowerCase().includes('cache'));
    const hasQueue = nodes.some((n: any) => n.type === 'Queues' || n.type?.toLowerCase().includes('kafka') || n.type?.toLowerCase().includes('queue'));
    const hasDB = nodes.some((n: any) => n.type?.toLowerCase().includes('database') || n.type?.toLowerCase().includes('ledger'));
    const hasCDN = nodes.some((n: any) => n.type === 'Edge/CDN' || n.type?.toLowerCase().includes('edge'));

    const heuristicAudit = {
      spof: [
        !hasCDN ? "Missing global Anycast/CDN edge layer exposes origin gateway to L7 DDoS attack amplification." : "Primary API Gateway lacks redundant active-active multi-region failover cluster.",
        hasDB ? "Relational database write master represents a singular transactional bottleneck without automatic Sentinel/Patroni quorum failover." : "Database tier needs synchronous multi-AZ standby replication.",
      ],
      bottlenecks: [
        !hasCache ? "Direct database query path under high read throughput will exhaust connection pools without distributed cache." : "High connection concurrency requires Redis Cluster with read replicas and local memory tiering.",
        !hasQueue ? "Synchronous inter-service RPC paths risk cascading timeouts under burst traffic without event decoupling." : "Ingress queue serialization requires partitioned Kafka consumer groups with parallel batch commits.",
      ],
      partitionRisks: [
        "Network split between Availability Zones may induce split-brain without Raft-based consensus quorum.",
        "Eventual consistency lag between primary database and read replicas can result in dirty read hazards.",
      ],
      securityBoundaries: [
        "Ensure mTLS (Mutual TLS) with SPIFFE/SPIRE identities is strictly enforced for all inter-service mesh hops.",
        "Ingress endpoints must enforce strict token bucket rate-limiting and JWT signature validation at the edge.",
      ],
      overallScore: hasCache && hasQueue && hasCDN ? 91 : hasCache || hasQueue ? 78 : 64,
      recommendations: [
        "Deploy Redis cluster with Read-Through / Cache-Aside pattern and explicit TTL jitter to prevent cache stampedes.",
        "Implement Envoy/Istio service mesh sidecars with automated circuit breaking, outlier detection, and exponential backoff retry policies.",
        "Adopt CQRS (Command Query Responsibility Segregation) to decouple transactional write paths from analytical query planes.",
        "Configure Prometheus metrics with OpenTelemetry tracing across all gRPC and HTTP transport boundaries.",
      ],
      capCategory: hasQueue ? "AP (High Availability & Partition Tolerance) with Saga compensation" : "CP (Strict Consistency with Quorum locks)",
      summary: "Distributed topology exhibits solid structural separation of concerns. Implementing active-active redundancy and asynchronous queue decoupling will elevate resilience to 99.99% availability.",
    };

    return res.json({ success: true, audit: heuristicAudit, source: 'heuristic-engine' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || 'Audit execution error' });
  }
});

// REST: Principal Architect AI Consultation
app.post('/api/architect/ask-expert', async (req: Request, res: Response) => {
  try {
    const { question, contextNodes = [], contextConnections = [] } = req.body;
    if (!question || typeof question !== 'string') {
      return res.status(400).json({ success: false, error: 'Question parameter is required.' });
    }

    const topologyContext = `Current System Topology:
Nodes: ${contextNodes.map((n: any) => `${n.label} (${n.type})`).join(', ') || 'None'}
Connections: ${contextConnections.map((c: any) => `${c.from} -> ${c.to} [${c.protocol}]`).join(', ') || 'None'}`;

    const prompt = `You are an elite Principal Software & Distributed Systems Architect at Google/AWS.
${topologyContext}

User Architectural Query: "${question}"

Provide a comprehensive, authoritative, production-grade architectural consultation.
Include:
- Core trade-offs (CAP theorem, latency vs consistency, cost vs resilience)
- Concrete implementation patterns (e.g., Two-Phase Commit vs Saga, Outbox pattern, Sharding schemes, Write-Ahead Logging)
- Production recommendations with specific tools and battle-tested paradigms.
Format cleanly with markdown headings and bullet points.`;

    const answer = await runGeminiWithFallback(prompt);

    if (answer) {
      return res.json({ success: true, answer, source: 'gemini' });
    }

    // Heuristic response
    const fallbackAnswer = `### Principal Architect Analysis

**Key Architectural Evaluation:**
When architecting high-throughput distributed systems with resilient dataflows, balance the fundamental trade-offs between **data consistency** and **operational availability** (CAP / PACELC):

1. **Decoupled Asynchronous Boundaries:**
   - Always isolate ingress write bursts behind partitioned event queues (e.g. Apache Kafka or AWS SQS/Kinesis) to smooth out traffic spikes and protect downstream databases from connection saturation.
   - Utilize the **Transactional Outbox Pattern** alongside Debezium CDC (Change Data Capture) to guarantee at-least-once message delivery without distributed 2PC locks.

2. **Caching Strategy & Stampede Protection:**
   - Implement **Probabilistic Early Expiration (XFetch)** or background cache warming for hot-keys to eliminate cache stampedes when keys expire under heavy concurrency.
   - Enforce multi-layer caching: L1 in-process LRU cache (e.g., node-cache/Caffeine) + L2 distributed Redis Cluster with Connection Pooling.

3. **Fault Tolerance & Circuit Breaking:**
   - Wrap all external network hops with resilient circuit breakers (e.g., Hystrix / Polly / Cockatiel pattern) with configurable error thresholds and graceful fallback degradation.
   - Implement exponential backoff with full jitter to avoid synchronous retry storms during partial outages.`;

    return res.json({ success: true, answer: fallbackAnswer, source: 'heuristic-engine' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || 'Consultation error' });
  }
});

// Vite Middleware & Production Static Serving
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[AI Architect Studio] Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
});
