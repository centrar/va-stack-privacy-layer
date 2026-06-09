"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { Check, X, AlertTriangle } from "lucide-react";

interface ComparisonRow {
  method: string;
  privacy: number;
  speed: number;
  quality: number;
  available: "yes" | "limited" | "no";
  usedBy?: string;
}

const rows: ComparisonRow[] = [
  { method: "Local Model", privacy: 3, speed: 2, quality: 1, available: "yes", usedBy: "Apple, Tiiny" },
  { method: "Federated Learning", privacy: 3, speed: 2, quality: 2, available: "yes", usedBy: "Google, Apple, Meta" },
  { method: "TEE (Secure Enclave)", privacy: 3, speed: 3, quality: 3, available: "yes", usedBy: "AWS, Azure, NVIDIA" },
  { method: "Split Learning", privacy: 3, speed: 3, quality: 3, available: "yes" },
  { method: "Differential Privacy", privacy: 2, speed: 3, quality: 2, available: "yes", usedBy: "Apple, Google, Census" },
  { method: "Zero-Knowledge Proofs", privacy: 3, speed: 2, quality: 2, available: "limited" },
  { method: "Homomorphic Encryption", privacy: 3, speed: 0, quality: 3, available: "no" },
];

function RatingDots({ count, max = 3 }: { count: number; max?: number }) {
  return (
    <div className="flex gap-1">
      {Array.from({ length: max }).map((_, i) => (
        <div
          key={i}
          className={cn(
            "w-2.5 h-2.5 rounded-full",
            i < count ? "bg-emerald-400" : "bg-slate-700"
          )}
        />
      ))}
    </div>
  );
}

function AvailabilityBadge({ status }: { status: "yes" | "limited" | "no" }) {
  const config = {
    yes: { icon: <Check className="w-3.5 h-3.5" />, label: "Production", color: "text-emerald-400 bg-emerald-950/50 border-emerald-500/30" },
    limited: { icon: <AlertTriangle className="w-3.5 h-3.5" />, label: "Limited", color: "text-amber-400 bg-amber-950/50 border-amber-500/30" },
    no: { icon: <X className="w-3.5 h-3.5" />, label: "Not yet", color: "text-red-400 bg-red-950/50 border-red-500/30" },
  };

  const c = config[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium px-2 py-1 rounded-md border", c.color)}>
      {c.icon}
      {c.label}
    </span>
  );
}

export function ComparisonTable() {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-700">
            <th className="text-left py-3 px-3 text-slate-400 font-medium">Method</th>
            <th className="text-center py-3 px-3 text-slate-400 font-medium">Privacy</th>
            <th className="text-center py-3 px-3 text-slate-400 font-medium">Speed</th>
            <th className="text-center py-3 px-3 text-slate-400 font-medium">Quality</th>
            <th className="text-center py-3 px-3 text-slate-400 font-medium">Available</th>
            <th className="text-left py-3 px-3 text-slate-400 font-medium hidden md:table-cell">Used By</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.method} className="border-b border-slate-800/50 hover:bg-slate-900/50 transition-colors">
              <td className="py-3 px-3 font-medium text-slate-200">{row.method}</td>
              <td className="py-3 px-3">
                <div className="flex justify-center"><RatingDots count={row.privacy} /></div>
              </td>
              <td className="py-3 px-3">
                <div className="flex justify-center"><RatingDots count={row.speed} /></div>
              </td>
              <td className="py-3 px-3">
                <div className="flex justify-center"><RatingDots count={row.quality} /></div>
              </td>
              <td className="py-3 px-3">
                <div className="flex justify-center"><AvailabilityBadge status={row.available} /></div>
              </td>
              <td className="py-3 px-3 text-slate-400 hidden md:table-cell">{row.usedBy || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex items-center gap-4 mt-3 text-xs text-slate-500">
        <div className="flex items-center gap-1.5">
          <RatingDots count={3} />
          <span>Best</span>
        </div>
        <div className="flex items-center gap-1.5">
          <RatingDots count={2} />
          <span>Good</span>
        </div>
        <div className="flex items-center gap-1.5">
          <RatingDots count={1} />
          <span>Limited</span>
        </div>
      </div>
    </div>
  );
}
