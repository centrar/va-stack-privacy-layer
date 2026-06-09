"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";
import {
  Zap,
  Shield,
  BrainCircuit,
  ArrowRight,
  X,
  Check,
  Timer,
  Route,
  Layers,
  Activity,
} from "lucide-react";

interface Stage {
  id: string;
  label: string;
  icon: React.ReactNode;
  time: string;
  description: string;
  detail: string;
  color: string;
  border: string;
  bg: string;
}

const STAGES: Stage[] = [
  {
    id: "rule",
    label: "Rule Engine",
    icon: <Route className="w-5 h-5" />,
    time: "< 1ms",
    description: "Presidio + regex scan",
    detail: "Catches 60-70% of cases instantly. HIPAA identifiers, PII patterns, credential signatures. Zero ML overhead.",
    color: "text-emerald-400",
    border: "border-emerald-500/40",
    bg: "bg-emerald-950/40",
  },
  {
    id: "llm",
    label: "Local LLM (Rare)",
    icon: <BrainCircuit className="w-5 h-5" />,
    time: "~50ms",
    description: "Tiny classifier (100M params)",
    detail: "Only fires on ambiguous cases: 'A1C' could be medical or business metric. Runs once per uncertain query.",
    color: "text-sky-400",
    border: "border-sky-500/40",
    bg: "bg-sky-950/40",
  },
  {
    id: "router",
    label: "Privacy Router",
    icon: <Layers className="w-5 h-5" />,
    time: "~0ms",
    description: "Decision from above",
    detail: "Level already decided by Stage 1 or 2. Router just enforces hard rules from active persona.",
    color: "text-violet-400",
    border: "border-violet-500/40",
    bg: "bg-violet-950/40",
  },
  {
    id: "speculative",
    label: "Speculative Execution",
    icon: <Activity className="w-5 h-5" />,
    time: "Parallel",
    description: "Both paths start together",
    detail: "Cloud request fires immediately. Local model starts simultaneously. Router aborts the path it doesn't need.",
    color: "text-amber-400",
    border: "border-amber-500/40",
    bg: "bg-amber-950/40",
  },
];

const PATHS = [
  {
    label: "LOW / STANDARD",
    trigger: "Rule engine says SAFE",
    cloudAction: "CONTINUE streaming",
    localAction: "ABORT (not needed)",
    result: "~200ms first token",
    color: "text-emerald-400",
    border: "border-emerald-500/30",
    bg: "bg-emerald-950/30",
  },
  {
    label: "MAXIMUM / HIGH",
    trigger: "Rule engine says PII",
    cloudAction: "ABORT before data transmits",
    localAction: "CONTINUE (already running)",
    result: "~2-3s total (was ~8s)",
    color: "text-sky-400",
    border: "border-sky-500/30",
    bg: "bg-sky-950/30",
  },
];

export function CoreInnovation() {
  const [activeStage, setActiveStage] = useState<string | null>("rule");
  const [activePath, setActivePath] = useState(0);

  return (
    <div className="space-y-6">
      {/* The One-Liner */}
      <div className="p-5 rounded-xl bg-gradient-to-r from-slate-900 to-slate-800 border border-slate-700">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-500/30 flex items-center justify-center">
            <Zap className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-sm font-bold text-sky-400">Core Insight</p>
        </div>
        <p className="text-lg sm:text-xl font-bold text-white leading-relaxed">
          Privacy and speed are only opposites if you treat every request the same way.
        </p>
        <p className="text-sm text-slate-400 mt-2 leading-relaxed">
          The innovation is <span className="text-white font-semibold">per-request intelligence</span> — route each query to exactly the right processing tier,
          spending privacy cost only where genuinely needed. A weather question costs 200ms. A medical query costs 2-3 seconds.
          The average across a real session lands around 400ms — nearly cloud speed.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="px-3 py-1.5 rounded-full bg-slate-950 border border-slate-700 text-xs text-slate-300 font-mono">
            classify cheap, route smart, run both paths in parallel, abort what you don't need
          </span>
        </div>
      </div>

      {/* Three Innovations */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-950/40 border border-emerald-500/30 flex items-center justify-center">
              <Shield className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-sm font-bold text-white">Intelligence Above Privacy</p>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Every competitor picks one privacy method and applies it uniformly. We route each query individually — spending privacy cost only where data requires it.
          </p>
          <div className="flex items-center gap-2 text-[10px] text-slate-500">
            <span className="px-1.5 py-0.5 rounded bg-slate-800">Weather: 200ms</span>
            <span className="px-1.5 py-0.5 rounded bg-slate-800">Medical: 2-3s</span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-950/40 text-emerald-400 border border-emerald-500/20">Average: ~400ms</span>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-sky-950/40 border border-sky-500/30 flex items-center justify-center">
              <Route className="w-4 h-4 text-sky-400" />
            </div>
            <p className="text-sm font-bold text-white">Two-Stage Classification</p>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Rules first (Presidio + regex), LLM second. The expensive classification step runs rarely — only on genuinely ambiguous cases where context matters.
          </p>
          <div className="flex items-center gap-2 text-[10px] text-slate-500">
            <span className="px-1.5 py-0.5 rounded bg-emerald-950/40 text-emerald-400 border border-emerald-500/20">60-70% resolved in &lt;1ms</span>
            <span className="px-1.5 py-0.5 rounded bg-sky-950/40 text-sky-400 border border-sky-500/20">LLM fires rarely</span>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-amber-950/40 border border-amber-500/30 flex items-center justify-center">
              <Activity className="w-4 h-4 text-amber-400" />
            </div>
            <p className="text-sm font-bold text-white">Speculative Execution</p>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Both cloud and local start the moment user hits Enter. If rule engine confirms LOW, cloud result is already streaming. If MAXIMUM, cloud aborts before any data transmits.
          </p>
          <div className="flex items-center gap-2 text-[10px] text-slate-500">
            <span className="px-1.5 py-0.5 rounded bg-amber-950/40 text-amber-400 border border-amber-500/20">~2s saved per MAXIMUM query</span>
          </div>
        </div>
      </div>

      {/* Pipeline Visualization */}
      <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold text-white flex items-center gap-2">
            <Timer className="w-4 h-4 text-slate-400" />
            The Pipeline: Stage by Stage
          </h4>
          <p className="text-xs text-slate-500">Click a stage for details</p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          {STAGES.map((stage, index) => (
            <React.Fragment key={stage.id}>
              <button
                onClick={() => setActiveStage(activeStage === stage.id ? null : stage.id)}
                className={cn(
                  "flex-1 p-3 rounded-lg border text-left transition-all",
                  activeStage === stage.id
                    ? cn(stage.bg, stage.border, "ring-1 ring-white/5")
                    : "bg-slate-950 border-slate-800 hover:border-slate-700"
                )}
              >
                <div className={cn("flex items-center gap-2 mb-2", activeStage === stage.id ? stage.color : "text-slate-500")}>
                  {stage.icon}
                  <span className="text-xs font-bold">{stage.label}</span>
                </div>
                <p className="text-[10px] text-slate-500">{stage.time}</p>
                {activeStage === stage.id && (
                  <div className="mt-2 pt-2 border-t border-white/5 animate-slide-up">
                    <p className="text-xs text-slate-300">{stage.description}</p>
                    <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">{stage.detail}</p>
                  </div>
                )}
              </button>
              {index < STAGES.length - 1 && (
                <div className="hidden sm:flex items-center justify-center">
                  <ArrowRight className="w-4 h-4 text-slate-600" />
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Speculative Execution Paths */}
      <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-amber-400" />
            Speculative Execution: Two Outcomes
          </h4>
          <div className="flex gap-2">
            {PATHS.map((_, i) => (
              <button
                key={i}
                onClick={() => setActivePath(i)}
                className={cn(
                  "px-2 py-1 rounded text-[10px] font-medium border transition-colors",
                  activePath === i
                    ? "bg-amber-950/40 border-amber-500/30 text-amber-400"
                    : "bg-slate-950 border-slate-700 text-slate-500 hover:border-slate-600"
                )}
              >
                {i === 0 ? "Fast Path" : "Private Path"}
              </button>
            ))}
          </div>
        </div>

        {PATHS.map((path, i) => (
          <div
            key={i}
            className={cn(
              "grid grid-cols-1 sm:grid-cols-4 gap-3",
              activePath !== i && "hidden"
            )}
          >
            <div className={cn("p-3 rounded-lg border space-y-1", path.bg, path.border)}>
              <p className="text-[10px] text-slate-500 uppercase tracking-wide">Trigger</p>
              <p className="text-xs font-medium text-slate-200">{path.trigger}</p>
            </div>
            <div className={cn("p-3 rounded-lg border space-y-1", path.bg, path.border)}>
              <p className="text-[10px] text-slate-500 uppercase tracking-wide">Cloud Path</p>
              <p className="text-xs font-medium text-slate-200 flex items-center gap-1.5">
                {path.cloudAction.includes("ABORT") ? (
                  <X className="w-3.5 h-3.5 text-red-400 shrink-0" />
                ) : (
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                )}
                {path.cloudAction}
              </p>
            </div>
            <div className={cn("p-3 rounded-lg border space-y-1", path.bg, path.border)}>
              <p className="text-[10px] text-slate-500 uppercase tracking-wide">Local Path</p>
              <p className="text-xs font-medium text-slate-200 flex items-center gap-1.5">
                {path.localAction.includes("ABORT") ? (
                  <X className="w-3.5 h-3.5 text-red-400 shrink-0" />
                ) : (
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                )}
                {path.localAction}
              </p>
            </div>
            <div className={cn("p-3 rounded-lg border space-y-1", path.bg, path.border)}>
              <p className="text-[10px] text-slate-500 uppercase tracking-wide">Result</p>
              <p className={cn("text-xs font-bold", path.color)}>{path.result}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
