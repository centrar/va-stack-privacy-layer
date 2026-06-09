"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { Shield, Cloud, Lock, Check } from "lucide-react";
import type { PrivacyStep } from "@/lib/privacy-layer";

const locationIcons: Record<string, React.ReactNode> = {
  device: <Shield className="w-4 h-4" />,
  cloud: <Cloud className="w-4 h-4" />,
  "secure-enclave": <Lock className="w-4 h-4" />,
};

const locationColors: Record<string, string> = {
  device: "border-emerald-500/40 bg-emerald-950/30 text-emerald-300",
  cloud: "border-blue-500/40 bg-blue-950/30 text-blue-300",
  "secure-enclave": "border-violet-500/40 bg-violet-950/30 text-violet-300",
};

interface PrivacyStepsProps {
  steps: PrivacyStep[];
  className?: string;
}

export function PrivacySteps({ steps, className }: PrivacyStepsProps) {
  return (
    <div className={cn("space-y-3", className)}>
      {steps.map((step, index) => (
        <div key={index} className="flex items-start gap-3 animate-slide-up" style={{ animationDelay: `${index * 100}ms` }}>
          <div className={cn("flex items-center justify-center w-8 h-8 rounded-lg border mt-0.5 shrink-0", locationColors[step.location])}>
            {step.status === "completed" ? <Check className="w-4 h-4" /> : locationIcons[step.location]}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-slate-200">{step.title}</p>
            <p className="text-xs text-slate-400 mt-0.5">{step.description}</p>
          </div>
          <span className={cn("text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded mt-1", locationColors[step.location])}>
            {step.location === "secure-enclave" ? "TEE" : step.location}
          </span>
        </div>
      ))}
    </div>
  );
}
