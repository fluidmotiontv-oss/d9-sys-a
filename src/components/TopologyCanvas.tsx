import React, { useState, useRef } from 'react';
import {
  Plus,
  Trash2,
  Edit3,
  Link as LinkIcon,
  Maximize2,
  RotateCcw,
  Server,
  Database,
  Layers,
  Cpu,
  Shield,
  Activity,
  Zap,
  Globe,
  HardDrive,
  Radio,
  FileCode,
} from 'lucide-react';
import { TopologyNode, TopologyConnection, NodeType, ProtocolType, Blueprint } from '../types';

interface TopologyCanvasProps {
  nodes: TopologyNode[];
  connections: TopologyConnection[];
  onUpdateNodes: (nodes: TopologyNode[]) => void;
  onUpdateConnections: (connections: TopologyConnection[]) => void;
  activeBlueprint: Blueprint;
  chaosActive: boolean;
}

const NODE_TYPE_CONFIG: Record<NodeType, { color: string; border: string; bg: string; icon: any }> = {
  'Edge/CDN': { color: '#38bdf8', border: 'border-sky-500/40', bg: 'bg-sky-950/40', icon: Globe },
  'Ingress/Gateway': { color: '#818cf8', border: 'border-indigo-500/40', bg: 'bg-indigo-950/40', icon: Shield },
  'Microservices': { color: '#34d399', border: 'border-emerald-500/40', bg: 'bg-emerald-950/40', icon: Server },
  'Caching Tier': { color: '#fbbf24', border: 'border-amber-500/40', bg: 'bg-amber-950/40', icon: Zap },
  'Queues': { color: '#f472b6', border: 'border-pink-500/40', bg: 'bg-pink-950/40', icon: Radio },
  'Relational Database': { color: '#60a5fa', border: 'border-blue-500/40', bg: 'bg-blue-950/40', icon: Database },
  'NoSQL Database': { color: '#a78bfa', border: 'border-violet-500/40', bg: 'bg-violet-950/40', icon: Database },
  'Vector Database': { color: '#2dd4bf', border: 'border-teal-500/40', bg: 'bg-teal-950/40', icon: Layers },
  'AI Inference Engine': { color: '#f87171', border: 'border-red-500/40', bg: 'bg-red-950/40', icon: Cpu },
  'Object Storage': { color: '#94a3b8', border: 'border-slate-500/40', bg: 'bg-slate-950/40', icon: HardDrive },
  'Worker/Cron': { color: '#c084fc', border: 'border-purple-500/40', bg: 'bg-purple-950/40', icon: Activity },
};

const PROTOCOL_OPTIONS: ProtocolType[] = [
  'HTTPS',
  'gRPC',
  'WebSocket',
  'Redis-RESP',
  'Kafka-Event',
  'SQL-Query',
  'Vector-Search',
  'GraphQL',
  'S3-API',
];

export const TopologyCanvas: React.FC<TopologyCanvasProps> = ({
  nodes,
  connections,
  onUpdateNodes,
  onUpdateConnections,
  activeBlueprint,
  chaosActive,
}) => {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [connectingFromId, setConnectingFromId] = useState<string | null>(null);
  const [isAddingNode, setIsAddingNode] = useState(false);

  // New Node Form State
  const [newNodeType, setNewNodeType] = useState<NodeType>('Microservices');
  const [newNodeLabel, setNewNodeLabel] = useState('');
  const [newNodeTech, setNewNodeTech] = useState('');
  const [newNodeQps, setNewNodeQps] = useState(25000);

  // Canvas zoom & pan
  const [zoomLevel, setZoomLevel] = useState(1);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId);

  // Drag handlers
  const handleMouseDownNode = (e: React.MouseEvent, node: TopologyNode) => {
    e.stopPropagation();
    if (connectingFromId) {
      if (connectingFromId !== node.id) {
        // Create new connection
        const newConn: TopologyConnection = {
          id: `c_${Date.now()}`,
          from: connectingFromId,
          to: node.id,
          protocol: 'gRPC',
          bandwidthMbps: 1000,
          latencyMs: 5,
        };
        onUpdateConnections([...connections, newConn]);
      }
      setConnectingFromId(null);
      return;
    }

    setSelectedNodeId(node.id);
    setDraggingNodeId(node.id);

    if (svgRef.current) {
      const rect = svgRef.current.getBoundingClientRect();
      const mouseX = (e.clientX - rect.left) / zoomLevel;
      const mouseY = (e.clientY - rect.top) / zoomLevel;
      setDragOffset({
        x: mouseX - node.x,
        y: mouseY - node.y,
      });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!draggingNodeId || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const mouseX = (e.clientX - rect.left) / zoomLevel;
    const mouseY = (e.clientY - rect.top) / zoomLevel;

    const newX = Math.max(20, Math.min(1100, Math.round(mouseX - dragOffset.x)));
    const newY = Math.max(20, Math.min(500, Math.round(mouseY - dragOffset.y)));

    onUpdateNodes(
      nodes.map((n) => (n.id === draggingNodeId ? { ...n, x: newX, y: newY } : n))
    );
  };

  const handleMouseUp = () => {
    setDraggingNodeId(null);
  };

  // Node editing handlers
  const handleUpdateSelectedNode = (fields: Partial<TopologyNode>) => {
    if (!selectedNodeId) return;
    onUpdateNodes(
      nodes.map((n) => (n.id === selectedNodeId ? { ...n, ...fields } : n))
    );
  };

  const handleDeleteSelectedNode = () => {
    if (!selectedNodeId) return;
    onUpdateNodes(nodes.filter((n) => n.id !== selectedNodeId));
    onUpdateConnections(connections.filter((c) => c.from !== selectedNodeId && c.to !== selectedNodeId));
    setSelectedNodeId(null);
  };

  const handleDeleteConnection = (connId: string) => {
    onUpdateConnections(connections.filter((c) => c.id !== connId));
  };

  const handleAddNodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNodeLabel.trim()) return;

    const newNode: TopologyNode = {
      id: `node_${Date.now()}`,
      type: newNodeType,
      label: newNodeLabel.trim(),
      x: 350 + Math.floor(Math.random() * 80),
      y: 180 + Math.floor(Math.random() * 80),
      qpsCapacity: Number(newNodeQps) || 20000,
      replicas: 3,
      tech: newNodeTech.trim() || 'Distributed Service',
      status: 'healthy',
    };

    onUpdateNodes([...nodes, newNode]);
    setSelectedNodeId(newNode.id);
    setIsAddingNode(false);
    setNewNodeLabel('');
    setNewNodeTech('');
  };

  return (
    <div
      className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col gap-4 shadow-xl"
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    >
      {/* Topology Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-200 tracking-wide uppercase">
              {activeBlueprint.name}
            </h2>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
              {activeBlueprint.capClassification}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            {activeBlueprint.description} • SLA Target: <span className="text-emerald-400 font-mono">{activeBlueprint.slaTarget}</span>
          </p>
        </div>

        {/* Toolbar Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsAddingNode(true)}
            className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Node
          </button>

          <button
            onClick={() => setConnectingFromId(connectingFromId ? null : selectedNodeId || nodes[0]?.id || null)}
            className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border transition ${
              connectingFromId
                ? 'bg-amber-500/20 text-amber-400 border-amber-500/40 animate-pulse'
                : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
            }`}
          >
            <LinkIcon className="w-3.5 h-3.5" />
            {connectingFromId ? 'Click Target Node' : 'Connect Nodes'}
          </button>

          <button
            onClick={() => setZoomLevel((prev) => (prev === 1 ? 1.15 : prev === 1.15 ? 0.9 : 1))}
            className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 hover:text-slate-200"
            title="Toggle Canvas Zoom"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Canvas + Inspector Grid */}
      <div className="grid grid-cols-12 gap-4">
        {/* SVG Interactive Canvas */}
        <div className="col-span-12 lg:col-span-9 bg-slate-950 rounded-xl border border-slate-800/90 relative overflow-hidden min-h-[480px]">
          {/* Subtle Grid Dot Pattern */}
          <div
            className="absolute inset-0 opacity-15 pointer-events-none"
            style={{
              backgroundImage: 'radial-gradient(#60a5fa 1px, transparent 1px)',
              backgroundSize: '24px 24px',
            }}
          />

          {connectingFromId && (
            <div className="absolute top-3 left-3 z-20 bg-amber-500/90 text-slate-950 text-[11px] font-bold px-3 py-1 rounded-full shadow-lg flex items-center gap-1.5 animate-bounce">
              <Zap className="w-3.5 h-3.5" />
              Connection Mode: Select destination node to link with gRPC/HTTP
            </div>
          )}

          {chaosActive && (
            <div className="absolute top-3 right-3 z-20 bg-rose-600/90 text-white text-[11px] font-bold px-3 py-1 rounded-full shadow-lg flex items-center gap-1.5 animate-pulse">
              <Zap className="w-3.5 h-3.5" />
              CHAOS FAULT ACTIVE: Latency jitter + degraded quorum
            </div>
          )}

          <svg
            ref={svgRef}
            className="w-full h-[520px] cursor-crosshair select-none"
            onClick={() => setSelectedNodeId(null)}
          >
            <defs>
              {/* Marker Arrow for Connections */}
              <marker
                id="arrowhead"
                markerWidth="8"
                markerHeight="6"
                refX="7"
                refY="3"
                orient="auto"
              >
                <polygon points="0 0, 8 3, 0 6" fill="#64748b" />
              </marker>
              <marker
                id="arrowhead-active"
                markerWidth="8"
                markerHeight="6"
                refX="7"
                refY="3"
                orient="auto"
              >
                <polygon points="0 0, 8 3, 0 6" fill="#38bdf8" />
              </marker>
            </defs>

            {/* Render Cubic Bézier Connections */}
            {connections.map((conn) => {
              const fromNode = nodes.find((n) => n.id === conn.from);
              const toNode = nodes.find((n) => n.id === conn.to);
              if (!fromNode || !toNode) return null;

              const nodeWidth = 150;
              const nodeHeight = 56;

              const fromX = fromNode.x + nodeWidth / 2;
              const fromY = fromNode.y + nodeHeight / 2;
              const toX = toNode.x + nodeWidth / 2;
              const toY = toNode.y + nodeHeight / 2;

              const dx = toX - fromX;
              const dy = toY - fromY;
              const cx1 = fromX + dx * 0.5;
              const cy1 = fromY;
              const cx2 = fromX + dx * 0.5;
              const cy2 = toY;

              const pathD = `M ${fromX} ${fromY} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${toX} ${toY}`;

              return (
                <g key={conn.id} className="group cursor-pointer">
                  {/* Base Wire */}
                  <path
                    d={pathD}
                    fill="none"
                    stroke="#334155"
                    strokeWidth="2.5"
                    markerEnd="url(#arrowhead)"
                  />
                  {/* Animated Data Stream Flow */}
                  <path
                    d={pathD}
                    fill="none"
                    stroke={chaosActive ? '#f43f5e' : '#38bdf8'}
                    strokeWidth="2"
                    strokeDasharray="6 8"
                    strokeLinecap="round"
                    className="animate-pulse"
                    style={{
                      animationDuration: chaosActive ? '0.4s' : '1.8s',
                    }}
                  />
                  {/* Protocol Label Badge in midpoint */}
                  <g transform={`translate(${(fromX + toX) / 2}, ${(fromY + toY) / 2})`}>
                    <rect
                      x="-38"
                      y="-10"
                      width="76"
                      height="20"
                      rx="4"
                      fill="#0f172a"
                      stroke="#475569"
                      strokeWidth="1"
                    />
                    <text
                      x="0"
                      y="3.5"
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="9"
                      fontWeight="bold"
                      fontFamily="monospace"
                    >
                      {conn.protocol}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* Render Interactive Nodes */}
            {nodes.map((node) => {
              const config = NODE_TYPE_CONFIG[node.type] || NODE_TYPE_CONFIG['Microservices'];
              const isSelected = selectedNodeId === node.id;
              const isConnecting = connectingFromId === node.id;
              const NodeIcon = config.icon;

              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  onMouseDown={(e) => handleMouseDownNode(e, node)}
                  className="cursor-grab active:cursor-grabbing select-none"
                >
                  {/* Node Outer Container */}
                  <rect
                    width="155"
                    height="58"
                    rx="8"
                    fill="#0f172a"
                    stroke={isSelected ? '#38bdf8' : isConnecting ? '#f59e0b' : '#334155'}
                    strokeWidth={isSelected || isConnecting ? 2.5 : 1.5}
                    className="transition-colors drop-shadow-md"
                  />

                  {/* Header Tag Pill */}
                  <rect
                    x="8"
                    y="6"
                    width="139"
                    height="16"
                    rx="3"
                    fill={config.color}
                    fillOpacity="0.15"
                  />
                  <text
                    x="14"
                    y="17"
                    fill={config.color}
                    fontSize="8.5"
                    fontWeight="bold"
                    fontFamily="sans-serif"
                    className="uppercase tracking-wider"
                  >
                    {node.type}
                  </text>

                  {/* Node Title */}
                  <text
                    x="12"
                    y="36"
                    fill="#f8fafc"
                    fontSize="10.5"
                    fontWeight="600"
                    fontFamily="sans-serif"
                  >
                    {node.label.length > 20 ? `${node.label.slice(0, 18)}...` : node.label}
                  </text>

                  {/* Tech Stack Subtitle / Capacity */}
                  <text
                    x="12"
                    y="50"
                    fill="#94a3b8"
                    fontSize="8.5"
                    fontFamily="monospace"
                  >
                    {node.replicas}x • {node.tech.slice(0, 18)}
                  </text>

                  {/* Status Indicator Dot */}
                  <circle
                    cx="142"
                    cy="14"
                    r="3.5"
                    fill={chaosActive && Math.random() > 0.6 ? '#f43f5e' : '#10b981'}
                    className={chaosActive ? 'animate-ping' : ''}
                  />
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Node Inspector / Edit Panel */}
        <div className="col-span-12 lg:col-span-3 bg-slate-950 rounded-xl border border-slate-800 p-3.5 flex flex-col justify-between">
          {selectedNode ? (
            <div className="space-y-3.5 text-xs">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="font-bold text-slate-200 uppercase tracking-wider text-[11px]">
                  Node Inspector
                </span>
                <button
                  onClick={handleDeleteSelectedNode}
                  className="text-slate-500 hover:text-rose-400 transition p-1"
                  title="Delete Node"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div>
                <label className="block text-slate-400 text-[10px] uppercase font-bold mb-1">
                  Node Label
                </label>
                <input
                  type="text"
                  value={selectedNode.label}
                  onChange={(e) => handleUpdateSelectedNode({ label: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-slate-100 font-semibold focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 text-[10px] uppercase font-bold mb-1">
                  Layer Type
                </label>
                <select
                  value={selectedNode.type}
                  onChange={(e) => handleUpdateSelectedNode({ type: e.target.value as NodeType })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-slate-100 font-semibold focus:outline-none focus:border-blue-500"
                >
                  {Object.keys(NODE_TYPE_CONFIG).map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-400 text-[10px] uppercase font-bold mb-1">
                    Replicas
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="64"
                    value={selectedNode.replicas}
                    onChange={(e) => handleUpdateSelectedNode({ replicas: Number(e.target.value) || 1 })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-slate-100 font-mono focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 text-[10px] uppercase font-bold mb-1">
                    Max QPS
                  </label>
                  <input
                    type="number"
                    step="5000"
                    value={selectedNode.qpsCapacity}
                    onChange={(e) => handleUpdateSelectedNode({ qpsCapacity: Number(e.target.value) || 10000 })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-slate-100 font-mono focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-400 text-[10px] uppercase font-bold mb-1">
                  Tech / Engine
                </label>
                <input
                  type="text"
                  value={selectedNode.tech}
                  onChange={(e) => handleUpdateSelectedNode({ tech: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-slate-100 font-mono text-[11px] focus:outline-none focus:border-blue-500"
                />
              </div>

              {/* Connections for this node */}
              <div className="pt-2 border-t border-slate-800">
                <span className="block text-[10px] font-bold text-slate-400 uppercase mb-1.5">
                  Connected Routes
                </span>
                <div className="space-y-1.5 max-h-28 overflow-y-auto">
                  {connections
                    .filter((c) => c.from === selectedNode.id || c.to === selectedNode.id)
                    .map((c) => {
                      const otherNode = nodes.find((n) => n.id === (c.from === selectedNode.id ? c.to : c.from));
                      return (
                        <div
                          key={c.id}
                          className="flex items-center justify-between bg-slate-900 px-2 py-1 rounded text-[10px] border border-slate-800"
                        >
                          <span className="text-slate-300 font-mono">
                            {c.from === selectedNode.id ? '->' : '<-'} {otherNode?.label || 'Node'} ({c.protocol})
                          </span>
                          <button
                            onClick={() => handleDeleteConnection(c.id)}
                            className="text-slate-500 hover:text-rose-400"
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center text-center py-16 text-slate-500 text-xs">
              <Layers className="w-8 h-8 text-slate-700 mb-2" />
              <p className="font-semibold text-slate-400">No Node Selected</p>
              <p className="text-[11px] text-slate-600 mt-1">
                Click any component node on the canvas to inspect its capacity, replicas, and routing parameters.
              </p>
            </div>
          )}

          <div className="mt-3 pt-3 border-t border-slate-800 text-[10px] text-slate-500 flex justify-between">
            <span>Nodes: {nodes.length}</span>
            <span>Connections: {connections.length}</span>
          </div>
        </div>
      </div>

      {/* Modal: Add Node */}
      {isAddingNode && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-bold text-slate-100 text-sm flex items-center gap-2">
                <Plus className="w-4 h-4 text-blue-400" />
                Add Distributed Component
              </h3>
              <button
                onClick={() => setIsAddingNode(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddNodeSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Layer Type</label>
                <select
                  value={newNodeType}
                  onChange={(e) => setNewNodeType(e.target.value as NodeType)}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-slate-100 font-semibold"
                >
                  {Object.keys(NODE_TYPE_CONFIG).map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Component Name / Label</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Inventory Worker Cluster"
                  value={newNodeLabel}
                  onChange={(e) => setNewNodeLabel(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Underlying Technology / Framework</label>
                <input
                  type="text"
                  placeholder="e.g., Node.js / BullMQ / pgvector"
                  value={newNodeTech}
                  onChange={(e) => setNewNodeTech(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-slate-100 font-mono text-[11px]"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Target QPS Capacity</label>
                <input
                  type="number"
                  step="5000"
                  value={newNodeQps}
                  onChange={(e) => setNewNodeQps(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-slate-100 font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddingNode(false)}
                  className="px-3 py-1.5 rounded bg-slate-800 text-slate-300 hover:bg-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold"
                >
                  Add to Canvas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
