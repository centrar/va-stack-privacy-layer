"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { Shield, Split, Lock, Activity, Zap, BrainCircuit } from "lucide-react";
import type { PrivacyLevel } from "@/lib/privacy-layer";

interface ArchNode {
  level: PrivacyLevel;
  label: string;
  method: string;
  icon: React.ReactNode;
  color: string;
  border: string;
  bg: string;
  useFor: string;
}

const nodes: ArchNode[] = [
  {
    level: "MAXIMUM",
    label: "Level 5: MAXIMUM",
    method: "Local Model",
    icon: <Shield className="w-5 h-5" />,
    color: "text-emerald-400",
    border: "border-emerald-500/40",
    bg: "bg-emerald-950/40",
    useFor: "Medical, financial, legal, classified",
  },
  {
    level: "HIGH",
    label: "Level 4: HIGH",
    method: "Split Learning",
    icon: <Split className="w-5 h-5" />,
    color: "text-blue-400",
    border: "border-blue-500/40",
    bg: "bg-blue-950/40",
    useFor: "Business strategy, internal docs",
  },
  {
    level: "MEDIUM",
    label: "Level 3: MEDIUM",
    method: "TEE (Secure Enclave)",
    icon: <Lock className="w-5 h-5" />,
    color: "text-violet-400",
    border: "border-violet-500/40",
    bg: "bg-violet-950/40",
    useFor: "Sensitive but not critical",
  },
  {
    level: "STANDARD",
    label: "Level 2: STANDARD",
    method: "Differential Privacy",
    icon: <Activity className="w-5 h-5" />,
    color: "text-amber-400",
    border: "border-amber-500/40",
    bg: "bg-amber-950/40",
    useFor: "Analytics, aggregations",
  },
  {
    level: "LOW",
    label: "Level 1: LOW",
    method: "Regular Cloud",
    icon: <Zap className="w-5 h-5" />,
    color: "text-cyan-400",
    border: "border-cyan-500/40",
    bg: "bg-cyan-950/40",
    useFor: "Public data, general tasks",
  },
];

export function ArchitectureDiagram() {
  return (
    <div className="relative">
      {/* AI Selector at top */}
      <div className="flex items-center justify-center mb-8">
        <div className="flex items-center gap-3 px-6 py-3 rounded-xl border border-slate-700 bg-slate-900/80">
          <BrainCircuit className="w-5 h-5 text-sky-400" />
          <span className="text-sm font-semibold text-slate-200">AI-Powered Sensitivity Detection</span>
        </div>
      </div>

      {/* Vertical connector line */}
      <div className="absolute left-1/2 top-[52px] bottom-8 w-px bg-slate-700 -translate-x-1/2" />

      <div className="space-y-4">
        {nodes.map((node) => (
          <div
            key={node.level}
            className={cn(
              "relative flex items-center gap-4 p-4 rounded-xl border transition-all hover:scale-[1.01] cursor-default",
              node.border,
              node.bg
            )}
          >
            {/* Connector dot */}
            <div className="absolute left-1/2 -top-2 w-2 h-2 rounded-full bg-slate-600 -translate-x-1/2" />

            <div className={cn("flex items-center justify-center w-10 h-10 rounded-lg shrink-0", node.color)}>
              {node.icon}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className={cn("text-sm font-bold", node.color)}>{node.label}</span>
                <span className="text-xs text-slate-400">| {node.method}</span>
              </div>
              <p className="text-xs text-slate-400 mt-1">Use for: {node.useFor}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
