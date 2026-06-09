"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { Shield, Split, Lock, Activity, Zap } from "lucide-react";
import type { PrivacyLevel } from "@/lib/privacy-layer";

const levelConfig: Record<PrivacyLevel, {
  label: string;
  color: string;
  bg: string;
  border: string;
  icon: React.ReactNode;
}> = {
  MAXIMUM: {
    label: "MAXIMUM",
    color: "text-emerald-400",
    bg: "bg-emerald-950/60",
    border: "border-emerald-500/40",
    icon: <Shield className="w-4 h-4" />,
  },
  HIGH: {
    label: "HIGH",
    color: "text-blue-400",
    bg: "bg-blue-950/60",
    border: "border-blue-500/40",
    icon: <Split className="w-4 h-4" />,
  },
  MEDIUM: {
    label: "MEDIUM",
    color: "text-violet-400",
    bg: "bg-violet-950/60",
    border: "border-violet-500/40",
    icon: <Lock className="w-4 h-4" />,
  },
  STANDARD: {
    label: "STANDARD",
    color: "text-amber-400",
    bg: "bg-amber-950/60",
    border: "border-amber-500/40",
    icon: <Activity className="w-4 h-4" />,
  },
  LOW: {
    label: "LOW",
    color: "text-cyan-400",
    bg: "bg-cyan-950/60",
    border: "border-cyan-500/40",
    icon: <Zap className="w-4 h-4" />,
  },
};

export function PrivacyBadge({ level, className }: { level: PrivacyLevel; className?: string }) {
  const config = levelConfig[level];
  return (
    <div className={cn("inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm font-semibold", config.bg, config.border, config.color, className)}>
      {config.icon}
      {config.label}
    </div>
  );
}

export function PrivacyLevelDot({ level, className }: { level: PrivacyLevel; className?: string }) {
  const config = levelConfig[level];
  return (
    <div className={cn("inline-flex items-center gap-1.5 text-xs font-medium", config.color, className)}>
      <span className={cn("w-2.5 h-2.5 rounded-full", config.color.replace("text-", "bg-"))} />
      {config.label}
    </div>
  );
}
