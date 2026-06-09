"use client";

import React, { useState, useCallback } from "react";
import { processEnhanced } from "@/lib/privacy-innovations";
import type { PrivacyLevel } from "@/lib/privacy-layer";
import type { EnhancedProcessResponse, PersonaId } from "@/lib/privacy-innovations";
import { useRateLimit } from "@/hooks/useRateLimit";
import { PrivacyBadge } from "@/components/privacy-badge";
import { SensitivityMeter } from "@/components/sensitivity-meter";
import { PrivacySteps } from "@/components/privacy-steps";
import { ArchitectureDiagram } from "@/components/architecture-diagram";
import { ComparisonTable } from "@/components/comparison-table";
import { LocalLLMIntegration } from "@/components/local-llm-integration";
import { BuildRoadmap } from "@/components/build-roadmap";
import { SpeedInnovations } from "@/components/speed-innovations";
import { CoreInnovation } from "@/components/core-innovation";
import { cn } from "@/lib/utils";
import {
  Shield,
  BrainCircuit,
  Send,
  Loader2,
  FileText,
  CreditCard,
  Lock,
  Newspaper,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Check,
  X,
  AlertTriangle,
  Globe,
  Stethoscope,
  Code,
  Coffee,
  Building,
  FlaskConical,
  Fingerprint,
  Eye,
  EyeOff,
  ScanEye,
  Replace,
} from "lucide-react";

const SAMPLE_REQUESTS = [
  {
    label: "Medical Record",
    icon: <Shield className="w-4 h-4" />,
    request: "Analyze this patient medical record",
    data: "Patient ID: 12345\nDiagnosis: Type 2 Diabetes\nMedications: Metformin 500mg\nLab Results: HbA1c 8.2%, Fasting Glucose 145mg/dL\nSymptoms: Fatigue, increased thirst, blurred vision\nTreatment Plan: Lifestyle modification + medication",
  },
  {
    label: "Financial Statement",
    icon: <CreditCard className="w-4 h-4" />,
    request: "Review this quarterly financial report",
    data: "Q1 2026 Revenue: $12.4M\nNet Income: $2.1M\nBank Account: ****4521\nRouting: ****1234\nSalaries: $4.2M\nInvestments: $8M in Series C\nTax liability: $890K\nForecast: 15% growth Q2",
  },
  {
    label: "Legal Contract",
    icon: <FileText className="w-4 h-4" />,
    request: "Review this NDA draft",
    data: "NON-DISCLOSURE AGREEMENT\nBetween: ABC Corp and XYZ Ventures\nConfidential Information: Trade secrets, product roadmap, customer list\nAttorney-client privilege applies\nTerm: 5 years\nBreach penalty: $5M\nInternal use only - do not distribute",
  },
  {
    label: "Public News",
    icon: <Newspaper className="w-4 h-4" />,
    request: "Summarize this news article",
    data: "Apple announces new AI features for iPhone 17\nThe update includes on-device LLM processing\nRelease date: September 2026\nPublic announcement made at WWDC\nAvailable to all iOS users\nMarketing campaign starts next month",
  },
  {
    label: "Business Strategy",
    icon: <Globe className="w-4 h-4" />,
    request: "Analyze our competitive strategy",
    data: "Internal board meeting minutes\nStrategy: Acquire competitor DeltaSoft within 18 months\nBudget allocated: $500M\nConfidential - internal only\nBoard approval: 7-1 vote\nDue diligence starts Q3\nCannot disclose to public markets until SEC filing",
  },
  {
    label: "API Keys",
    icon: <Lock className="w-4 h-4" />,
    request: "Check these API credentials for issues",
    data: "AWS Access Key: AKIAIOSFODNN7EXAMPLE\nSecret: wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY\nGitHub Token: ghp_xxxxxxxxxxxxEXAMPLE\nDatabase password: SuperSecret123!\nVPN config: internal-vpn-config.json",
  },
];

const PRIVACY_LEVELS: { value: PrivacyLevel | "AUTO"; label: string }[] = [
  { value: "AUTO", label: "Auto-Select (AI)" },
  { value: "MAXIMUM", label: "Maximum - Local Model" },
  { value: "HIGH", label: "High - Split Learning" },
  { value: "MEDIUM", label: "Medium - TEE" },
  { value: "STANDARD", label: "Standard - Differential Privacy" },
  { value: "LOW", label: "Low - Regular Cloud" },
];

export default function Home() {
  const [request, setRequest] = useState("");
  const [data, setData] = useState("");
  const [overrideLevel, setOverrideLevel] = useState<PrivacyLevel | "AUTO">("AUTO");
  const [personaId, setPersonaId] = useState<PersonaId>("auto");
  const [useSynthetic, setUseSynthetic] = useState(false);
  const [enableWatermark, setEnableWatermark] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<EnhancedProcessResponse | null>(null);

  const { checkRateLimit } = useRateLimit({ maxRequests: 10, windowMs: 60000 });
  const [showArchitecture, setShowArchitecture] = useState(false);
  const [showComparison, setShowComparison] = useState(false);
  const [showSynthetic, setShowSynthetic] = useState(false);
  const [showWatermark, setShowWatermark] = useState(false);
  const [showLocalLLM, setShowLocalLLM] = useState(false);
  const [showBuildRoadmap, setShowBuildRoadmap] = useState(false);
  const [showSpeedInnovations, setShowSpeedInnovations] = useState(false);

  const handleProcess = useCallback(async () => {
    if (!request.trim()) return;

    const { isAllowed, remainingRequests } = checkRateLimit();
    if (!isAllowed) {
      setError(`Rate limit reached. You can make 10 requests per minute. Please wait a moment.`);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await processEnhanced({
        request,
        data: data || undefined,
        overrideLevel: overrideLevel === "AUTO" ? undefined : overrideLevel,
        personaId,
        useSyntheticSubstitution: useSynthetic,
        enableWatermark,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An unexpected error occurred");
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, [request, data, overrideLevel, personaId, useSynthetic, enableWatermark, checkRateLimit]);

  const handleSample = useCallback((sample: typeof SAMPLE_REQUESTS[number]) => {
    setRequest(sample.request);
    setData(sample.data);
    setResult(null);
  }, []);

  return (
    <div className="min-h-screen bg-slate-950">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-gradient-to-br from-sky-500 to-blue-600">
              <Shield className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white leading-tight">VA Stack</h1>
              <p className="text-xs text-slate-400">Multi-Layer Privacy Architecture</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 hidden sm:inline">5 Privacy Levels</span>
            <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-950/40 border border-emerald-500/20">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[10px] font-medium text-emerald-400">Active</span>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-8">
        {/* Hero */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-950/40 border border-sky-500/20 text-sky-400 text-xs font-medium">
            <Sparkles className="w-3.5 h-3.5" />
            AI-Powered Automatic Privacy Selection
          </div>
          <h2 className="text-3xl sm:text-4xl font-bold text-white">
            Privacy That Adapts to Your Data
          </h2>
          <p className="text-slate-400 max-w-2xl mx-auto text-sm sm:text-base leading-relaxed">
            Our multi-layer architecture automatically selects the optimal privacy method
            based on content sensitivity — from local on-device processing to secure cloud enclaves.
          </p>
        </div>

        {/* Core Innovation */}
        <div className="max-w-3xl mx-auto">
          <CoreInnovation />
        </div>

        {/* Input Section */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <label className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <BrainCircuit className="w-4 h-4 text-sky-400" />
              What would you like to analyze?
            </label>
          </div>

          <input
            type="text"
            value={request}
            onChange={(e) => setRequest(e.target.value)}
            placeholder="e.g., Analyze this medical record..."
            className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/50 focus:border-sky-500/50 transition-all text-sm"
          />

          <textarea
            value={data}
            onChange={(e) => setData(e.target.value)}
            placeholder="Paste your document, data, or content here..."
            rows={5}
            className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/50 focus:border-sky-500/50 transition-all text-sm resize-none"
          />

          {/* Sample presets */}
          <div className="flex flex-wrap gap-2">
            <span className="text-xs text-slate-500 self-center mr-1">Samples:</span>
            {SAMPLE_REQUESTS.map((sample) => (
              <button
                key={sample.label}
                onClick={() => handleSample(sample)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs text-slate-300 hover:bg-slate-700 hover:border-slate-600 transition-colors"
              >
                {sample.icon}
                {sample.label}
              </button>
            ))}
          </div>

          {/* Innovation Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-800/50">
            {/* Persona Selector */}
            <div className="space-y-2">
              <label className="text-xs text-slate-400 flex items-center gap-1.5">
                <BrainCircuit className="w-3.5 h-3.5" />
                Privacy Persona
              </label>
              <select
                value={personaId}
                onChange={(e) => setPersonaId(e.target.value as PersonaId)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/50"
              >
                <option value="auto">Auto-Detect Role</option>
                <option value="doctor">Healthcare (HIPAA)</option>
                <option value="developer">Developer (Secrets)</option>
                <option value="journalist">Journalist (Sources)</option>
                <option value="casual">Casual (Everyday)</option>
                <option value="enterprise">Enterprise (Compliance)</option>
                <option value="researcher">Researcher (IRB)</option>
              </select>
            </div>

            {/* Synthetic Substitution Toggle */}
            <div className="space-y-2">
              <label className="text-xs text-slate-400 flex items-center gap-1.5">
                <Replace className="w-3.5 h-3.5" />
                Synthetic Substitution
              </label>
              <button
                onClick={() => setUseSynthetic(!useSynthetic)}
                className={cn(
                  "w-full flex items-center justify-between px-3 py-2 rounded-lg border text-xs font-medium transition-all",
                  useSynthetic
                    ? "bg-emerald-950/40 border-emerald-500/30 text-emerald-400"
                    : "bg-slate-950 border-slate-700 text-slate-400 hover:border-slate-600"
                )}
              >
                <span className="flex items-center gap-2">
                  {useSynthetic ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                  {useSynthetic ? "Replace PII with fakes" : "Off — send as-is"}
                </span>
                {useSynthetic ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>

            {/* Watermark Toggle */}
            <div className="space-y-2">
              <label className="text-xs text-slate-400 flex items-center gap-1.5">
                <Fingerprint className="w-3.5 h-3.5" />
                Output Watermark
              </label>
              <button
                onClick={() => setEnableWatermark(!enableWatermark)}
                className={cn(
                  "w-full flex items-center justify-between px-3 py-2 rounded-lg border text-xs font-medium transition-all",
                  enableWatermark
                    ? "bg-sky-950/40 border-sky-500/30 text-sky-400"
                    : "bg-slate-950 border-slate-700 text-slate-400 hover:border-slate-600"
                )}
              >
                <span className="flex items-center gap-2">
                  {enableWatermark ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                  {enableWatermark ? "Invisible ID embedded" : "Off — no tracking"}
                </span>
                {enableWatermark ? <ScanEye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Privacy override */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 pt-2">
            <label className="text-xs text-slate-400 shrink-0">Privacy Level Override:</label>
            <select
              value={overrideLevel}
              onChange={(e) => setOverrideLevel(e.target.value as PrivacyLevel | "AUTO")}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/50"
            >
              {PRIVACY_LEVELS.map((l) => (
                <option key={l.value} value={l.value}>{l.label}</option>
              ))}
            </select>
          </div>

          <button
            onClick={handleProcess}
            disabled={loading || !request.trim()}
            className={cn(
              "w-full flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold transition-all",
              loading || !request.trim()
                ? "bg-slate-800 text-slate-500 cursor-not-allowed"
                : "bg-gradient-to-r from-sky-600 to-blue-600 text-white hover:from-sky-500 hover:to-blue-500 shadow-lg shadow-sky-900/20"
            )}
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            {loading ? "Analyzing & Selecting Privacy Method..." : "Process with Privacy Layer"}
          </button>
        </div>

        {/* Error Banner */}
        {error && (
          <div className="flex items-start gap-3 p-4 rounded-xl bg-red-950/40 border border-red-500/30" role="alert" aria-live="assertive">
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-red-400">Processing Error</p>
              <p className="text-xs text-red-300 mt-1">{error}</p>
            </div>
            <button
              onClick={() => setError(null)}
              className="ml-auto text-red-400 hover:text-red-300 transition-colors"
              aria-label="Dismiss error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Results */}
        {result && (
          <div className="space-y-4 animate-slide-up">
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-bold text-white">Privacy Analysis Result</h3>
              {result.privacy.level !== result.analysis.recommendedLevel && (
                <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-amber-950/40 border border-amber-500/20 text-amber-400">
                  User Override
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Sensitivity Card */}
              <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                    <BrainCircuit className="w-4 h-4 text-sky-400" />
                    Sensitivity Detection
                  </h4>
                </div>

                <SensitivityMeter score={result.analysis.sensitivityScore} />

                <div className="space-y-2">
                  <p className="text-xs text-slate-500 font-medium uppercase tracking-wide">Detected Keywords</p>
                  <div className="flex flex-wrap gap-1.5">
                    {result.analysis.keywords.slice(0, 12).map((kw) => (
                      <span key={kw} className="px-2 py-0.5 rounded-md bg-slate-800 text-[11px] text-slate-300 border border-slate-700">
                        {kw}
                      </span>
                    ))}
                    {result.analysis.keywords.length > 12 && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-800 text-[11px] text-slate-400 border border-slate-700">
                        +{result.analysis.keywords.length - 12} more
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs text-slate-500 font-medium uppercase tracking-wide">Reasons</p>
                  {result.analysis.reasons.map((reason, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-slate-300">
                      <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      {reason}
                    </div>
                  ))}
                </div>
              </div>

              {/* Privacy Method Card */}
              <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-slate-200">Selected Privacy Method</h4>
                  <PrivacyBadge level={result.privacy.level} />
                </div>

                <div className="p-4 rounded-lg border" style={{ borderColor: result.privacy.color + "40", backgroundColor: result.privacy.color + "10" }}>
                  <p className="text-sm font-bold" style={{ color: result.privacy.color }}>{result.privacy.method}</p>
                  <p className="text-xs text-slate-400 mt-1">{result.privacy.description}</p>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">{result.privacy.explanation}</p>

                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                    <p className="text-[10px] text-slate-500 uppercase tracking-wide">Speed</p>
                    <p className="text-sm font-semibold text-slate-200">{result.privacy.processingTime}</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                    <p className="text-[10px] text-slate-500 uppercase tracking-wide">Quality</p>
                    <p className="text-sm font-semibold text-slate-200">{result.privacy.quality}</p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <FeatureRow label="Data never leaves device" value={result.privacy.dataNeverLeavesDevice} />
                  <FeatureRow label="Cloud sees raw data" value={result.privacy.cloudSeesRawData} invert />
                  <FeatureRow label="Hardware-enforced security" value={result.privacy.hardwareEnforced} />
                  <FeatureRow label="Mathematically provable privacy" value={result.privacy.mathematicallyProvable} />
                </div>
              </div>

              {/* Simulated Result */}
              <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 space-y-4">
                <h4 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-sky-400" />
                  Simulated AI Result
                </h4>
                <div className="p-4 rounded-lg bg-slate-950 border border-slate-800 text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                  {result.simulatedResult}
                </div>
                <div className="p-3 rounded-lg bg-sky-950/20 border border-sky-500/20">
                  <p className="text-[11px] text-sky-400 leading-relaxed">
                    This is a demonstration. In production, the selected privacy method would be applied to your actual AI processing pipeline.
                  </p>
                </div>
              </div>
            </div>

            {/* Persona Result Card */}
            {result.persona && (
              <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 space-y-4 animate-slide-up">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                    <Stethoscope className="w-4 h-4 text-violet-400" />
                    Privacy Persona
                  </h4>
                  <span className={cn(
                    "text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded",
                    result.persona.detected
                      ? "bg-violet-950/40 border border-violet-500/30 text-violet-400"
                      : "bg-slate-800 text-slate-400"
                  )}>
                    {result.persona.detected ? "Auto-Detected" : "Manual"}
                  </span>
                </div>
                <div className="p-4 rounded-lg bg-slate-950 border border-slate-800 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-violet-950/40 border border-violet-500/30 flex items-center justify-center">
                      {result.persona.id === "doctor" && <Stethoscope className="w-5 h-5 text-violet-400" />}
                      {result.persona.id === "developer" && <Code className="w-5 h-5 text-violet-400" />}
                      {result.persona.id === "journalist" && <Newspaper className="w-5 h-5 text-violet-400" />}
                      {result.persona.id === "casual" && <Coffee className="w-5 h-5 text-violet-400" />}
                      {result.persona.id === "enterprise" && <Building className="w-5 h-5 text-violet-400" />}
                      {result.persona.id === "researcher" && <FlaskConical className="w-5 h-5 text-violet-400" />}
                      {result.persona.id === "auto" && <BrainCircuit className="w-5 h-5 text-violet-400" />}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-200">{result.persona.label}</p>
                      {result.persona.detected && (
                        <p className="text-[10px] text-slate-400">Confidence: {result.persona.confidence}%</p>
                      )}
                    </div>
                  </div>
                  {result.persona.appliedRules.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[10px] text-slate-500 uppercase tracking-wide">Applied Hard Rules</p>
                      {result.persona.appliedRules.map((rule, i) => (
                        <div key={i} className="flex items-start gap-2 text-xs text-slate-300">
                          <Check className="w-3.5 h-3.5 text-violet-400 shrink-0 mt-0.5" />
                          {rule.description}
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="text-xs text-slate-400 leading-relaxed">{result.persona.ruleExplanation}</p>
                </div>
              </div>
            )}

            {/* Synthetic Substitution Result */}
            {result.syntheticSubstitution && (
              <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 space-y-4 animate-slide-up">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                    <Replace className="w-4 h-4 text-emerald-400" />
                    Synthetic Substitution
                  </h4>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-950/40 border border-emerald-500/30 text-emerald-400">
                    {result.syntheticSubstitution.entityCount} entities replaced
                  </span>
                </div>

                <div className="space-y-2">
                  <button
                    onClick={() => setShowSynthetic(!showSynthetic)}
                    className="text-xs text-sky-400 hover:text-sky-300 flex items-center gap-1 transition-colors"
                  >
                    {showSynthetic ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    {showSynthetic ? "Hide entity map" : "Show entity map"}
                  </button>
                  {showSynthetic && (
                    <div className="space-y-2 animate-slide-up">
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-slate-700">
                              <th className="text-left py-2 text-slate-500">Type</th>
                              <th className="text-left py-2 text-slate-500">Original</th>
                              <th className="text-left py-2 text-slate-500">Synthetic</th>
                            </tr>
                          </thead>
                          <tbody>
                            {result.syntheticSubstitution.mappings.map((m, i) => (
                              <tr key={i} className="border-b border-slate-800/50">
                                <td className="py-2">
                                  <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px] uppercase">{m.type}</span>
                                </td>
                                <td className="py-2 text-red-400 font-mono">{m.original}</td>
                                <td className="py-2 text-emerald-400 font-mono">{m.synthetic}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <p className="text-[10px] text-slate-500 uppercase tracking-wide">Stats Preserved</p>
                  {result.syntheticSubstitution.statsPreserved.map((stat, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-slate-300">
                      <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      {stat}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Watermark Result */}
            {result.watermark && (
              <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 space-y-4 animate-slide-up">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                    <Fingerprint className="w-4 h-4 text-sky-400" />
                    Output Watermark
                  </h4>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-sky-950/40 border border-sky-500/30 text-sky-400">
                    Embedded
                  </span>
                </div>

                <div className="p-4 rounded-lg bg-slate-950 border border-slate-800 space-y-3">
                  <p className="text-xs text-slate-300">{result.watermark.humanReadable}</p>
                  <div className="flex items-center gap-3 text-[10px] text-slate-500">
                    <span>Encoded: {result.watermark.encodedLength} zero-width chars</span>
                    <span>|</span>
                    <span>Invisible to human eye</span>
                  </div>
                </div>

                <div>
                  <button
                    onClick={() => setShowWatermark(!showWatermark)}
                    className="text-xs text-sky-400 hover:text-sky-300 flex items-center gap-1 transition-colors"
                  >
                    {showWatermark ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    {showWatermark ? "Hide detection demo" : "Show detection demo"}
                  </button>
                  {showWatermark && (
                    <div className="mt-3 p-4 rounded-lg bg-slate-950 border border-slate-800 space-y-2 animate-slide-up">
                      <p className="text-[10px] text-slate-500 uppercase tracking-wide">Watermark Detection Test</p>
                      <p className="text-xs text-slate-400">
                        The response above contains invisible zero-width characters encoding:
                      </p>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="p-2 rounded bg-slate-800/50">
                          <p className="text-slate-500">Privacy Level</p>
                          <p className="text-sky-400 font-medium">{result.watermark.metadata.privacyLevel}</p>
                        </div>
                        <div className="p-2 rounded bg-slate-800/50">
                          <p className="text-slate-500">Query Hash</p>
                          <p className="text-sky-400 font-medium">{result.watermark.metadata.queryHash.slice(0, 8)}...</p>
                        </div>
                        <div className="p-2 rounded bg-slate-800/50">
                          <p className="text-slate-500">Timestamp</p>
                          <p className="text-sky-400 font-medium">{new Date(result.watermark.metadata.timestamp).toLocaleTimeString()}</p>
                        </div>
                        <div className="p-2 rounded bg-slate-800/50">
                          <p className="text-slate-500">User Fingerprint</p>
                          <p className="text-sky-400 font-medium">{result.watermark.metadata.userFingerprint.slice(0, 6)}...</p>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-2">
                        If this output is leaked, the watermark allows tracing back to the exact query, user, and time.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Processing Steps */}
            <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5">
              <h4 className="text-sm font-semibold text-slate-200 mb-4">Processing Pipeline</h4>
              <PrivacySteps steps={result.privacy.steps} />
            </div>
          </div>
        )}

        {/* Architecture Section */}
        <div className="border-t border-slate-800 pt-8">
          <button
            onClick={() => setShowArchitecture(!showArchitecture)}
            className="flex items-center gap-2 text-lg font-bold text-white hover:text-sky-400 transition-colors"
          >
            {showArchitecture ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
            Multi-Layer Privacy Architecture
          </button>
          {showArchitecture && (
            <div className="mt-4 max-w-2xl mx-auto animate-slide-up">
              <ArchitectureDiagram />
            </div>
          )}
        </div>

        {/* Comparison Section */}
        <div className="border-t border-slate-800 pt-8">
          <button
            onClick={() => setShowComparison(!showComparison)}
            className="flex items-center gap-2 text-lg font-bold text-white hover:text-sky-400 transition-colors"
          >
            {showComparison ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
            Technology Comparison
          </button>
          {showComparison && (
            <div className="mt-4 bg-slate-900/60 border border-slate-800 rounded-xl p-5 animate-slide-up">
              <ComparisonTable />
            </div>
          )}
        </div>

        {/* Local LLM Integration */}
        <div className="border-t border-slate-800 pt-8">
          <button
            onClick={() => setShowLocalLLM(!showLocalLLM)}
            className="flex items-center gap-2 text-lg font-bold text-white hover:text-sky-400 transition-colors"
          >
            {showLocalLLM ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
            Local LLM Integration
          </button>
          {showLocalLLM && (
            <div className="mt-4 max-w-3xl animate-slide-up">
              <div className="p-4 rounded-lg bg-slate-900/60 border border-slate-800 mb-4">
                <p className="text-sm text-slate-300 leading-relaxed">
                  The MAXIMUM privacy level requires an on-device LLM. Below are three proven approaches for integrating
                  <span className="text-emerald-400 font-medium"> llama.cpp </span>
                  with your application — the same runtime powering most local AI apps today (Karpathy-approved, actively maintained).
                </p>
                <div className="flex flex-wrap gap-2 mt-3">
                  <span className="text-[10px] px-2 py-1 rounded bg-emerald-950/40 border border-emerald-500/20 text-emerald-400">llama.cpp</span>
                  <span className="text-[10px] px-2 py-1 rounded bg-blue-950/40 border border-blue-500/20 text-blue-400">GGUF</span>
                  <span className="text-[10px] px-2 py-1 rounded bg-violet-950/40 border border-violet-500/20 text-violet-400">Phi-3 Mini</span>
                  <span className="text-[10px] px-2 py-1 rounded bg-amber-950/40 border border-amber-500/20 text-amber-400">Quantization (Q4)</span>
                </div>
              </div>
              <LocalLLMIntegration />
            </div>
          )}
        </div>

        {/* Speed Innovations */}
        <div className="border-t border-slate-800 pt-8">
          <button
            onClick={() => setShowSpeedInnovations(!showSpeedInnovations)}
            className="flex items-center gap-2 text-lg font-bold text-white hover:text-sky-400 transition-colors"
          >
            {showSpeedInnovations ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
            Speed vs Privacy: Before & After
          </button>
          {showSpeedInnovations && (
            <div className="mt-4 max-w-3xl animate-slide-up">
              <div className="p-4 rounded-lg bg-slate-900/60 border border-slate-800 mb-4">
                <p className="text-sm text-slate-300 leading-relaxed">
                  How much faster does each privacy level get with the revised build order? Compare baseline latency against
                  optimized latency using <span className="text-emerald-400 font-medium">warm models</span>,{" "}
                  <span className="text-sky-400 font-medium">speculative execution</span>, and{" "}
                  <span className="text-violet-400 font-medium">tiny classifiers</span>.
                </p>
              </div>
              <SpeedInnovations />
            </div>
          )}
        </div>

        {/* Build Roadmap */}
        <div className="border-t border-slate-800 pt-8">
          <button
            onClick={() => setShowBuildRoadmap(!showBuildRoadmap)}
            className="flex items-center gap-2 text-lg font-bold text-white hover:text-sky-400 transition-colors"
          >
            {showBuildRoadmap ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
            Implementation Roadmap (Revised Priority)
          </button>
          {showBuildRoadmap && (
            <div className="mt-4 max-w-3xl animate-slide-up">
              <div className="p-4 rounded-lg bg-slate-900/60 border border-slate-800 mb-4">
                <p className="text-sm text-slate-300 leading-relaxed">
                  Pragmatic build order based on effort, impact, and risk. Build what gives the biggest wins first.
                  Defer fragile tech. Remove anti-patterns. Revisit complex features after the foundation is solid.
                </p>
                <div className="flex flex-wrap gap-2 mt-3">
                  <span className="text-[10px] px-2 py-1 rounded bg-emerald-950/40 border border-emerald-500/20 text-emerald-400">Build First: Rule Engine</span>
                  <span className="text-[10px] px-2 py-1 rounded bg-blue-950/40 border border-blue-500/20 text-blue-400">Build Second: Warm Model</span>
                  <span className="text-[10px] px-2 py-1 rounded bg-sky-950/40 border border-sky-500/20 text-sky-400">Build Third: Speculative</span>
                  <span className="text-[10px] px-2 py-1 rounded bg-violet-950/40 border border-violet-500/20 text-violet-400">Build Fourth: Tiny Classifier</span>
                </div>
              </div>
              <BuildRoadmap />
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="border-t border-slate-800 pt-8 pb-12 text-center">
          <div className="flex items-center justify-center gap-2 mb-3">
            <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-gradient-to-br from-sky-500 to-blue-600">
              <Shield className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-white">VA Stack</span>
          </div>
          <p className="text-xs text-slate-500 max-w-lg mx-auto">
            Multi-Layer Privacy Architecture: Local Models (llama.cpp + GGUF), Split Learning, TEE, Differential Privacy,
            Privacy Personas, Synthetic Substitution, and Watermarked Outputs with AI-powered automatic sensitivity detection.
          </p>
          <p className="text-xs text-slate-600 mt-4">Privacy Innovation &mdash; May 2026</p>
        </footer>
      </main>
    </div>
  );
}

function FeatureRow({ label, value, invert }: { label: string; value: boolean; invert?: boolean }) {
  const effective = invert ? !value : value;
  return (
    <div className="flex items-center justify-between text-xs">
      <span className="text-slate-400">{label}</span>
      {effective ? (
        <span className="inline-flex items-center gap-1 text-emerald-400">
          <Check className="w-3.5 h-3.5" /> Yes
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 text-slate-500">
          <X className="w-3.5 h-3.5" /> No
        </span>
      )}
    </div>
  );
}
