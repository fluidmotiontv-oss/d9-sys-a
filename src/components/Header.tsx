import React from 'react';
import { Layers, ShieldCheck, Cpu, Play, Zap, HelpCircle, Bell, BellOff, Sliders } from 'lucide-react';
import { Blueprint } from '../types';
import { BLUEPRINTS } from '../data/blueprints';

interface HeaderProps {
  activeBlueprint: Blueprint;
  onSelectBlueprint: (bpKey: string) => void;
  activeTab: 'canvas' | 'simulator' | 'audit' | 'code' | 'capacity';
  setActiveTab: (tab: 'canvas' | 'simulator' | 'audit' | 'code' | 'capacity') => void;
  chaosActive: boolean;
  onToggleChaos: () => void;
  onTriggerAudit: () => void;
  isAuditing: boolean;
  alertCount: number;
  mutedCount: number;
  onOpenAlertSettings: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeBlueprint,
  onSelectBlueprint,
  activeTab,
  setActiveTab,
  chaosActive,
  onToggleChaos,
  onTriggerAudit,
  isAuditing,
  alertCount,
  mutedCount,
  onOpenAlertSettings,
}) => {
  return (
    <header className="bg-slate-900/90 backdrop-blur border-b border-slate-800 sticky top-0 z-40 px-4 py-3">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Brand & Identity */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center shadow-lg shadow-blue-500/20 border border-blue-400/30">
            <Cpu className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-slate-100 tracking-tight">
                AI System Architect &amp; Software Studio
              </h1>
              <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">
                v2.4 Enterprise
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Visual Topology Engine • M/M/1 Queuing Simulator • Production Code &amp; Gemini Audit
            </p>
          </div>
        </div>

        {/* Blueprint Selector & Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Blueprint Dropdown */}
          <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs">
            <Layers className="w-3.5 h-3.5 text-blue-400 mr-2" />
            <span className="text-slate-400 mr-2 font-medium">Blueprint:</span>
            <select
              value={activeBlueprint.id}
              onChange={(e) => onSelectBlueprint(e.target.value)}
              className="bg-transparent text-slate-200 font-semibold focus:outline-none cursor-pointer text-xs"
            >
              {Object.entries(BLUEPRINTS).map(([key, bp]) => (
                <option key={key} value={key} className="bg-slate-900 text-slate-100">
                  {bp.name}
                </option>
              ))}
            </select>
          </div>

          {/* Alert Center Trigger */}
          <button
            onClick={onOpenAlertSettings}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
              alertCount > 0
                ? 'bg-amber-950/80 text-amber-300 border-amber-500/50 shadow-sm'
                : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
            }`}
            title="Configure Alert Thresholds & Category Muting"
          >
            {mutedCount > 0 ? (
              <BellOff className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <Bell className={`w-3.5 h-3.5 ${alertCount > 0 ? 'text-amber-400 animate-bounce' : 'text-slate-400'}`} />
            )}
            <span>Alerts</span>
            {alertCount > 0 && (
              <span className="bg-amber-500 text-slate-950 text-[10px] font-bold px-1.5 py-0.2 rounded-full font-mono">
                {alertCount}
              </span>
            )}
            {mutedCount > 0 && alertCount === 0 && (
              <span className="text-[10px] text-slate-500 font-mono">({mutedCount} muted)</span>
            )}
          </button>

          {/* Quick Chaos Toggle */}
          <button
            onClick={onToggleChaos}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition border ${
              chaosActive
                ? 'bg-rose-600/90 text-white border-rose-500 animate-pulse shadow-lg shadow-rose-900/30'
                : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700 hover:text-rose-400'
            }`}
            title="Inject chaos faults into distributed queues"
          >
            <Zap className={`w-3.5 h-3.5 ${chaosActive ? 'text-white' : 'text-rose-400'}`} />
            {chaosActive ? 'Chaos Active' : 'Inject Fault'}
          </button>

          {/* AI Audit Quick Trigger */}
          <button
            onClick={onTriggerAudit}
            disabled={isAuditing}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition shadow-md shadow-blue-600/20 disabled:opacity-50"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {isAuditing ? 'Auditing System...' : 'AI Audit'}
          </button>
        </div>
      </div>

      {/* Main Navigation Tabs */}
      <div className="max-w-7xl mx-auto mt-3 flex border-t border-slate-800/80 pt-2 gap-1 overflow-x-auto text-xs">
        <button
          onClick={() => setActiveTab('canvas')}
          className={`px-3 py-1.5 rounded-md font-semibold transition whitespace-nowrap ${
            activeTab === 'canvas'
              ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30 shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
          }`}
        >
          Visual Topology Canvas
        </button>
        <button
          onClick={() => setActiveTab('simulator')}
          className={`px-3 py-1.5 rounded-md font-semibold transition whitespace-nowrap ${
            activeTab === 'simulator'
              ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30 shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
          }`}
        >
          Load &amp; Chaos Simulator
        </button>
        <button
          onClick={() => setActiveTab('audit')}
          className={`px-3 py-1.5 rounded-md font-semibold transition whitespace-nowrap ${
            activeTab === 'audit'
              ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30 shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
          }`}
        >
          Gemini AI Architectural Auditor
        </button>
        <button
          onClick={() => setActiveTab('code')}
          className={`px-3 py-1.5 rounded-md font-semibold transition whitespace-nowrap ${
            activeTab === 'code'
              ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30 shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
          }`}
        >
          Production Code &amp; Schemas
        </button>
        <button
          onClick={() => setActiveTab('capacity')}
          className={`px-3 py-1.5 rounded-md font-semibold transition whitespace-nowrap ${
            activeTab === 'capacity'
              ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30 shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
          }`}
        >
          CAP &amp; Capacity Calculator
        </button>
      </div>
    </header>
  );
};
