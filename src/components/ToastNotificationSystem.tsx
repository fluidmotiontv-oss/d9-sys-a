import React, { useState } from 'react';
import {
  Bell,
  BellOff,
  AlertTriangle,
  AlertOctagon,
  Flame,
  Zap,
  Layers,
  X,
  Sliders,
  CheckCircle2,
  Clock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ToastAlert, AlertCategory, AlertThresholds } from '../types';

interface ToastNotificationSystemProps {
  alerts: ToastAlert[];
  onDismissAlert: (id: string) => void;
  onClearAllAlerts: () => void;
  mutedCategories: Record<AlertCategory, boolean>;
  onToggleMuteCategory: (category: AlertCategory) => void;
  thresholds: AlertThresholds;
  onUpdateThresholds: (thresholds: AlertThresholds) => void;
  isSettingsOpen: boolean;
  setIsSettingsOpen: (open: boolean) => void;
  onTriggerTestAlert?: () => void;
}

const CATEGORY_META: Record<
  AlertCategory,
  { label: string; icon: any; defaultSeverity: string; color: string; desc: string }
> = {
  high_latency: {
    label: 'High Latency',
    icon: Clock,
    defaultSeverity: 'warning',
    color: 'text-amber-400 border-amber-500/40 bg-amber-950/80',
    desc: 'Triggers when p95 response latency exceeds threshold',
  },
  high_error_rate: {
    label: '5xx Error Surge',
    icon: AlertOctagon,
    defaultSeverity: 'critical',
    color: 'text-rose-400 border-rose-500/40 bg-rose-950/80',
    desc: 'Triggers when HTTP 5xx error percentage exceeds limit',
  },
  low_cache_hit: {
    label: 'Cache Hit Degradation',
    icon: Layers,
    defaultSeverity: 'warning',
    color: 'text-yellow-400 border-yellow-500/40 bg-yellow-950/80',
    desc: 'Triggers when Redis cache hit ratio drops below minimum',
  },
  queue_saturation: {
    label: 'Queue Saturation',
    icon: Zap,
    defaultSeverity: 'warning',
    color: 'text-purple-400 border-purple-500/40 bg-purple-950/80',
    desc: 'Triggers when message queue backlog depth spikes',
  },
  chaos_fault: {
    label: 'Chaos Fault Injected',
    icon: Flame,
    defaultSeverity: 'critical',
    color: 'text-red-400 border-red-500/40 bg-red-950/80',
    desc: 'Notifies when active fault injection destabilizes services',
  },
};

export const ToastNotificationSystem: React.FC<ToastNotificationSystemProps> = ({
  alerts,
  onDismissAlert,
  onClearAllAlerts,
  mutedCategories,
  onToggleMuteCategory,
  thresholds,
  onUpdateThresholds,
  isSettingsOpen,
  setIsSettingsOpen,
  onTriggerTestAlert,
}) => {
  const [activeTab, setActiveTab] = useState<'mutes' | 'thresholds' | 'history'>('mutes');

  const activeMutedCount = Object.values(mutedCategories).filter(Boolean).length;

  return (
    <>
      {/* Toast Alert Stack (Top-Right Floating) */}
      <div className="fixed top-18 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none">
        {alerts.slice(-4).map((alert) => {
          const meta = CATEGORY_META[alert.category] || CATEGORY_META.high_latency;
          const Icon = meta.icon;
          const isCritical = alert.severity === 'critical';

          return (
            <div
              key={alert.id}
              className={`pointer-events-auto rounded-xl border p-3.5 shadow-2xl backdrop-blur-md transition-all transform animate-in slide-in-from-top-4 duration-200 ${
                isCritical
                  ? 'bg-rose-950/95 border-rose-500/60 text-slate-100 shadow-rose-950/50'
                  : 'bg-slate-900/95 border-slate-700 text-slate-100 shadow-slate-950/50'
              }`}
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5 ${
                      isCritical ? 'bg-rose-500/20 text-rose-400' : 'bg-amber-500/20 text-amber-400'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold tracking-tight text-slate-100">
                        {alert.title}
                      </span>
                      <span
                        className={`text-[9px] font-mono font-bold uppercase px-1.5 py-0.2 rounded border ${
                          isCritical
                            ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                            : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                        }`}
                      >
                        {alert.severity}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-300 leading-tight">{alert.message}</p>

                    {alert.metricValue && (
                      <div className="text-[10px] font-mono font-bold text-slate-400 bg-slate-950/60 px-2 py-0.5 rounded border border-slate-800 inline-block">
                        Metric: <span className="text-blue-400">{alert.metricValue}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Dismiss Button */}
                <button
                  onClick={() => onDismissAlert(alert.id)}
                  className="text-slate-400 hover:text-slate-200 p-1 rounded-md hover:bg-slate-800 transition"
                  title="Dismiss alert"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Inline Action Bar */}
              <div className="mt-2.5 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[10px]">
                <span className="text-slate-500 font-mono">{alert.timestamp}</span>

                <button
                  onClick={() => {
                    onToggleMuteCategory(alert.category);
                    onDismissAlert(alert.id);
                  }}
                  className="text-slate-400 hover:text-amber-400 font-semibold flex items-center gap-1 transition"
                  title="Mute future alerts in this category"
                >
                  <BellOff className="w-3 h-3" />
                  Mute {meta.label}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Alert Settings & Category Mute Modal */}
      {isSettingsOpen && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl max-w-lg w-full p-5 shadow-2xl space-y-4 text-xs">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-blue-600/20 text-blue-400 flex items-center justify-center border border-blue-500/30">
                  <Sliders className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-100 text-sm">
                    Alert &amp; Threshold Notification Center
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Configure alert triggering thresholds and mute specific alert categories.
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsSettingsOpen(false)}
                className="text-slate-400 hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="flex border-b border-slate-800 gap-4 text-xs">
              <button
                onClick={() => setActiveTab('mutes')}
                className={`pb-2 font-bold uppercase tracking-wider transition ${
                  activeTab === 'mutes'
                    ? 'text-blue-400 border-b-2 border-blue-400'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                Category Mutes ({activeMutedCount} Muted)
              </button>
              <button
                onClick={() => setActiveTab('thresholds')}
                className={`pb-2 font-bold uppercase tracking-wider transition ${
                  activeTab === 'thresholds'
                    ? 'text-blue-400 border-b-2 border-blue-400'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                Threshold Limits
              </button>
            </div>

            {/* TAB 1: Mute Categories */}
            {activeTab === 'mutes' && (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {(Object.keys(CATEGORY_META) as AlertCategory[]).map((cat) => {
                  const meta = CATEGORY_META[cat];
                  const Icon = meta.icon;
                  const isMuted = mutedCategories[cat];

                  return (
                    <div
                      key={cat}
                      className={`p-3 rounded-lg border flex items-center justify-between transition ${
                        isMuted
                          ? 'bg-slate-950/60 border-slate-800 opacity-60'
                          : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                            isMuted ? 'bg-slate-800 text-slate-500' : 'bg-blue-600/20 text-blue-400'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-200">{meta.label}</span>
                            {isMuted && (
                              <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30 uppercase">
                                Muted
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-400">{meta.desc}</p>
                        </div>
                      </div>

                      <button
                        onClick={() => onToggleMuteCategory(cat)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition border ${
                          isMuted
                            ? 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                            : 'bg-blue-600 hover:bg-blue-500 text-white border-blue-500'
                        }`}
                      >
                        {isMuted ? (
                          <>
                            <Bell className="w-3 h-3 text-slate-400" />
                            Unmute
                          </>
                        ) : (
                          <>
                            <BellOff className="w-3 h-3" />
                            Mute
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* TAB 2: Threshold Limit Tuning */}
            {activeTab === 'thresholds' && (
              <div className="space-y-4">
                {/* Max Latency */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-slate-300 font-medium">Max p95 Latency Alert Limit:</span>
                    <span className="font-mono text-amber-400 font-bold">
                      {thresholds.maxLatencyMs} ms
                    </span>
                  </div>
                  <input
                    type="range"
                    min="50"
                    max="500"
                    step="10"
                    value={thresholds.maxLatencyMs}
                    onChange={(e) =>
                      onUpdateThresholds({
                        ...thresholds,
                        maxLatencyMs: Number(e.target.value),
                      })
                    }
                    className="w-full accent-amber-500 bg-slate-800 rounded h-1.5 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500 font-mono mt-0.5">
                    <span>50 ms (Strict)</span>
                    <span>150 ms (Standard)</span>
                    <span>500 ms (Lenient)</span>
                  </div>
                </div>

                {/* Max Error Rate */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-slate-300 font-medium">Max 5xx Error Rate Limit:</span>
                    <span className="font-mono text-rose-400 font-bold">
                      {thresholds.maxErrorRate}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="10.0"
                    step="0.1"
                    value={thresholds.maxErrorRate}
                    onChange={(e) =>
                      onUpdateThresholds({
                        ...thresholds,
                        maxErrorRate: Number(e.target.value),
                      })
                    }
                    className="w-full accent-rose-500 bg-slate-800 rounded h-1.5 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500 font-mono mt-0.5">
                    <span>0.1% (Zero Tolerance)</span>
                    <span>1.0% (SRE Normal)</span>
                    <span>10.0% (Relaxed)</span>
                  </div>
                </div>

                {/* Min Cache Hit Ratio */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-slate-300 font-medium">Min Cache Hit Ratio:</span>
                    <span className="font-mono text-yellow-400 font-bold">
                      {thresholds.minCacheHitRatio}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="20"
                    max="90"
                    step="5"
                    value={thresholds.minCacheHitRatio}
                    onChange={(e) =>
                      onUpdateThresholds({
                        ...thresholds,
                        minCacheHitRatio: Number(e.target.value),
                      })
                    }
                    className="w-full accent-yellow-500 bg-slate-800 rounded h-1.5 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500 font-mono mt-0.5">
                    <span>20% (Low)</span>
                    <span>70% (Standard)</span>
                    <span>90% (High Hit)</span>
                  </div>
                </div>
              </div>
            )}

            {/* Modal Footer Controls */}
            <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {onTriggerTestAlert && (
                  <button
                    onClick={onTriggerTestAlert}
                    className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs border border-slate-700"
                  >
                    Trigger Test Toast
                  </button>
                )}

                <button
                  onClick={onClearAllAlerts}
                  className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-rose-400 font-semibold text-xs border border-slate-700"
                >
                  Clear All Alerts
                </button>
              </div>

              <button
                onClick={() => setIsSettingsOpen(false)}
                className="px-4 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-sm"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
