import React, { useState, useEffect, useRef } from 'react';
import { Header } from './components/Header';
import { TopologyCanvas } from './components/TopologyCanvas';
import { SimulatorPanel } from './components/SimulatorPanel';
import { AuditPanel } from './components/AuditPanel';
import { CodeWorkbench } from './components/CodeWorkbench';
import { CapacityCalculator } from './components/CapacityCalculator';
import { ToastNotificationSystem } from './components/ToastNotificationSystem';
import { BLUEPRINTS } from './data/blueprints';
import {
  Blueprint,
  TopologyNode,
  TopologyConnection,
  TelemetryMetric,
  AuditReport,
  ToastAlert,
  AlertCategory,
  AlertThresholds,
} from './types';

export default function App() {
  const [activeBlueprint, setActiveBlueprint] = useState<Blueprint>(BLUEPRINTS.RAG);
  const [nodes, setNodes] = useState<TopologyNode[]>(BLUEPRINTS.RAG.nodes);
  const [connections, setConnections] = useState<TopologyConnection[]>(BLUEPRINTS.RAG.connections);

  // Active navigation tab
  const [activeTab, setActiveTab] = useState<'canvas' | 'simulator' | 'audit' | 'code' | 'capacity'>('canvas');

  // Simulator & Chaos states
  const [trafficQps, setTrafficQps] = useState<number>(12000);
  const [workerCount, setWorkerCount] = useState<number>(8);
  const [chaosActive, setChaosActive] = useState<boolean>(false);
  const [chaosType, setChaosType] = useState<'traffic_spike' | 'cache_flush' | 'db_outage' | 'network_jitter' | null>(null);
  const [metricsHistory, setMetricsHistory] = useState<TelemetryMetric[]>([]);

  // Architectural audit state
  const [auditReport, setAuditReport] = useState<AuditReport | null>(null);
  const [isAuditing, setIsAuditing] = useState<boolean>(false);

  // Toast Notification & Alerting state
  const [alerts, setAlerts] = useState<ToastAlert[]>([]);
  const [isAlertSettingsOpen, setIsAlertSettingsOpen] = useState<boolean>(false);
  const [thresholds, setThresholds] = useState<AlertThresholds>({
    maxLatencyMs: 140,
    maxErrorRate: 1.0,
    minCacheHitRatio: 70.0,
    maxQueueDepth: 45,
  });
  const [mutedCategories, setMutedCategories] = useState<Record<AlertCategory, boolean>>({
    high_latency: false,
    high_error_rate: false,
    low_cache_hit: false,
    queue_saturation: false,
    chaos_fault: false,
  });

  // Track last alert dispatch timestamps to avoid toast spamming
  const lastAlertTimes = useRef<Record<AlertCategory, number>>({
    high_latency: 0,
    high_error_rate: 0,
    low_cache_hit: 0,
    queue_saturation: 0,
    chaos_fault: 0,
  });

  const handleDismissAlert = (id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  };

  const handleClearAllAlerts = () => {
    setAlerts([]);
  };

  const handleToggleMuteCategory = (category: AlertCategory) => {
    setMutedCategories((prev) => ({
      ...prev,
      [category]: !prev[category],
    }));
  };

  const handleTriggerTestAlert = () => {
    const testAlert: ToastAlert = {
      id: `test-${Date.now()}`,
      category: 'high_latency',
      title: 'Simulated SLA Threshold Breach',
      message: 'Service p95 latency peaked above configured threshold.',
      severity: 'warning',
      metricValue: 'p95: 238ms (Limit: 140ms)',
      timestamp: new Date().toLocaleTimeString(),
      createdAt: Date.now(),
    };
    setAlerts((prev) => [...prev.slice(-3), testAlert]);
  };

  // Switch Blueprint handler
  const handleSelectBlueprint = (bpKey: string) => {
    const selected = BLUEPRINTS[bpKey] || BLUEPRINTS.RAG;
    setActiveBlueprint(selected);
    setNodes(selected.nodes);
    setConnections(selected.connections);
    setAuditReport(null);
  };

  // Toggle Chaos mode
  const handleToggleChaos = () => {
    if (chaosActive) {
      setChaosActive(false);
      setChaosType(null);
    } else {
      setChaosActive(true);
      setChaosType('traffic_spike');
      if (!mutedCategories.chaos_fault) {
        const chaosAlert: ToastAlert = {
          id: `chaos-${Date.now()}`,
          category: 'chaos_fault',
          title: 'Chaos Fault Injected',
          message: 'Simulated 3.5x flash traffic spike injected into ingress queues.',
          severity: 'critical',
          metricValue: 'Spike: 350% Ingress QPS',
          timestamp: new Date().toLocaleTimeString(),
          createdAt: Date.now(),
        };
        setAlerts((prev) => [...prev.slice(-3), chaosAlert]);
      }
    }
  };

  const handleSelectChaosType = (type: 'traffic_spike' | 'cache_flush' | 'db_outage' | 'network_jitter' | null) => {
    setChaosType(type);
    setChaosActive(!!type);
    if (type && !mutedCategories.chaos_fault) {
      const chaosAlert: ToastAlert = {
        id: `chaos-${Date.now()}`,
        category: 'chaos_fault',
        title: 'Chaos Mode Active',
        message: `Injected fault type: ${type.replace('_', ' ').toUpperCase()}`,
        severity: 'critical',
        metricValue: `Mode: ${type}`,
        timestamp: new Date().toLocaleTimeString(),
        createdAt: Date.now(),
      };
      setAlerts((prev) => [...prev.slice(-3), chaosAlert]);
    }
  };

  const handleResetSimulation = () => {
    setChaosActive(false);
    setChaosType(null);
    setTrafficQps(12000);
    setWorkerCount(8);
  };

  // Run Server-Side Gemini Architectural Audit
  const handleTriggerAudit = async () => {
    setIsAuditing(true);
    setActiveTab('audit');
    try {
      const response = await fetch('/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nodes,
          connections,
          blueprintName: activeBlueprint.name,
        }),
      });
      const data = await response.json();
      if (data.success && data.audit) {
        setAuditReport(data.audit);
      }
    } catch (err) {
      console.error('Audit execution error:', err);
    } finally {
      setIsAuditing(false);
    }
  };

  // Real-Time M/M/1 & M/M/k Queuing Simulation Loop + Threshold Monitoring
  useEffect(() => {
    const interval = setInterval(() => {
      let currentQps = trafficQps;
      let latencyMultiplier = 1.0;
      let errorMultiplier = 0.01;
      let baseCacheHit = 93.5;

      if (chaosActive) {
        if (chaosType === 'traffic_spike') {
          currentQps = trafficQps * 3.4;
          latencyMultiplier = 4.2;
          errorMultiplier = 4.5;
        } else if (chaosType === 'cache_flush') {
          baseCacheHit = 14.2;
          latencyMultiplier = 6.8;
          errorMultiplier = 6.2;
        } else if (chaosType === 'db_outage') {
          latencyMultiplier = 12.0;
          errorMultiplier = 18.5;
        } else if (chaosType === 'network_jitter') {
          latencyMultiplier = 8.5;
          errorMultiplier = 2.8;
        }
      }

      // Total service capacity mu based on worker pod count & node capacities
      const totalClusterCapacity = workerCount * 3200;
      const utilization = Math.min(0.98, currentQps / totalClusterCapacity);

      // M/M/1 queuing time equation: W = 1 / (mu - lambda)
      const serviceTimeMs = 8.0;
      const queueWaitMs = (utilization / (1 - utilization + 0.01)) * (serviceTimeMs * 0.4);

      const jitter = (Math.random() - 0.5) * 4;
      const baseLatency = Math.max(5, (serviceTimeMs + queueWaitMs) * latencyMultiplier + jitter);

      const p50Latency = Math.round(baseLatency);
      const p95Latency = Math.round(baseLatency * 2.3);
      const p99Latency = Math.round(baseLatency * 4.8);

      const errorRate = parseFloat(
        Math.min(99.9, errorMultiplier + (utilization > 0.85 ? (utilization - 0.85) * 40 : 0) + Math.random() * 0.3).toFixed(2)
      );

      const cacheHitRatio = parseFloat(
        Math.max(5, baseCacheHit + (Math.random() - 0.5) * 2).toFixed(1)
      );

      const queueDepth = Math.round(Math.max(1, queueWaitMs * (currentQps / 1000)));
      const cpuSaturation = Math.round(Math.min(99, utilization * 100));

      const now = Date.now();
      const timeStr = new Date().toLocaleTimeString();
      const newAlerts: ToastAlert[] = [];

      // Threshold Checking (with 8-second throttle per category)
      // 1. High Latency Check
      if (
        p95Latency > thresholds.maxLatencyMs &&
        !mutedCategories.high_latency &&
        now - lastAlertTimes.current.high_latency > 8000
      ) {
        lastAlertTimes.current.high_latency = now;
        newAlerts.push({
          id: `lat-${now}`,
          category: 'high_latency',
          title: 'High Latency SLA Warning',
          message: `p95 response latency exceeded maximum configured SLA threshold.`,
          severity: p95Latency > thresholds.maxLatencyMs * 2 ? 'critical' : 'warning',
          metricValue: `p95: ${p95Latency}ms (Limit: ${thresholds.maxLatencyMs}ms)`,
          timestamp: timeStr,
          createdAt: now,
        });
      }

      // 2. High 5xx Error Rate Check
      if (
        errorRate > thresholds.maxErrorRate &&
        !mutedCategories.high_error_rate &&
        now - lastAlertTimes.current.high_error_rate > 8000
      ) {
        lastAlertTimes.current.high_error_rate = now;
        newAlerts.push({
          id: `err-${now}`,
          category: 'high_error_rate',
          title: '5xx Error Rate Surge',
          message: `HTTP 5xx rate exceeded acceptable production error budget.`,
          severity: 'critical',
          metricValue: `5xx: ${errorRate}% (Limit: ${thresholds.maxErrorRate}%)`,
          timestamp: timeStr,
          createdAt: now,
        });
      }

      // 3. Cache Hit Degradation Check
      if (
        cacheHitRatio < thresholds.minCacheHitRatio &&
        !mutedCategories.low_cache_hit &&
        now - lastAlertTimes.current.low_cache_hit > 8000
      ) {
        lastAlertTimes.current.low_cache_hit = now;
        newAlerts.push({
          id: `cache-${now}`,
          category: 'low_cache_hit',
          title: 'Cache Hit Ratio Degradation',
          message: `Redis cache hit ratio dropped below operational minimum.`,
          severity: 'warning',
          metricValue: `Hit: ${cacheHitRatio}% (Min: ${thresholds.minCacheHitRatio}%)`,
          timestamp: timeStr,
          createdAt: now,
        });
      }

      // 4. Queue Saturation Check
      if (
        queueDepth > thresholds.maxQueueDepth &&
        !mutedCategories.queue_saturation &&
        now - lastAlertTimes.current.queue_saturation > 8000
      ) {
        lastAlertTimes.current.queue_saturation = now;
        newAlerts.push({
          id: `queue-${now}`,
          category: 'queue_saturation',
          title: 'Ingress Queue Saturation',
          message: `Message backlog depth spiked past buffer threshold.`,
          severity: 'warning',
          metricValue: `Depth: ${queueDepth} msgs (Max: ${thresholds.maxQueueDepth})`,
          timestamp: timeStr,
          createdAt: now,
        });
      }

      if (newAlerts.length > 0) {
        setAlerts((prev) => [...prev.slice(-3), ...newAlerts]);
      }

      const newMetric: TelemetryMetric = {
        timestamp: timeStr,
        qps: Math.round(currentQps),
        p50Latency,
        p95Latency,
        p99Latency,
        errorRate,
        cacheHitRatio,
        queueDepth,
        cpuSaturation,
      };

      setMetricsHistory((prev) => [...prev.slice(-24), newMetric]);
    }, 1000);

    return () => clearInterval(interval);
  }, [trafficQps, workerCount, chaosActive, chaosType, thresholds, mutedCategories]);

  // Auto-dismiss alerts after 7 seconds
  useEffect(() => {
    if (alerts.length === 0) return;
    const timer = setInterval(() => {
      const now = Date.now();
      setAlerts((prev) => prev.filter((a) => now - a.createdAt < 7000));
    }, 1000);
    return () => clearInterval(timer);
  }, [alerts.length]);

  const mutedCount = Object.values(mutedCategories).filter(Boolean).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-blue-500 selection:text-white">
      {/* Toast Notification System & Modal Settings */}
      <ToastNotificationSystem
        alerts={alerts}
        onDismissAlert={handleDismissAlert}
        onClearAllAlerts={handleClearAllAlerts}
        mutedCategories={mutedCategories}
        onToggleMuteCategory={handleToggleMuteCategory}
        thresholds={thresholds}
        onUpdateThresholds={setThresholds}
        isSettingsOpen={isAlertSettingsOpen}
        setIsSettingsOpen={setIsAlertSettingsOpen}
        onTriggerTestAlert={handleTriggerTestAlert}
      />

      {/* Top Application Header */}
      <Header
        activeBlueprint={activeBlueprint}
        onSelectBlueprint={handleSelectBlueprint}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        chaosActive={chaosActive}
        onToggleChaos={handleToggleChaos}
        onTriggerAudit={handleTriggerAudit}
        isAuditing={isAuditing}
        alertCount={alerts.length}
        mutedCount={mutedCount}
        onOpenAlertSettings={() => setIsAlertSettingsOpen(true)}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 space-y-6">
        {activeTab === 'canvas' && (
          <div className="space-y-6">
            <TopologyCanvas
              nodes={nodes}
              connections={connections}
              onUpdateNodes={setNodes}
              onUpdateConnections={setConnections}
              activeBlueprint={activeBlueprint}
              chaosActive={chaosActive}
            />
            {/* Embedded Live Simulator for single-pane view */}
            <SimulatorPanel
              trafficQps={trafficQps}
              setTrafficQps={setTrafficQps}
              workerCount={workerCount}
              setWorkerCount={setWorkerCount}
              chaosActive={chaosActive}
              onToggleChaos={handleToggleChaos}
              chaosType={chaosType}
              onSelectChaosType={handleSelectChaosType}
              metricsHistory={metricsHistory}
              onResetSimulation={handleResetSimulation}
            />
          </div>
        )}

        {activeTab === 'simulator' && (
          <SimulatorPanel
            trafficQps={trafficQps}
            setTrafficQps={setTrafficQps}
            workerCount={workerCount}
            setWorkerCount={setWorkerCount}
            chaosActive={chaosActive}
            onToggleChaos={handleToggleChaos}
            chaosType={chaosType}
            onSelectChaosType={handleSelectChaosType}
            metricsHistory={metricsHistory}
            onResetSimulation={handleResetSimulation}
          />
        )}

        {activeTab === 'audit' && (
          <AuditPanel
            auditReport={auditReport}
            isAuditing={isAuditing}
            onTriggerAudit={handleTriggerAudit}
            nodes={nodes}
            connections={connections}
          />
        )}

        {activeTab === 'code' && <CodeWorkbench />}

        {activeTab === 'capacity' && <CapacityCalculator />}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950/80 px-6 py-4 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2 max-w-7xl mx-auto w-full">
        <div>AI System Architect &amp; Software Studio • Production Distributed Engineering Workbench</div>
        <div className="flex items-center gap-3">
          <span>Google AI Studio</span>
          <span>•</span>
          <span>Gemini 2.5 / 3.1 Architecture Engine</span>
        </div>
      </footer>
    </div>
  );
}

