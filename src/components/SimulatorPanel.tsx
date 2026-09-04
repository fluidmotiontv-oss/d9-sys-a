import React from 'react';
import {
  Activity,
  Zap,
  Flame,
  AlertTriangle,
  RotateCcw,
  TrendingUp,
  BarChart2,
  Layers,
  Server,
  Database,
  Clock,
} from 'lucide-react';
import { TelemetryMetric } from '../types';

interface SimulatorPanelProps {
  trafficQps: number;
  setTrafficQps: (qps: number) => void;
  workerCount: number;
  setWorkerCount: (count: number) => void;
  chaosActive: boolean;
  onToggleChaos: () => void;
  chaosType: 'traffic_spike' | 'cache_flush' | 'db_outage' | 'network_jitter' | null;
  onSelectChaosType: (type: 'traffic_spike' | 'cache_flush' | 'db_outage' | 'network_jitter' | null) => void;
  metricsHistory: TelemetryMetric[];
  onResetSimulation: () => void;
}

export const SimulatorPanel: React.FC<SimulatorPanelProps> = ({
  trafficQps,
  setTrafficQps,
  workerCount,
  setWorkerCount,
  chaosActive,
  onToggleChaos,
  chaosType,
  onSelectChaosType,
  metricsHistory,
  onResetSimulation,
}) => {
  const currentMetric = metricsHistory[metricsHistory.length - 1] || {
    qps: trafficQps,
    p50Latency: 12,
    p95Latency: 28,
    p99Latency: 65,
    errorRate: 0.01,
    cacheHitRatio: 94.2,
    queueDepth: 4,
    cpuSaturation: 22,
  };

  // Helper to draw clean SVG sparkline
  const renderSparkline = (
    data: number[],
    color: string,
    strokeWidth = 2,
    minVal?: number,
    maxVal?: number
  ) => {
    if (data.length < 2) return null;
    const min = minVal !== undefined ? minVal : Math.min(...data);
    const max = maxVal !== undefined ? maxVal : Math.max(...data, min + 1);
    const width = 280;
    const height = 48;
    const range = max - min || 1;

    const points = data.map((val, idx) => {
      const x = (idx / (data.length - 1)) * width;
      const y = height - ((val - min) / range) * (height - 8) - 4;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    return (
      <svg className="w-full h-12 overflow-visible">
        <polyline
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          points={points.join(' ')}
        />
      </svg>
    );
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col gap-6 shadow-xl">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-sm font-bold text-slate-200 tracking-wide uppercase flex items-center gap-2">
            <Activity className="w-4 h-4 text-blue-400" />
            Distributed Traffic &amp; Queuing Engine
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Real-time M/M/1 queuing delay modeling with simulated network hops, packet drops, and chaos faults.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onResetSimulation}
            className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800 hover:border-slate-700"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Baseline
          </button>
        </div>
      </div>

      {/* Control Sliders & Chaos Injector Grid */}
      <div className="grid grid-cols-12 gap-6">
        {/* Sliders (6 Cols) */}
        <div className="col-span-12 lg:col-span-6 bg-slate-950 p-4 rounded-xl border border-slate-800/80 space-y-4">
          <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
            <TrendingUp className="w-3.5 h-3.5 text-blue-400" />
            Load &amp; Concurrency Calibration
          </h3>

          {/* Traffic QPS Slider */}
          <div>
            <div className="flex justify-between items-center text-xs mb-1.5">
              <span className="text-slate-400">Target Ingress Load:</span>
              <span className="font-mono text-blue-400 font-bold">
                {trafficQps.toLocaleString()} QPS
              </span>
            </div>
            <input
              type="range"
              min="500"
              max="95000"
              step="500"
              value={trafficQps}
              onChange={(e) => setTrafficQps(Number(e.target.value))}
              className="w-full accent-blue-500 bg-slate-800 rounded h-2 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-600 font-mono mt-1">
              <span>500 QPS (Low)</span>
              <span>25,000 QPS</span>
              <span>50,000 QPS</span>
              <span>95,000+ QPS (Peak)</span>
            </div>
          </div>

          {/* Worker Concurrency Slider */}
          <div>
            <div className="flex justify-between items-center text-xs mb-1.5">
              <span className="text-slate-400">Active Service Pods / Replicas:</span>
              <span className="font-mono text-emerald-400 font-bold">{workerCount} Pods</span>
            </div>
            <input
              type="range"
              min="2"
              max="48"
              step="1"
              value={workerCount}
              onChange={(e) => setWorkerCount(Number(e.target.value))}
              className="w-full accent-emerald-500 bg-slate-800 rounded h-2 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-600 font-mono mt-1">
              <span>2 Pods (Minimal)</span>
              <span>16 Pods</span>
              <span>32 Pods</span>
              <span>48 Pods (Max Cluster)</span>
            </div>
          </div>
        </div>

        {/* Chaos Engineering Injectors (6 Cols) */}
        <div className="col-span-12 lg:col-span-6 bg-slate-950 p-4 rounded-xl border border-slate-800/80 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
              <Flame className="w-3.5 h-3.5 text-rose-400" />
              Chaos Engineering Fault Injections
            </h3>
            {chaosActive && (
              <span className="text-[10px] font-mono font-bold text-rose-400 animate-pulse bg-rose-950/60 px-2 py-0.5 rounded border border-rose-900/50">
                ACTIVE
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => onSelectChaosType(chaosType === 'traffic_spike' ? null : 'traffic_spike')}
              className={`p-2.5 rounded-lg border text-left text-xs transition ${
                chaosType === 'traffic_spike'
                  ? 'bg-rose-950/80 border-rose-500 text-rose-200'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-1.5 font-bold text-rose-400">
                <Zap className="w-3.5 h-3.5" />
                3.5x Traffic Surge
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                Simulates viral flash-sale traffic exceeding ingress rate limits.
              </p>
            </button>

            <button
              onClick={() => onSelectChaosType(chaosType === 'cache_flush' ? null : 'cache_flush')}
              className={`p-2.5 rounded-lg border text-left text-xs transition ${
                chaosType === 'cache_flush'
                  ? 'bg-amber-950/80 border-amber-500 text-amber-200'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-1.5 font-bold text-amber-400">
                <Flame className="w-3.5 h-3.5" />
                Redis Cache Flush
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                Triggers total cache stampede and saturates DB connection pools.
              </p>
            </button>

            <button
              onClick={() => onSelectChaosType(chaosType === 'db_outage' ? null : 'db_outage')}
              className={`p-2.5 rounded-lg border text-left text-xs transition ${
                chaosType === 'db_outage'
                  ? 'bg-red-950/80 border-red-500 text-red-200'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-1.5 font-bold text-red-400">
                <Database className="w-3.5 h-3.5" />
                Primary DB Failover
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                Simulates primary master dropout and promotes read replica.
              </p>
            </button>

            <button
              onClick={() => onSelectChaosType(chaosType === 'network_jitter' ? null : 'network_jitter')}
              className={`p-2.5 rounded-lg border text-left text-xs transition ${
                chaosType === 'network_jitter'
                  ? 'bg-purple-950/80 border-purple-500 text-purple-200'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-1.5 font-bold text-purple-400">
                <Clock className="w-3.5 h-3.5" />
                Latency Jitter (+350ms)
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                Injects inter-AZ WAN packet delay and socket read timeouts.
              </p>
            </button>
          </div>
        </div>
      </div>

      {/* Live Sparkline Telemetry Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: Throughput */}
        <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Live Throughput
              </span>
              <div className="text-lg font-bold font-mono text-blue-400 mt-0.5">
                {currentMetric.qps.toLocaleString()} RPS
              </div>
            </div>
            <span className="text-[10px] font-mono text-slate-500">Target</span>
          </div>
          <div className="mt-3">
            {renderSparkline(metricsHistory.map((m) => m.qps), '#60a5fa')}
          </div>
        </div>

        {/* Metric 2: Latency Percentiles */}
        <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                p95 / p99 Latency
              </span>
              <div
                className={`text-lg font-bold font-mono mt-0.5 ${
                  currentMetric.p95Latency > 200 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {currentMetric.p95Latency} ms <span className="text-xs text-slate-400 font-normal">({currentMetric.p99Latency}ms p99)</span>
              </div>
            </div>
            <span className={`text-[10px] font-mono font-semibold ${currentMetric.p95Latency > 150 ? 'text-rose-400' : 'text-emerald-400'}`}>
              {currentMetric.p95Latency < 100 ? 'OPTIMAL' : 'DEGRADED'}
            </span>
          </div>
          <div className="mt-3">
            {renderSparkline(
              metricsHistory.map((m) => m.p95Latency),
              currentMetric.p95Latency > 200 ? '#f43f5e' : '#34d399'
            )}
          </div>
        </div>

        {/* Metric 3: Error Rate */}
        <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                5xx Error Rate
              </span>
              <div
                className={`text-lg font-bold font-mono mt-0.5 ${
                  currentMetric.errorRate > 1 ? 'text-rose-400' : 'text-slate-100'
                }`}
              >
                {currentMetric.errorRate}%
              </div>
            </div>
            <span className="text-[10px] font-mono text-slate-500">HTTP 502/504</span>
          </div>
          <div className="mt-3">
            {renderSparkline(
              metricsHistory.map((m) => m.errorRate),
              currentMetric.errorRate > 1 ? '#f43f5e' : '#94a3b8'
            )}
          </div>
        </div>

        {/* Metric 4: Cache Hit Ratio */}
        <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Cache Hit Ratio
              </span>
              <div className="text-lg font-bold font-mono text-amber-400 mt-0.5">
                {currentMetric.cacheHitRatio}%
              </div>
            </div>
            <span className="text-[10px] font-mono text-slate-500">L1+L2</span>
          </div>
          <div className="mt-3">
            {renderSparkline(metricsHistory.map((m) => m.cacheHitRatio), '#fbbf24', 2, 0, 100)}
          </div>
        </div>
      </div>
    </div>
  );
};
