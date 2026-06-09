"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";
import { Timer, ArrowDown, Zap, Database, Cpu, Wifi } from "lucide-react";

interface SpeedScenario {
  id: string;
  label: string;
  query: string;
  detectedLevel: string;
  baseline: { total: string; breakdown: string[] };
  optimized: { total: string; breakdown: string[] };
  savings: string;
  innovations: string[];
}

const SCENARIOS: SpeedScenario[] = [
  {
    id: "maximum",
    label: "MAXIMUM Privacy Query",
    query: "My patient John Smith (SSN: 123-45-6789) has diabetes. Analyze treatment.",
    detectedLevel: "MAXIMUM (medical + PII detected)",
    baseline: {
      total: "~8.2 seconds",
      breakdown: [
        "0ms — Rule engine detects PII instantly",
        "2,000ms — Load Phi-3 Mini Q4 from disk",
        "5,000ms — Inference (32 layers, CPU)",
        "200ms — Tokenize + decode output",
        "0ms — Cloud API never called",
      ],
    },
    optimized: {
      total: "~2.1 seconds",
      breakdown: [
        "0ms — Rule engine (cached, no load)",
        "0ms — Model already warm in RAM",
        "1,800ms — Inference (32 layers, CPU)",
        "200ms — Tokenize + decode output",
        "100ms — Tiny classifier pre-verified while typing",
      ],
    },
    savings: "74% faster",
    innovations: ["Warm Model Management", "Streaming Detection"],
  },
  {
    id: "high",
    label: "HIGH Privacy Query",
    query: "Analyze our Q3 strategy to acquire DeltaSoft for $500M. Board approval included.",
    detectedLevel: "HIGH (business strategy + financial)",
    baseline: {
      total: "~3.5 seconds",
      breakdown: [
        "10ms — Rule engine detects keywords",
        "500ms — Local feature extraction (first layers)",
        "300ms — Network: send intermediate rep to cloud",
        "300ms — Cloud heavy compute (middle layers)",
        "300ms — Network: return processed rep",
        "200ms — Local final layers",
        "900ms — Synthetic substitution + entity map",
      ],
    },
    optimized: {
      total: "~1.8 seconds",
      breakdown: [
        "10ms — Rule engine detects keywords",
        "500ms — Local feature extraction (first layers)",
        "0ms — Cloud already pre-connected (speculative)",
        "300ms — Cloud heavy compute (middle layers)",
        "0ms — Already returning (speculative stream)",
        "200ms — Local final layers",
        "800ms — Simple redaction (Phase 1, not full synthetic)",
      ],
    },
    savings: "49% faster",
    innovations: ["Speculative Execution", "Simplified Redaction"],
  },
  {
    id: "low",
    label: "LOW Privacy Query",
    query: "Summarize this public news article about iPhone 17.",
    detectedLevel: "LOW (public content, no PII)",
    baseline: {
      total: "~320ms",
      breakdown: [
        "1ms — Rule engine: no sensitive keywords",
        "0ms — Local classification confirms",
        "20ms — TLS connect to cloud",
        "200ms — Cloud API generates response",
        "100ms — Stream first tokens to user",
      ],
    },
    optimized: {
      total: "~200ms",
      breakdown: [
        "0ms — Pre-classified while typing",
        "0ms — Cloud connection pre-warmed",
        "200ms — Cloud API streams first token immediately",
        "0ms — No local model touched",
      ],
    },
    savings: "38% faster",
    innovations: ["Streaming Detection", "Pre-warmed Connection"],
  },
  {
    id: "mixed",
    label: "Mixed Session (10 Queries)",
    query: "6 general + 2 work + 1 medical + 1 financial",
    detectedLevel: "Variable",
    baseline: {
      total: "~18.5 seconds total",
      breakdown: [
        "6 LOW queries × 320ms = 1,920ms",
        "2 MEDIUM queries × 500ms = 1,000ms",
        "1 HIGH query × 3,500ms = 3,500ms",
        "1 MAXIMUM query × 8,200ms = 8,200ms",
        "Router overhead × 10 = ~50ms",
        "Model cold-start penalties = ~3,800ms",
      ],
    },
    optimized: {
      total: "~5.2 seconds total",
      breakdown: [
        "6 LOW queries × 200ms = 1,200ms",
        "2 MEDIUM queries × 500ms = 1,000ms",
        "1 HIGH query × 1,800ms = 1,800ms",
        "1 MAXIMUM query × 2,100ms = 2,100ms",
        "Router overhead (cached) = ~10ms",
        "Model warm = 0ms penalty",
      ],
    },
    savings: "72% faster",
    innovations: ["All Four Phases Combined"],
  },
];

export function SpeedInnovations() {
  const [activeScenario, setActiveScenario] = useState("maximum");
  const scenario = SCENARIOS.find((s) => s.id === activeScenario)!;

  return (
    <div className="space-y-4">
      {/* Scenario tabs */}
      <div className="flex flex-wrap gap-2">
        {SCENARIOS.map((s) => (
          <button
            key={s.id}
            onClick={() => setActiveScenario(s.id)}
            className={cn(
              "px-3 py-2 rounded-lg border text-xs font-medium transition-all",
              activeScenario === s.id
                ? "bg-sky-950/40 border-sky-500/40 text-sky-400"
                : "bg-slate-900/40 border-slate-700 text-slate-400 hover:border-slate-600"
            )}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Scenario detail */}
      <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <p className="text-xs text-slate-500">Detected Level</p>
            <p className="text-sm font-medium text-slate-200">{scenario.detectedLevel}</p>
          </div>
          <div className="flex items-center gap-2">
            {scenario.innovations.map((inv) => (
              <span key={inv} className="px-2 py-0.5 rounded bg-emerald-950/40 border border-emerald-500/20 text-[10px] text-emerald-400">
                {inv}
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Baseline */}
          <div className="p-4 rounded-lg bg-slate-950 border border-slate-800 space-y-3">
            <div className="flex items-center gap-2">
              <Timer className="w-4 h-4 text-slate-500" />
              <h4 className="text-sm font-semibold text-slate-400">Baseline (No Optimizations)</h4>
            </div>
            <p className="text-2xl font-bold text-red-400">{scenario.baseline.total}</p>
            <div className="space-y-1.5">
              {scenario.baseline.breakdown.map((step, i) => (
                <div key={i} className="flex items-start gap-2 text-xs text-slate-400">
                  <span className="text-slate-600 font-mono shrink-0 w-16 text-right">{step.split(" — ")[0]}</span>
                  <span>{step.split(" — ")[1]}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Optimized */}
          <div className="p-4 rounded-lg bg-slate-950 border border-emerald-800/30 space-y-3">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-emerald-400" />
              <h4 className="text-sm font-semibold text-emerald-400">With Speed Innovations</h4>
            </div>
            <p className="text-2xl font-bold text-emerald-400">{scenario.optimized.total}</p>
            <div className="space-y-1.5">
              {scenario.optimized.breakdown.map((step, i) => (
                <div key={i} className="flex items-start gap-2 text-xs text-slate-300">
                  <span className="text-emerald-600 font-mono shrink-0 w-16 text-right">{step.split(" — ")[0]}</span>
                  <span>{step.split(" — ")[1]}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Savings banner */}
        <div className="flex items-center justify-center gap-3 p-3 rounded-lg bg-emerald-950/20 border border-emerald-500/20">
          <ArrowDown className="w-5 h-5 text-emerald-400" />
          <span className="text-sm font-bold text-emerald-400">{scenario.savings}</span>
          <span className="text-xs text-emerald-400/70">with revised build order</span>
        </div>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 text-center">
          <Cpu className="w-4 h-4 text-slate-400 mx-auto mb-1" />
          <p className="text-lg font-bold text-white">~2s</p>
          <p className="text-[10px] text-slate-500">MAXIMUM query (optimized)</p>
        </div>
        <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 text-center">
          <Wifi className="w-4 h-4 text-slate-400 mx-auto mb-1" />
          <p className="text-lg font-bold text-white">~200ms</p>
          <p className="text-[10px] text-slate-500">LOW query (optimized)</p>
        </div>
        <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 text-center">
          <Database className="w-4 h-4 text-slate-400 mx-auto mb-1" />
          <p className="text-lg font-bold text-white">72%</p>
          <p className="text-[10px] text-slate-500">Session speedup (mixed)</p>
        </div>
      </div>
    </div>
  );
}
