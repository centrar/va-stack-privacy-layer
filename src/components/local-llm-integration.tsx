"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";
import { Cpu, Globe, Terminal, Check, AlertCircle, Copy } from "lucide-react";

interface Approach {
  id: string;
  label: string;
  icon: React.ReactNode;
  color: string;
  border: string;
  bg: string;
  target: string;
  size: string;
  speed: string;
  status: "production" | "beta" | "experimental";
  description: string;
  code: string;
  pros: string[];
  cons: string[];
}

const APPROACHES: Approach[] = [
  {
    id: "wasm",
    label: "WebAssembly (Browser)",
    icon: <Globe className="w-5 h-5" />,
    color: "text-emerald-400",
    border: "border-emerald-500/40",
    bg: "bg-emerald-950/40",
    target: "Browser (Any)",
    size: "~1.3GB (model) + ~2MB (runtime)",
    speed: "Slow (~2-5 tokens/sec)",
    status: "production",
    description: "Compile llama.cpp to WASM and run entirely in the browser. No server, no installation. Model downloads on first use.",
    code: `// npm install @langchain/community
import { LlamaCpp } from "@langchain/community/llms/llama_cpp";

const model = new LlamaCpp({
  modelPath: "./phi-3-mini-q4.gguf",
  temperature: 0.3,
  maxTokens: 500,
  contextSize: 2048,
});

const response = await model.invoke(
  "Classify sensitivity: " + userInput
);`,
    pros: ["Runs anywhere with a browser", "No server infrastructure", "True zero-trust"],
    cons: ["Slow inference (CPU-only in WASM)", "Large initial model download", "Limited context window"],
  },
  {
    id: "native",
    label: "Native Bindings (Desktop)",
    icon: <Terminal className="w-5 h-5" />,
    color: "text-blue-400",
    border: "border-blue-500/40",
    bg: "bg-blue-950/40",
    target: "Electron / Tauri Desktop App",
    size: "~1.3GB (model) + ~5MB (binding)",
    speed: "Fast (~20-50 tokens/sec on CPU)",
    status: "production",
    description: "Use Node-API or FFI to bind llama.cpp directly into an Electron/Tauri desktop app. Full CPU acceleration, no web overhead.",
    code: `// npm install node-llama-cpp
import { getLlama, LlamaModel } from "node-llama-cpp";

const llama = await getLlama();
const model = new LlamaModel({
  llama,
  modelPath: path.join(__dirname, "phi-3-mini-q4.gguf"),
  gpuLayers: 0, // or >0 for GPU
});

const context = new LlamaContext({ model });
const response = await context.completion(userInput, {
  maxTokens: 500,
  temperature: 0.3,
});`,
    pros: ["Fastest inference", "GPU acceleration available", "Full context window"],
    cons: ["Desktop-only (no web/mobile)", "Native compilation per platform", "App distribution required"],
  },
  {
    id: "webgpu",
    label: "WebGPU / Transformers.js",
    icon: <Cpu className="w-5 h-5" />,
    color: "text-violet-400",
    border: "border-violet-500/40",
    bg: "bg-violet-950/40",
    target: "Modern Browsers (Chrome, Edge)",
    size: "~500MB (ONNX model)",
    speed: "Medium (~10-20 tokens/sec)",
    status: "beta",
    description: "Use transformers.js with ONNX Runtime Web + WebGPU. No compilation needed, pure JS. Smaller models, GPU-accelerated in browser.",
    code: `// npm install @huggingface/transformers
import { pipeline } from "@huggingface/transformers";

// Use a tiny model for sensitivity classification
const classifier = await pipeline(
  "text-classification",
  "Xenova/distilbert-base-uncased-finetuned-sst-2-english",
  { dtype: "q4", device: "webgpu" }
);

const result = await classifier(userInput);
// result[0].label → "POSITIVE" | "NEGATIVE"
// Custom fine-tuned model would output sensitivity score`,
    pros: ["WebGPU GPU acceleration", "No compilation", "Smaller than GGUF for same quality"],
    cons: ["WebGPU support limited", "Fewer models available", "Newer, less battle-tested"],
  },
];

function StatusBadge({ status }: { status: Approach["status"] }) {
  const config = {
    production: { label: "Production Ready", color: "text-emerald-400 bg-emerald-950/50 border-emerald-500/30" },
    beta: { label: "Beta", color: "text-amber-400 bg-amber-950/50 border-amber-500/30" },
    experimental: { label: "Experimental", color: "text-red-400 bg-red-950/50 border-red-500/30" },
  };
  const c = config[status];
  return (
    <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded border", c.color)}>
      {c.label}
    </span>
  );
}

export function LocalLLMIntegration() {
  const [activeTab, setActiveTab] = useState("wasm");
  const [copied, setCopied] = useState(false);
  const active = APPROACHES.find(a => a.id === activeTab)!;

  const handleCopy = () => {
    navigator.clipboard.writeText(active.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-4">
      {/* Tab selector */}
      <div className="flex flex-wrap gap-2">
        {APPROACHES.map((approach) => (
          <button
            key={approach.id}
            onClick={() => setActiveTab(approach.id)}
            className={cn(
              "flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium transition-all",
              activeTab === approach.id
                ? cn(approach.bg, approach.border, approach.color)
                : "bg-slate-900/40 border-slate-700 text-slate-400 hover:border-slate-600"
            )}
          >
            {approach.icon}
            {approach.label}
          </button>
        ))}
      </div>

      {/* Active approach detail */}
      <div className={cn("rounded-xl border p-5 space-y-4", active.bg, active.border)}>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center", active.bg.replace("/40", "/60"))}>
              {active.icon}
            </div>
            <div>
              <p className={cn("text-sm font-bold", active.color)}>{active.label}</p>
              <p className="text-xs text-slate-400">{active.description}</p>
            </div>
          </div>
          <StatusBadge status={active.status} />
        </div>

        {/* Specs grid */}
        <div className="grid grid-cols-3 gap-3">
          <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
            <p className="text-[10px] text-slate-500 uppercase tracking-wide">Target</p>
            <p className="text-xs font-medium text-slate-200 mt-1">{active.target}</p>
          </div>
          <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
            <p className="text-[10px] text-slate-500 uppercase tracking-wide">Model Size</p>
            <p className="text-xs font-medium text-slate-200 mt-1">{active.size}</p>
          </div>
          <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
            <p className="text-[10px] text-slate-500 uppercase tracking-wide">Inference</p>
            <p className="text-xs font-medium text-slate-200 mt-1">{active.speed}</p>
          </div>
        </div>

        {/* Code block */}
        <div className="relative">
          <div className="flex items-center justify-between px-3 py-2 bg-slate-950 rounded-t-lg border border-slate-800 border-b-0">
            <span className="text-[10px] text-slate-500 font-medium">integration.ts</span>
            <button
              onClick={handleCopy}
              className="text-[10px] text-slate-400 hover:text-slate-200 flex items-center gap-1 transition-colors"
            >
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="p-4 bg-slate-950 rounded-b-lg border border-slate-800 overflow-x-auto">
            <code className="text-xs text-slate-300 font-mono whitespace-pre">
              {active.code}
            </code>
          </pre>
        </div>

        {/* Pros / Cons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <p className="text-[10px] text-emerald-500 uppercase tracking-wide font-semibold">Advantages</p>
            {active.pros.map((pro, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-slate-300">
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                {pro}
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <p className="text-[10px] text-red-500 uppercase tracking-wide font-semibold">Limitations</p>
            {active.cons.map((con, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-slate-300">
                <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                {con}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
