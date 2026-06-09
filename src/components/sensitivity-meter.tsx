"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface SensitivityMeterProps {
  score: number;
  className?: string;
}

export function SensitivityMeter({ score, className }: SensitivityMeterProps) {
  const segments = [
    { threshold: 15, color: "bg-cyan-500", label: "LOW" },
    { threshold: 35, color: "bg-amber-500", label: "STANDARD" },
    { threshold: 55, color: "bg-violet-500", label: "MEDIUM" },
    { threshold: 75, color: "bg-blue-500", label: "HIGH" },
    { threshold: 100, color: "bg-emerald-500", label: "MAXIMUM" },
  ];

  const activeLevel = segments.find(s => score <= s.threshold) || segments[segments.length - 1];

  return (
    <div className={cn("w-full", className)}>
      <div className="flex justify-between text-xs text-slate-400 mb-2">
        <span>Public</span>
        <span className="font-medium text-slate-200">Sensitivity Score: {score}/100</span>
        <span>Classified</span>
      </div>
      <div className="relative h-3 bg-slate-800 rounded-full overflow-hidden">
        <div
          className={cn("absolute left-0 top-0 h-full rounded-full transition-all duration-700", activeLevel.color)}
          style={{ width: `${Math.max(5, score)}%` }}
        />
        <div className="absolute inset-0 flex">
          {segments.map((seg, i) => (
            <div key={i} className="flex-1 border-r border-slate-700/50 last:border-r-0" />
          ))}
        </div>
      </div>
      <div className="flex justify-between mt-1.5">
        {segments.map((seg) => (
          <span
            key={seg.label}
            className={cn(
              "text-[10px] font-semibold uppercase tracking-wide",
              activeLevel.label === seg.label ? seg.color.replace("bg-", "text-") : "text-slate-600"
            )}
          >
            {seg.label}
          </span>
        ))}
      </div>
    </div>
  );
}
