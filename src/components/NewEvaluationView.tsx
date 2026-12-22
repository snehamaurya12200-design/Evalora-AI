import { useEffect, useState } from 'react';
import { AlertCircle, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import { requestSingleEvaluation } from '../lib/apiClient.ts';
import { EVALUATION_SAMPLES } from '../lib/samples.ts';
import { EvaluationDetailView } from './EvaluationDetailView.tsx';
import { RubricEditor } from './RubricEditor.tsx';
import {
  buildEqualCriteriaConfig,
  CRITERION_KEYS,
  FIELD_LIMITS,
  totalCriteriaWeight,
  type ApiEvaluateResult,
  type CriterionConfig,
  type EvaluationRecord,
  type EvaluationTemplate,
  type ReviewStatus,
  type StrictnessLevel,
  type UserProfile,
} from '../types.ts';

interface NewEvaluationViewProps {
  uid: string;
  profile: UserProfile | null;
  templates: EvaluationTemplate[];
  initialTemplate?: EvaluationTemplate | null;
  onClearInitialTemplate?: () => void;
  onSaveEvaluation: (payload: {
    prompt: string;
    responseText: string;
    modelLabel: string;
    templateName?: string;
    selectedCriteria: string[];
    strictness: StrictnessLevel;
    result: ApiEvaluateResult;
  }) => Promise<EvaluationRecord>;
  onSaveHumanReview: (
    id: string,
    review: {
      reviewStatus: ReviewStatus;
      humanOverallScore: number;
      humanCriterionScores: Record<string, number>;
      humanComment: string;
    }
  ) => Promise<void>;
  onDeleteEvaluation: (id: string) => Promise<void>;
}

const PROGRESS_STAGES = [
  'Preparing weighted rubric and prompt context…',
  'Analyzing response with Gemini…',
  'Checking for problematic excerpts and gaps…',
  'Calculating weighted scores and rationale…',
];

export function NewEvaluationView({
  uid,
  profile,
  templates,
  initialTemplate,
  onClearInitialTemplate,
  onSaveEvaluation,
  onSaveHumanReview,
  onDeleteEvaluation,
}: NewEvaluationViewProps) {
  const [prompt, setPrompt] = useState('');
  const [responseText, setResponseText] = useState('');
  const [modelLabel, setModelLabel] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [templateName, setTemplateName] = useState('');
  const [criteriaConfig, setCriteriaConfig] = useState<CriterionConfig[]>(() =>
    buildEqualCriteriaConfig(
      profile?.defaultCriteria?.length ? profile.defaultCriteria : [...CRITERION_KEYS]
    )
  );
  const [strictness, setStrictness] = useState<StrictnessLevel>(profile?.strictness || 'balanced');
  const [showRubric, setShowRubric] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [progressStep, setProgressStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<EvaluationRecord | null>(null);
  const [pendingRaw, setPendingRaw] = useState<ApiEvaluateResult | null>(null);

  useEffect(() => {
    if (initialTemplate) {
      setSelectedTemplateId(initialTemplate.id);
      setTemplateName(initialTemplate.name);
      setCriteriaConfig(initialTemplate.criteria.map((c) => ({ ...c })));
      setStrictness(initialTemplate.strictness);
      setShowRubric(true);
      onClearInitialTemplate?.();
    }
  }, [initialTemplate, onClearInitialTemplate]);

  useEffect(() => {
    if (!submitting) {
      setProgressStep(0);
      return;
    }
    const timer = window.setInterval(() => {
      setProgressStep((prev) => (prev < PROGRESS_STAGES.length - 1 ? prev + 1 : prev));
    }, 1800);
    return () => window.clearInterval(timer);
  }, [submitting]);

  const handleSelectTemplate = (tplId: string) => {
    setSelectedTemplateId(tplId);
    if (!tplId) {
      setTemplateName('');
      setCriteriaConfig(
        buildEqualCriteriaConfig(
          profile?.defaultCriteria?.length ? profile.defaultCriteria : [...CRITERION_KEYS]
        )
      );
      return;
    }
    const found = templates.find((t) => t.id === tplId);
    if (found) {
      setTemplateName(found.name);
      setCriteriaConfig(found.criteria.map((c) => ({ ...c })));
      setStrictness(found.strictness);
    }
  };

  const applySample = (sampleId: string) => {
    const sample = EVALUATION_SAMPLES.find((s) => s.id === sampleId);
    if (!sample) return;
    setPrompt(sample.prompt);
    setResponseText(sample.responseText);
    setModelLabel(sample.modelLabel);
    setError(null);
  };

  const weightTotal = totalCriteriaWeight(criteriaConfig);
  const weightsValid = Math.abs(weightTotal - 100) <= 0.1;

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!prompt.trim()) {
      setError('Please enter the question or prompt to evaluate against.');
      return;
    }
    if (!responseText.trim()) {
      setError('Please paste the AI-generated response you want to evaluate.');
      return;
    }
    if (!weightsValid) {
      setShowRubric(true);
      setError(`Criterion weights must total 100% before evaluating (currently ${weightTotal}%).`);
      return;
    }

    setSubmitting(true);
    try {
      const result = await requestSingleEvaluation({
        prompt: prompt.trim(),
        responseText: responseText.trim(),
        modelLabel: modelLabel.trim(),
        templateName,
        criteriaConfig,
        strictness,
      });

      const autoSave = profile?.autoSave ?? true;
      const selectedKeys = criteriaConfig.map((c) => c.key);
      if (autoSave) {
        const saved = await onSaveEvaluation({
          prompt: prompt.trim(),
          responseText: responseText.trim(),
          modelLabel: modelLabel.trim(),
          templateName,
          selectedCriteria: selectedKeys,
          strictness,
          result,
        });
        setPendingRaw(null);
        setActiveResult(saved);
      } else {
        setPendingRaw(result);
        setActiveResult({
          id: 'unsaved',
          ownerId: uid,
          title: result.title,
          prompt: prompt.trim(),
          responseText: responseText.trim(),
          modelLabel: modelLabel.trim(),
          templateName,
          selectedCriteria: selectedKeys,
          accuracyScore: result.scores.accuracy,
          relevanceScore: result.scores.relevance,
          clarityScore: result.scores.clarity,
          completenessScore: result.scores.completeness,
          helpfulnessScore: result.scores.helpfulness,
          accuracyReason: result.reasons.accuracy,
          relevanceReason: result.reasons.relevance,
          clarityReason: result.reasons.clarity,
          completenessReason: result.reasons.completeness,
          helpfulnessReason: result.reasons.helpfulness,
          criterionResults: result.criterionResults,
          flaggedExcerpts: result.flaggedExcerpts,
          overallScore: result.overallScore,
          verdict: result.verdict,
          summary: result.summary,
          weaknesses: result.weaknesses,
          suggestions: result.suggestions,
          disclaimer: result.disclaimer,
          strictness,
          reviewStatus: 'pending',
          humanOverallScore: -1,
          createdAtMs: Date.now(),
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualSave = async () => {
    if (!pendingRaw || !activeResult) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await onSaveEvaluation({
        prompt: activeResult.prompt,
        responseText: activeResult.responseText,
        modelLabel: activeResult.modelLabel,
        templateName: activeResult.templateName,
        selectedCriteria: activeResult.selectedCriteria,
        strictness: activeResult.strictness,
        result: pendingRaw,
      });
      setPendingRaw(null);
      setActiveResult(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save evaluation.');
    } finally {
      setSaving(false);
    }
  };

  if (activeResult) {
    return (
      <EvaluationDetailView
        record={activeResult}
        isUnsaved={Boolean(pendingRaw)}
        saving={saving}
        onSave={pendingRaw ? handleManualSave : undefined}
        onSaveHumanReview={
          pendingRaw
            ? undefined
            : async (id, review) => {
                await onSaveHumanReview(id, review);
                setActiveResult((prev) =>
                  prev && prev.id === id
                    ? {
                        ...prev,
                        reviewStatus: review.reviewStatus,
                        humanOverallScore: review.humanOverallScore,
                        humanCriterionScores: review.humanCriterionScores,
                        humanComment: review.humanComment,
                        reviewedAtMs: Date.now(),
                      }
                    : prev
                );
              }
        }
        onDelete={
          pendingRaw
            ? undefined
            : async (id) => {
                await onDeleteEvaluation(id);
                setActiveResult(null);
              }
        }
        onBack={() => {
          setActiveResult(null);
          setPendingRaw(null);
        }}
      />
    );
  }

  return (
    <form onSubmit={(e) => void handleEvaluate(e)} className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            New Evaluation
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Assess an AI response using weighted criteria, custom rubrics, and automated excerpt flagging.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="text-xs text-slate-500 dark:text-slate-400">Load sample:</span>
          {EVALUATION_SAMPLES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => applySample(sample.id)}
              className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-700 hover:border-[#2563EB] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {sample.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 text-sm text-[#B91C1C] dark:text-red-400 bg-[#FEF2F2] dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-xl px-4 py-3"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {submitting && (
        <div
          role="status"
          className="bg-[#EFF6FF] dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 rounded-xl p-4 flex items-center gap-3"
        >
          <Loader2 className="w-4 h-4 animate-spin text-[#2563EB] dark:text-blue-400 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {PROGRESS_STAGES[progressStep]}
            </p>
            <div className="mt-2 h-1.5 w-full bg-blue-200/60 dark:bg-blue-900/40 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#2563EB] rounded-full transition-all duration-500"
                style={{ width: `${((progressStep + 1) / PROGRESS_STAGES.length) * 100}%` }}
              />
            </div>
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6 space-y-6">
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label htmlFor="eval-prompt" className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Prompt or Question
            </label>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {prompt.length} / {FIELD_LIMITS.prompt}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
            Provide the exact instruction, constraints, or user question given to the model.
          </p>
          <textarea
            id="eval-prompt"
            rows={4}
            maxLength={FIELD_LIMITS.prompt}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Enter the original prompt or question..."
            className="w-full rounded-lg border border-[#E6E9EF] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label htmlFor="eval-response" className="text-sm font-medium text-slate-900 dark:text-slate-100">
              AI-Generated Response
            </label>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {responseText.length} / {FIELD_LIMITS.response}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
            Paste the full answer to analyze. Large responses up to 16,000 characters are supported.
          </p>
          <textarea
            id="eval-response"
            rows={8}
            maxLength={FIELD_LIMITS.response}
            value={responseText}
            onChange={(e) => setResponseText(e.target.value)}
            placeholder="Paste the AI-generated answer..."
            className="w-full rounded-lg border border-[#E6E9EF] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-[#E6E9EF] dark:border-slate-800">
          <div>
            <label htmlFor="eval-template" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Rubric Template
            </label>
            <select
              id="eval-template"
              value={selectedTemplateId}
              onChange={(e) => handleSelectTemplate(e.target.value)}
              className="w-full rounded-lg border border-[#E6E9EF] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0F17] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            >
              <option value="">Default Rubric</option>
              {templates.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name} ({tpl.criteria.length} criteria)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="eval-model-label" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Source Label <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <input
              id="eval-model-label"
              type="text"
              maxLength={FIELD_LIMITS.label}
              value={modelLabel}
              onChange={(e) => setModelLabel(e.target.value)}
              placeholder="e.g., Support Draft v2"
              className="w-full rounded-lg border border-[#E6E9EF] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0F17] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Scoring Strictness
            </span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(['lenient', 'balanced', 'strict'] as StrictnessLevel[]).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setStrictness(level)}
                  className={`flex-1 py-1 px-2 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    strictness === level
                      ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Collapsible inline rubric weights & custom criteria editor */}
        <div className="pt-2 border-t border-[#E6E9EF] dark:border-slate-800">
          <button
            type="button"
            onClick={() => setShowRubric((prev) => !prev)}
            className="w-full flex items-center justify-between py-1 text-left cursor-pointer"
          >
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Customize Criteria &amp; Weights
              </span>
              <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {criteriaConfig.length} criteria · Total {weightTotal}%
              </span>
            </div>
            {showRubric ? (
              <ChevronUp className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            )}
          </button>

          {showRubric && (
            <div className="mt-4">
              <RubricEditor criteria={criteriaConfig} onChange={setCriteriaConfig} compact />
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg leading-relaxed">
          Automated evaluations are AI-generated estimates and can be reviewed or adjusted by a human after completion.
        </p>
        <button
          type="submit"
          disabled={submitting || !weightsValid}
          className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{submitting ? 'Evaluating...' : 'Evaluate Response'}</span>
        </button>
      </div>
    </form>
  );
}
