import React, { useState } from 'react';
import { FileCode, Copy, Check, Download, Terminal, Layers } from 'lucide-react';
import { CODE_TEMPLATES, CodeArtifact } from '../data/codeTemplates';

export const CodeWorkbench: React.FC = () => {
  const [selectedTemplateKey, setSelectedTemplateKey] = useState<string>('express');
  const [copied, setCopied] = useState(false);

  const activeTemplate: CodeArtifact = CODE_TEMPLATES[selectedTemplateKey] || CODE_TEMPLATES.express;

  const handleCopy = () => {
    navigator.clipboard.writeText(activeTemplate.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([activeTemplate.code], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeTemplate.filename.split('/').pop() || 'artifact.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col gap-4 shadow-xl">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-sm font-bold text-slate-200 tracking-wide uppercase flex items-center gap-2">
            <FileCode className="w-4 h-4 text-blue-400" />
            Zero-Placeholder Production Code &amp; Schemas
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Production-ready TypeScript backend services, Drizzle ORM schemas, Terraform HCL, Kubernetes manifests, and Docker compositions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleCopy}
            className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-700 transition"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied to Clipboard' : 'Copy Code'}
          </button>

          <button
            onClick={handleDownload}
            className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition"
          >
            <Download className="w-3.5 h-3.5" />
            Download File
          </button>
        </div>
      </div>

      {/* Template Switcher Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1 text-xs">
        {Object.entries(CODE_TEMPLATES).map(([key, template]) => (
          <button
            key={key}
            onClick={() => setSelectedTemplateKey(key)}
            className={`px-3 py-2 rounded-lg font-semibold transition whitespace-nowrap border flex items-center gap-2 ${
              selectedTemplateKey === key
                ? 'bg-blue-600/20 text-blue-400 border-blue-500/40 shadow-sm'
                : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700 hover:text-slate-200'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            {template.title.split('&')[0].trim()}
          </button>
        ))}
      </div>

      {/* Template Info Card */}
      <div className="bg-slate-950 px-4 py-2.5 rounded-lg border border-slate-800 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <span className="font-mono text-emerald-400 font-bold">{activeTemplate.filename}</span>
          <span className="text-slate-500">•</span>
          <span className="text-slate-400">{activeTemplate.description}</span>
        </div>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900 text-slate-400 uppercase font-semibold">
          {activeTemplate.language}
        </span>
      </div>

      {/* Code Display Window */}
      <div className="bg-slate-950 rounded-xl border border-slate-800 font-mono text-xs overflow-x-auto max-h-[580px] p-4 text-slate-200 leading-relaxed shadow-inner">
        <pre>
          <code>{activeTemplate.code}</code>
        </pre>
      </div>
    </div>
  );
};
