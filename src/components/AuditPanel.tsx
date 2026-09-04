import React, { useState } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  Zap,
  Lock,
  CheckCircle2,
  Send,
  MessageSquare,
  Sparkles,
  RefreshCw,
  Cpu,
} from 'lucide-react';
import { AuditReport, TopologyNode, TopologyConnection } from '../types';

interface AuditPanelProps {
  auditReport: AuditReport | null;
  isAuditing: boolean;
  onTriggerAudit: () => void;
  nodes: TopologyNode[];
  connections: TopologyConnection[];
}

export const AuditPanel: React.FC<AuditPanelProps> = ({
  auditReport,
  isAuditing,
  onTriggerAudit,
  nodes,
  connections,
}) => {
  const [expertQuestion, setExpertQuestion] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [chatHistory, setChatHistory] = useState<Array<{ role: 'user' | 'architect'; text: string }>>([
    {
      role: 'architect',
      text: "Hello! I am your AI Principal Distributed Systems Architect. Ask me anything regarding your system's data partitioning, Raft/Paxos consensus, CQRS/Event Sourcing, idempotency keys, or cross-region replication strategies.",
    },
  ]);

  const presetQuestions = [
    'How do I eliminate the database write bottleneck during 100k QPS surges?',
    'What is the optimal caching strategy to prevent cache stampedes under high concurrency?',
    'How should we structure Saga compensations for multi-service distributed transactions?',
    'Which CAP/PACELC trade-offs apply to our current vector & relational hybrid tier?',
  ];

  const handleAskExpert = async (questionText: string) => {
    if (!questionText.trim() || isAsking) return;

    const userMsg = questionText.trim();
    setChatHistory((prev) => [...prev, { role: 'user', text: userMsg }]);
    setExpertQuestion('');
    setIsAsking(true);

    try {
      const response = await fetch('/api/architect/ask-expert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: userMsg,
          contextNodes: nodes,
          contextConnections: connections,
        }),
      });

      const data = await response.json();
      if (data.success && data.answer) {
        setChatHistory((prev) => [...prev, { role: 'architect', text: data.answer }]);
      } else {
        setChatHistory((prev) => [
          ...prev,
          {
            role: 'architect',
            text: 'Unable to reach the Gemini advisory model. Fallback recommendation: Implement an asynchronous Kafka event partition buffer and connection pooling with PgBouncer.',
          },
        ]);
      }
    } catch {
      setChatHistory((prev) => [
        ...prev,
        {
          role: 'architect',
          text: 'Architectural consultation service encountered a network error. Ensure server is active on port 3000.',
        },
      ]);
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col gap-6 shadow-xl">
      {/* Audit Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-200 tracking-wide uppercase flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-400" />
              Gemini AI Architectural Auditor &amp; Consultation
            </h2>
            {auditReport && (
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800">
                Score: {auditReport.overallScore}/100
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Automated deep architectural verification of Single Points of Failure, CAP partition hazards, and security perimeters.
          </p>
        </div>

        <button
          onClick={onTriggerAudit}
          disabled={isAuditing}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-4 py-2 rounded-lg transition shadow-md shadow-blue-600/20 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isAuditing ? 'animate-spin' : ''}`} />
          {isAuditing ? 'Running Server-Side Audit...' : 'Re-run Architectural Audit'}
        </button>
      </div>

      {/* Audit Findings Grid */}
      {auditReport ? (
        <div className="space-y-4">
          {/* Executive Summary & Classification */}
          {auditReport.summary && (
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-blue-400 flex-shrink-0 mt-0.5" />
              <div>
                <span className="text-xs font-bold text-blue-400 uppercase tracking-wider block">
                  Executive Assessment &amp; {auditReport.capCategory || 'CAP Analysis'}
                </span>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">{auditReport.summary}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {/* 1. SPOF */}
            <div className="bg-slate-950 p-4 rounded-xl border border-red-900/40">
              <div className="flex items-center gap-2 font-bold text-red-400 mb-2">
                <AlertTriangle className="w-4 h-4 text-red-400" />
                Single Points of Failure (SPOFs)
              </div>
              <ul className="space-y-2 text-slate-300">
                {auditReport.spof.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-red-400 font-bold">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* 2. Bottlenecks */}
            <div className="bg-slate-950 p-4 rounded-xl border border-amber-900/40">
              <div className="flex items-center gap-2 font-bold text-amber-400 mb-2">
                <Zap className="w-4 h-4 text-amber-400" />
                Hotspot Throughput Bottlenecks
              </div>
              <ul className="space-y-2 text-slate-300">
                {auditReport.bottlenecks.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-amber-400 font-bold">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* 3. Partition Risks */}
            <div className="bg-slate-950 p-4 rounded-xl border border-purple-900/40">
              <div className="flex items-center gap-2 font-bold text-purple-400 mb-2">
                <Cpu className="w-4 h-4 text-purple-400" />
                CAP / PACELC Partition &amp; Consistency Risks
              </div>
              <ul className="space-y-2 text-slate-300">
                {auditReport.partitionRisks.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-purple-400 font-bold">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* 4. Security Boundaries */}
            <div className="bg-slate-950 p-4 rounded-xl border border-blue-900/40">
              <div className="flex items-center gap-2 font-bold text-blue-400 mb-2">
                <Lock className="w-4 h-4 text-blue-400" />
                Security Boundaries &amp; Ingress Defense
              </div>
              <ul className="space-y-2 text-slate-300">
                {auditReport.securityBoundaries.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-blue-400 font-bold">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Actionable Engineering Recommendations */}
          <div className="bg-slate-950 p-4 rounded-xl border border-emerald-900/40">
            <div className="flex items-center gap-2 font-bold text-emerald-400 mb-2.5 text-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              Prioritized Production Engineering Recommendations
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {auditReport.recommendations.map((rec, idx) => (
                <div
                  key={idx}
                  className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800 flex items-start gap-2 text-slate-200"
                >
                  <span className="font-mono font-bold text-emerald-400 text-[11px]">{idx + 1}.</span>
                  <span>{rec}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-slate-950 p-8 rounded-xl border border-slate-800 text-center space-y-3">
          <ShieldCheck className="w-10 h-10 text-blue-500/50 mx-auto" />
          <h3 className="font-bold text-slate-200 text-sm">No Audit Generated Yet</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Click "Re-run Architectural Audit" to invoke server-side Gemini 2.5 Flash / Gemini 3.1 Flash Lite models to inspect your topology.
          </p>
          <button
            onClick={onTriggerAudit}
            disabled={isAuditing}
            className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-4 py-2 rounded-lg transition"
          >
            {isAuditing ? 'Auditing...' : 'Start Architectural Audit'}
          </button>
        </div>
      )}

      {/* AI Principal Architect Consultation Chat */}
      <div className="bg-slate-950 rounded-xl border border-slate-800 p-4 space-y-3">
        <div className="flex items-center gap-2 border-b border-slate-800 pb-2.5">
          <MessageSquare className="w-4 h-4 text-blue-400" />
          <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
            Consult Principal Architect AI
          </h3>
        </div>

        {/* Preset Prompt Badges */}
        <div className="flex flex-wrap gap-1.5">
          {presetQuestions.map((q, idx) => (
            <button
              key={idx}
              onClick={() => handleAskExpert(q)}
              className="text-[11px] bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-md px-2.5 py-1 text-left transition"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Chat History Box */}
        <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-3 max-h-80 overflow-y-auto space-y-3 text-xs">
          {chatHistory.map((msg, idx) => (
            <div
              key={idx}
              className={`p-3 rounded-lg ${
                msg.role === 'user'
                  ? 'bg-blue-950/40 border border-blue-800/50 text-blue-100 ml-8'
                  : 'bg-slate-950 border border-slate-800/80 text-slate-200 mr-8'
              }`}
            >
              <div className="flex items-center gap-1.5 font-bold text-[10px] uppercase tracking-wider mb-1 text-slate-400">
                {msg.role === 'user' ? 'You' : 'Principal Architect AI'}
              </div>
              <div className="whitespace-pre-wrap leading-relaxed">{msg.text}</div>
            </div>
          ))}
          {isAsking && (
            <div className="bg-slate-950 border border-slate-800/80 text-slate-400 p-3 rounded-lg mr-8 text-xs flex items-center gap-2">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-400" />
              Principal Architect is formulating system analysis...
            </div>
          )}
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAskExpert(expertQuestion);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            placeholder="Ask about sharding schemes, 2PC vs Saga, Kafka partition sizing, Raft quorums..."
            value={expertQuestion}
            onChange={(e) => setExpertQuestion(e.target.value)}
            className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={isAsking || !expertQuestion.trim()}
            className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-4 py-2 rounded-lg transition flex items-center gap-1.5 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            Ask
          </button>
        </form>
      </div>
    </div>
  );
};
