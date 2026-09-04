export type NodeType =
  | 'Edge/CDN'
  | 'Ingress/Gateway'
  | 'Microservices'
  | 'Caching Tier'
  | 'Queues'
  | 'Relational Database'
  | 'NoSQL Database'
  | 'Vector Database'
  | 'AI Inference Engine'
  | 'Object Storage'
  | 'Worker/Cron';

export type ProtocolType =
  | 'HTTPS'
  | 'gRPC'
  | 'WebSocket'
  | 'Redis-RESP'
  | 'Kafka-Event'
  | 'SQL-Query'
  | 'Vector-Search'
  | 'GraphQL'
  | 'S3-API';

export interface TopologyNode {
  id: string;
  type: NodeType;
  label: string;
  x: number;
  y: number;
  qpsCapacity: number;
  replicas: number;
  tech: string;
  notes?: string;
  status?: 'healthy' | 'degraded' | 'failed';
}

export interface TopologyConnection {
  id: string;
  from: string;
  to: string;
  protocol: ProtocolType;
  bandwidthMbps?: number;
  latencyMs?: number;
}

export interface Blueprint {
  id: string;
  name: string;
  category: string;
  description: string;
  nodes: TopologyNode[];
  connections: TopologyConnection[];
  slaTarget: string;
  capClassification: string;
}

export interface TelemetryMetric {
  timestamp: string;
  qps: number;
  p50Latency: number;
  p95Latency: number;
  p99Latency: number;
  errorRate: number;
  cacheHitRatio: number;
  queueDepth: number;
  cpuSaturation: number;
}

export interface AuditReport {
  spof: string[];
  bottlenecks: string[];
  partitionRisks: string[];
  securityBoundaries: string[];
  overallScore: number;
  recommendations: string[];
  capCategory?: string;
  summary?: string;
}

export interface CapacityMetrics {
  avgQps: number;
  peakQps: number;
  peakWriteQps: number;
  peakReadQps: number;
  dailyIngestionGb: number;
  monthlyStorageGb: number;
  yearlyStorageTb: number;
  redisRamGb: number;
  ingressMbps: number;
  egressMbps: number;
  totalBandwidthMbps: number;
}

export type AlertCategory =
  | 'high_latency'
  | 'high_error_rate'
  | 'low_cache_hit'
  | 'queue_saturation'
  | 'chaos_fault';

export type AlertSeverity = 'info' | 'warning' | 'critical';

export interface ToastAlert {
  id: string;
  category: AlertCategory;
  title: string;
  message: string;
  severity: AlertSeverity;
  metricValue?: string;
  timestamp: string;
  createdAt: number;
}

export interface AlertThresholds {
  maxLatencyMs: number;
  maxErrorRate: number;
  minCacheHitRatio: number;
  maxQueueDepth: number;
}

