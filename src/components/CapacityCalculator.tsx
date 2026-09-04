import React, { useState, useEffect } from 'react';
import { Calculator, HardDrive, Cpu, Radio, Shield, Zap, Info, Server } from 'lucide-react';
import { CapacityMetrics } from '../types';

export const CapacityCalculator: React.FC = () => {
  const [dau, setDau] = useState<number>(2500000);
  const [opsPerUser, setOpsPerUser] = useState<number>(40);
  const [readWriteRatio, setReadWriteRatio] = useState<number>(9); // 9:1 Read to Write
  const [payloadSizeKb, setPayloadSizeKb] = useState<number>(3.5);
  const [retentionMonths, setRetentionMonths] = useState<number>(24);
  const [peakMultiplier, setPeakMultiplier] = useState<number>(3.2);
  const [slaTarget, setSlaTarget] = useState<'99.9' | '99.99' | '99.999'>('99.99');

  const [metrics, setMetrics] = useState<CapacityMetrics | null>(null);

  // Calculate capacity locally & seamlessly
  const calculateMetrics = () => {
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

    const redisRamGb = Math.max(1, Math.ceil(dailyIngestionGb * 0.2 * 1.3)); // 80/20 rule + 30% overhead
    const ingressMbps = Math.ceil((peakWriteQps * payloadSizeKb * 8) / 1024);
    const egressMbps = Math.ceil((peakReadQps * payloadSizeKb * 8) / 1024);
    const totalBandwidthMbps = ingressMbps + egressMbps;

    setMetrics({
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
    });
  };

  useEffect(() => {
    calculateMetrics();
  }, [dau, opsPerUser, readWriteRatio, payloadSizeKb, retentionMonths, peakMultiplier]);

  const slaDowntimeTable = {
    '99.9': { yearly: '8.77 hours', monthly: '43.8 minutes', daily: '1.44 minutes' },
    '99.99': { yearly: '52.6 minutes', monthly: '4.38 minutes', daily: '8.64 seconds' },
    '99.999': { yearly: '5.26 minutes', monthly: '26.3 seconds', daily: '864 ms' },
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col gap-6 shadow-xl">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-sm font-bold text-slate-200 tracking-wide uppercase flex items-center gap-2">
            <Calculator className="w-4 h-4 text-blue-400" />
            Distributed System Capacity &amp; PACELC Planner
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Deterministic capacity modeling, RAM cache sizing (80/20 Pareto rule), bandwidth estimation, and SLA uptime margins.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-6">
        {/* Left: Input Sliders & Parameters (5 Cols) */}
        <div className="col-span-12 lg:col-span-5 bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-4 text-xs">
          <h3 className="font-bold text-slate-300 uppercase tracking-wider text-[11px] border-b border-slate-800 pb-2">
            Traffic &amp; Data Sizing Parameters
          </h3>

          {/* DAU */}
          <div>
            <div className="flex justify-between mb-1">
              <span className="text-slate-400">Daily Active Users (DAU):</span>
              <span className="font-mono text-blue-400 font-bold">{dau.toLocaleString()}</span>
            </div>
            <input
              type="range"
              min="50000"
              max="25000000"
              step="50000"
              value={dau}
              onChange={(e) => setDau(Number(e.target.value))}
              className="w-full accent-blue-500 bg-slate-800 rounded h-1.5 cursor-pointer"
            />
          </div>

          {/* Ops Per User */}
          <div>
            <div className="flex justify-between mb-1">
              <span className="text-slate-400">Operations / User / Day:</span>
              <span className="font-mono text-slate-200 font-bold">{opsPerUser} ops</span>
            </div>
            <input
              type="range"
              min="5"
              max="200"
              step="5"
              value={opsPerUser}
              onChange={(e) => setOpsPerUser(Number(e.target.value))}
              className="w-full accent-blue-500 bg-slate-800 rounded h-1.5 cursor-pointer"
            />
          </div>

          {/* Read : Write Ratio */}
          <div>
            <div className="flex justify-between mb-1">
              <span className="text-slate-400">Read : Write Ratio:</span>
              <span className="font-mono text-emerald-400 font-bold">{readWriteRatio} : 1</span>
            </div>
            <input
              type="range"
              min="1"
              max="50"
              step="1"
              value={readWriteRatio}
              onChange={(e) => setReadWriteRatio(Number(e.target.value))}
              className="w-full accent-emerald-500 bg-slate-800 rounded h-1.5 cursor-pointer"
            />
          </div>

          {/* Payload Size */}
          <div>
            <div className="flex justify-between mb-1">
              <span className="text-slate-400">Avg Transaction Payload:</span>
              <span className="font-mono text-amber-400 font-bold">{payloadSizeKb} KB</span>
            </div>
            <input
              type="range"
              min="0.5"
              max="50"
              step="0.5"
              value={payloadSizeKb}
              onChange={(e) => setPayloadSizeKb(Number(e.target.value))}
              className="w-full accent-amber-500 bg-slate-800 rounded h-1.5 cursor-pointer"
            />
          </div>

          {/* Data Retention Horizon */}
          <div>
            <div className="flex justify-between mb-1">
              <span className="text-slate-400">Data Retention Horizon:</span>
              <span className="font-mono text-purple-400 font-bold">{retentionMonths} Months</span>
            </div>
            <input
              type="range"
              min="3"
              max="60"
              step="3"
              value={retentionMonths}
              onChange={(e) => setRetentionMonths(Number(e.target.value))}
              className="w-full accent-purple-500 bg-slate-800 rounded h-1.5 cursor-pointer"
            />
          </div>

          {/* SLA Target Selection */}
          <div className="pt-2 border-t border-slate-800">
            <span className="block text-slate-400 font-medium mb-1.5">Target SLA Availability:</span>
            <div className="grid grid-cols-3 gap-2">
              {(['99.9', '99.99', '99.999'] as const).map((sla) => (
                <button
                  key={sla}
                  onClick={() => setSlaTarget(sla)}
                  className={`py-1.5 rounded text-xs font-mono font-bold transition border ${
                    slaTarget === sla
                      ? 'bg-blue-600/30 text-blue-400 border-blue-500/50'
                      : 'bg-slate-900 text-slate-400 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {sla}%
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Calculated Metrics Cards (7 Cols) */}
        <div className="col-span-12 lg:col-span-7 flex flex-col gap-4">
          {metrics && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {/* Card 1: Peak QPS */}
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col justify-between">
                <div className="flex items-center gap-2 text-slate-400 uppercase font-bold text-[10px]">
                  <Zap className="w-3.5 h-3.5 text-blue-400" />
                  Peak Ingress Throughput
                </div>
                <div className="mt-2">
                  <div className="text-xl font-bold font-mono text-blue-400">
                    {metrics.peakQps.toLocaleString()} QPS
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Avg: {metrics.avgQps.toLocaleString()} QPS • Write: {metrics.peakWriteQps.toLocaleString()} QPS
                  </p>
                </div>
              </div>

              {/* Card 2: Yearly Storage */}
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col justify-between">
                <div className="flex items-center gap-2 text-slate-400 uppercase font-bold text-[10px]">
                  <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
                  Storage Growth Projection
                </div>
                <div className="mt-2">
                  <div className="text-xl font-bold font-mono text-emerald-400">
                    {metrics.yearlyStorageTb} TB / Year
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Daily Ingestion: {metrics.dailyIngestionGb} GB/day
                  </p>
                </div>
              </div>

              {/* Card 3: Redis RAM */}
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col justify-between">
                <div className="flex items-center gap-2 text-slate-400 uppercase font-bold text-[10px]">
                  <Cpu className="w-3.5 h-3.5 text-purple-400" />
                  Redis Working Set RAM (80/20)
                </div>
                <div className="mt-2">
                  <div className="text-xl font-bold font-mono text-purple-400">
                    {metrics.redisRamGb} GB RAM
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Sized for 20% active hot-keys + 30% replication overhead
                  </p>
                </div>
              </div>

              {/* Card 4: Bandwidth */}
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col justify-between">
                <div className="flex items-center gap-2 text-slate-400 uppercase font-bold text-[10px]">
                  <Radio className="w-3.5 h-3.5 text-amber-400" />
                  Estimated Network Bandwidth
                </div>
                <div className="mt-2">
                  <div className="text-xl font-bold font-mono text-amber-400">
                    {metrics.totalBandwidthMbps > 1000
                      ? `${(metrics.totalBandwidthMbps / 1000).toFixed(2)} Gbps`
                      : `${metrics.totalBandwidthMbps} Mbps`}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Ingress: {metrics.ingressMbps} Mbps • Egress: {metrics.egressMbps} Mbps
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* SLA Downtime Allowance Matrix */}
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 text-xs space-y-2">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <span className="font-bold text-slate-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-blue-400" />
                SLA {slaTarget}% Maximum Permissible Downtime
              </span>
              <span className="font-mono text-emerald-400 font-bold">{slaTarget}% Tier</span>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-1 text-slate-300 font-mono">
              <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                <span className="block text-[10px] text-slate-500 uppercase">Max / Year</span>
                <span className="font-bold text-slate-100">{slaDowntimeTable[slaTarget].yearly}</span>
              </div>
              <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                <span className="block text-[10px] text-slate-500 uppercase">Max / Month</span>
                <span className="font-bold text-slate-100">{slaDowntimeTable[slaTarget].monthly}</span>
              </div>
              <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                <span className="block text-[10px] text-slate-500 uppercase">Max / Day</span>
                <span className="font-bold text-slate-100">{slaDowntimeTable[slaTarget].daily}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
