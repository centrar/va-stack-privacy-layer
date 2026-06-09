"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";
import {
  Check,
  Clock,
  AlertTriangle,
  Ban,
  RotateCcw,
  ArrowRight,
  Zap,
  Shield,
  Cpu,
  Eye,
  Layers,
  Thermometer,
  Target,
} from "lucide-react";

interface BuildPhase {
  id: string;
  priority: number;
  label: string;
  icon: React.ReactNode;
  status: "build-first" | "build-second" | "build-third" | "build-fourth" | "defer" | "remove" | "revisit";
  effort: string;
  impact: string;
  description: string;
  why: string;
  deliverable: string;
  tech: string[];
}

const PHASES: BuildPhase[] = [
  {
    id: "rule-engine",
    priority: 1,
    label: "Rule Engine",
    icon: <Target className="w-5 h-5" />,
    status: "build-first",
    effort: "Low",
    impact: "High",
    description: "Regex + Presidio-based PII detector. No ML dependencies. Catches 60-70% of cases instantly.",
    why: "Costs nothing, catches most PII, <1ms latency. Foundation everything else builds on.",
    deliverable: "AnalyzerEngine that returns MAXIMUM/HIGH/UNKNOWN with confidence score",
    tech: ["presidio-analyzer", "regex", "spaCy (en_core_web_sm)", "~5MB total"],
  },
  {
    id: "warm-model",
    priority: 2,
    label: "Warm Model Management",
    icon: <Thermometer className="w-5 h-5" />,
    status: "build-second",
    effort: "Medium",
    impact: "Very High",
    description: "Keep Phi-3 Mini Q4 resident in RAM. Eliminate ~2s model load per MAXIMUM query.",
    why: "Biggest single UX win. MAXIMUM queries drop from ~8s to ~5s immediately.",
    deliverable: "Background service / daemon that holds GGUF model in memory across sessions",
    tech: ["llama.cpp daemon", "Electron main process", "OS background service", "Shared memory"],
  },
  {
    id: "speculative",
    priority: 3,
    label: "Speculative Execution",
    icon: <Zap className="w-5 h-5" />,
    status: "build-third",
    effort: "Medium",
    impact: "Very High",
    description: "Start cloud request BEFORE privacy decision is final. Abort if router says MAXIMUM.",
    why: "Best latency innovation. Fast queries feel instant. Slow queries don't get slower.",
    deliverable: "Parallel cloud + local classifier. Abort mechanism with cleanup.",
    tech: ["AbortController", "Streaming API", "Promise.race", "Circuit breaker"],
  },
  {
    id: "tiny-classifier",
    priority: 4,
    label: "Tiny Classifier (Routing Only)",
    icon: <Layers className="w-5 h-5" />,
    status: "build-fourth",
    effort: "Medium",
    impact: "High",
    description: "50MB DistilBERT or TinyBERT. Classifies sensitivity in ~20ms. NOT for response generation.",
    why: "Separates routing from generation. 3B model only runs when you actually need a full response.",
    deliverable: "100M-parameter ONNX model for binary classification: sensitive vs. non-sensitive",
    tech: ["ONNX Runtime", "DistilBERT", "Quantization (INT8)", "WebAssembly or native binding"],
  },
  {
    id: "webgpu",
    priority: 5,
    label: "WebGPU Acceleration",
    icon: <Cpu className="w-5 h-5" />,
    status: "defer",
    effort: "High",
    impact: "High",
    description: "Browser GPU inference via WebGPU. 50-100 tokens/sec for Phi-3 Mini.",
    why: "DEFERRED: Device-dependent, limited browser support, fragile across versions.",
    deliverable: "ONNX Runtime Web with WebGPU backend. Fallback to WASM automatically.",
    tech: ["onnxruntime-web", "WebGPU", "Chrome/Edge only", "Graceful degradation"],
  },
  {
    id: "progressive",
    priority: 6,
    label: "Progressive Disclosure",
    icon: <Eye className="w-5 h-5" />,
    status: "remove",
    effort: "Medium",
    impact: "Low",
    description: "Show cloud result immediately, verify locally after. Warn retroactively.",
    why: "REMOVED: Bad privacy UX. User sees data that shouldn't have gone to cloud, even once. False sense of security.",
    deliverable: "N/A — removed from architecture",
    tech: ["N/A"],
  },
  {
    id: "synthetic",
    priority: 7,
    label: "Synthetic Substitution",
    icon: <Shield className="w-5 h-5" />,
    status: "revisit",
    effort: "High",
    impact: "High",
    description: "Replace PII with synthetic entities. Preserve statistical patterns.",
    why: "REVISIT: Harder than presented. Entity extraction at production quality requires training. Start with simple masking, iterate.",
    deliverable: "Phase 1: Simple redaction. Phase 2: Context-aware replacement. Phase 3: Synthetic data generation.",
    tech: ["Phase 1: Presidio anonymizer", "Phase 2: Named entity resolution", "Phase 3: GAN/CTGAN"],
  },
];

const statusConfig: Record<string, { label: string; color: string; border: string; bg: string; badge: string }> = {
  "build-first":   { label: "Build First",   color: "text-emerald-400", border: "border-emerald-500/40", bg: "bg-emerald-950/40", badge: "bg-emerald-950/50 border-emerald-500/30" },
  "build-second":  { label: "Build Second",  color: "text-blue-400",    border: "border-blue-500/40",    bg: "bg-blue-950/40",    badge: "bg-blue-950/50 border-blue-500/30" },
  "build-third":   { label: "Build Third",   color: "text-sky-400",     border: "border-sky-500/40",     bg: "bg-sky-950/40",     badge: "bg-sky-950/50 border-sky-500/30" },
  "build-fourth":  { label: "Build Fourth",  color: "text-violet-400",  border: "border-violet-500/40",  bg: "bg-violet-950/40",  badge: "bg-violet-950/50 border-violet-500/30" },
  "defer":         { label: "Defer",         color: "text-amber-400",   border: "border-amber-500/40",   bg: "bg-amber-950/40",   badge: "bg-amber-950/50 border-amber-500/30" },
  "remove":        { label: "Remove",        color: "text-red-400",     border: "border-red-500/40",    bg: "bg-red-950/40",     badge: "bg-red-950/50 border-red-500/30" },
  "revisit":       { label: "Revisit Later", color: "text-slate-400",   border: "border-slate-500/40",  bg: "bg-slate-950/40",   badge: "bg-slate-950/50 border-slate-500/30" },
};

function StatusIcon({ status }: { status: BuildPhase["status"] }) {
  switch (status) {
    case "build-first":
    case "build-second":
    case "build-third":
    case "build-fourth":
      return <Check className="w-4 h-4" />;
    case "defer":
      return <Clock className="w-4 h-4" />;
    case "remove":
      return <Ban className="w-4 h-4" />;
    case "revisit":
      return <RotateCcw className="w-4 h-4" />;
  }
}

export function BuildRoadmap() {
  const [expanded, setExpanded] = useState<string | null>("rule-engine");

  return (
    <div className="space-y-3">
      {PHASES.map((phase) => {
        const config = statusConfig[phase.status];
        const isExpanded = expanded === phase.id;

        return (
          <div
            key={phase.id}
            className={cn(
              "rounded-xl border transition-all cursor-pointer",
              config.border,
              config.bg,
              isExpanded ? "ring-1 ring-white/5" : "opacity-80 hover:opacity-100"
            )}
            onClick={() => setExpanded(isExpanded ? null : phase.id)}
          >
            {/* Header */}
            <div className="flex items-center gap-4 p-4">
              <div className={cn("flex items-center justify-center w-10 h-10 rounded-lg", config.color)}>
                {phase.icon}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={cn("text-sm font-bold", config.color)}>{phase.label}</span>
                  <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded border", config.badge, config.color)}>
                    {config.label}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1 truncate">{phase.description}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <div className="hidden sm:flex items-center gap-1 text-[10px]">
                  <span className="text-slate-500">Effort:</span>
                  <span className={cn("font-medium", phase.effort === "Low" ? "text-emerald-400" : phase.effort === "Medium" ? "text-amber-400" : "text-red-400")}>
                    {phase.effort}
                  </span>
                </div>
                <div className="hidden sm:flex items-center gap-1 text-[10px]">
                  <span className="text-slate-500">Impact:</span>
                  <span className={cn("font-medium", phase.impact === "Very High" ? "text-emerald-400" : phase.impact === "High" ? "text-sky-400" : "text-amber-400")}>
                    {phase.impact}
                  </span>
                </div>
                <ArrowRight className={cn("w-4 h-4 transition-transform", isExpanded ? "rotate-90" : "", config.color)} />
              </div>
            </div>

            {/* Expanded Detail */}
            {isExpanded && (
              <div className="px-4 pb-4 border-t border-white/5 pt-3 space-y-3 animate-slide-up">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <p className="text-[10px] text-slate-500 uppercase tracking-wide font-semibold">Why This Priority</p>
                    <p className="text-xs text-slate-300 leading-relaxed">{phase.why}</p>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-[10px] text-slate-500 uppercase tracking-wide font-semibold">Deliverable</p>
                    <p className="text-xs text-slate-300 leading-relaxed">{phase.deliverable}</p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[10px] text-slate-500 uppercase tracking-wide font-semibold">Tech Stack</p>
                  <div className="flex flex-wrap gap-1.5">
                    {phase.tech.map((t) => (
                      <span key={t} className="px-2 py-1 rounded bg-slate-950 border border-slate-800 text-[10px] text-slate-300">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>

                {phase.status === "remove" && (
                  <div className="flex items-start gap-2 p-3 rounded-lg bg-red-950/20 border border-red-500/20">
                    <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-red-400">
                      Removed from architecture: Creates a privacy anti-pattern. Shows potentially sensitive data to cloud before local verification, violating the core guarantee.
                    </p>
                  </div>
                )}

                {phase.status === "revisit" && (
                  <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-950/20 border border-amber-500/20">
                    <RotateCcw className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-amber-400">
                      Revisit after Phase 1-4: Start with simple redaction, then iterate to context-aware replacement. Full synthetic generation is research-grade complexity.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
