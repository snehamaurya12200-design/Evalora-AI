import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Edit3,
  Loader2,
  Printer,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { ConfirmDialog, HighlightedResponse } from './Common.tsx';
import {
  computeWeightedScore,
  FIELD_LIMITS,
  formatDateTime,
  getEffectiveScore,
  getNormalizedCriterionResults,
  getScoreColorClass,
  REVIEW_STATUS_META,
  VERDICT_META,
  type EvaluationRecord,
  type ReviewStatus,
} from '../types.ts';

interface EvaluationDetailViewProps {
  record: EvaluationRecord;
  onBack?: () => void;
  onDelete?: (id: string) => Promise<void>;
  onSave?: () => Promise<void>;
  onSaveHumanReview?: (
    id: string,
    review: {
      reviewStatus: ReviewStatus;
      humanOverallScore: number;
      humanCriterionScores: Record<string, number>;
      humanComment: string;
    }
  ) => Promise<void>;
  isUnsaved?: boolean;
  saving?: boolean;
}

export function buildEvaluationMarkdown(record: EvaluationRecord): string {
  const criterionResults = getNormalizedCriterionResults(record);
  const hasHuman = typeof record.humanOverallScore === 'number' && record.humanOverallScore >= 0;
  const lines: string[] = [
    `# Evalora AI — Evaluation Report`,
    ``,
    `**Title:** ${record.title}`,
    `**Date:** ${formatDateTime(record.createdAtMs)}`,
    `**AI-Generated Score:** ${record.overallScore}/100 (${VERDICT_META[record.verdict].label})`,
  ];
  if (hasHuman) {
    lines.push(
      `**Human-Reviewed Score:** ${record.humanOverallScore}/100 (${REVIEW_STATUS_META[record.reviewStatus || 'adjusted'].label})`
    );
  }
  lines.push(`**Strictness:** ${record.strictness}`);
  if (record.templateName) lines.push(`**Rubric Template:** ${record.templateName}`);
  if (record.modelLabel) lines.push(`**Source Label:** ${record.modelLabel}`);

  lines.push(``, `## Executive Summary`, record.summary, ``, `## Criterion Breakdown`);

  for (const item of criterionResults) {
    const humanScore = record.humanCriterionScores?.[item.key];
    const humanSuffix =
      typeof humanScore === 'number' && humanScore >= 0 ? ` (Human: ${humanScore.toFixed(1)}/10)` : '';
    lines.push(`### ${item.label} (${item.weight}% weight): ${item.score.toFixed(1)} / 10${humanSuffix}`);
    lines.push(item.reason || 'No rationale provided.');
    lines.push('');
  }

  if (record.flaggedExcerpts && record.flaggedExcerpts.length > 0) {
    lines.push(`## Flagged Response Excerpts`);
    for (const ex of record.flaggedExcerpts) {
      lines.push(`- [${ex.severity.toUpperCase()}] "${ex.quote}" — ${ex.issue}`);
    }
    lines.push('');
  }

  if (record.weaknesses.length > 0) {
    lines.push(`## Identified Weaknesses`);
    for (const item of record.weaknesses) lines.push(`- ${item}`);
    lines.push('');
  }

  if (record.suggestions.length > 0) {
    lines.push(`## Suggestions for Improvement`);
    for (const item of record.suggestions) lines.push(`- ${item}`);
    lines.push('');
  }

  if (hasHuman && record.humanComment) {
    lines.push(`## Human Reviewer Comments`, record.humanComment, ``);
  }

  lines.push(
    `## Submitted Prompt`,
    record.prompt,
    ``,
    `## Evaluated Response`,
    record.responseText,
    ``,
    `---`,
    `*Disclaimer: ${record.disclaimer}*`
  );

  return lines.join('\n');
}

export function triggerTextDownload(
  filename: string,
  content: string,
  mime = 'text/markdown;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function EvaluationDetailView({
  record,
  onBack,
  onDelete,
  onSave,
  onSaveHumanReview,
  isUnsaved = false,
  saving = false,
}: EvaluationDetailViewProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Human review state
  const criterionResults = getNormalizedCriterionResults(record);
  const hasHumanScore =
    typeof record.humanOverallScore === 'number' && record.humanOverallScore >= 0;
  const [reviewOpen, setReviewOpen] = useState(false);
  const [draftScores, setDraftScores] = useState<Record<string, number>>({});
  const [draftStatus, setDraftStatus] = useState<ReviewStatus>('agreed');
  const [draftComment, setDraftComment] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  useEffect(() => {
    const initScores: Record<string, number> = {};
    for (const item of getNormalizedCriterionResults(record)) {
      const existingHuman = record.humanCriterionScores?.[item.key];
      initScores[item.key] =
        typeof existingHuman === 'number' && existingHuman >= 0 ? existingHuman : item.score;
    }
    setDraftScores(initScores);
    setDraftStatus(
      record.reviewStatus && record.reviewStatus !== 'pending' ? record.reviewStatus : 'agreed'
    );
    setDraftComment(record.humanComment || '');
  }, [record]);

  const draftOverall = computeWeightedScore(
    criterionResults.map((c) => ({
      score: draftScores[c.key] ?? c.score,
      weight: c.weight,
    }))
  );

  const effectiveScore = getEffectiveScore(record);
  const verdict = VERDICT_META[record.verdict];
  const reviewMeta = REVIEW_STATUS_META[record.reviewStatus || 'pending'];

  const handleDownload = () => {
    const slug = record.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    triggerTextDownload(`evalora-${slug || 'report'}.md`, buildEvaluationMarkdown(record));
  };

  const handleDeleteConfirm = async () => {
    if (!onDelete) return;
    setDeleting(true);
    try {
      await onDelete(record.id);
      setConfirmOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveHumanReview) return;
    setSavingReview(true);
    setReviewError(null);
    try {
      await onSaveHumanReview(record.id, {
        reviewStatus: draftStatus,
        humanOverallScore: draftOverall,
        humanCriterionScores: draftScores,
        humanComment: draftComment.trim(),
      });
      setReviewOpen(false);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Unable to save human review.');
    } finally {
      setSavingReview(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 mb-3 cursor-pointer no-print"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          )}
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {record.title}
          </h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">{formatDateTime(record.createdAtMs)}</span>
            {record.templateName && (
              <>
                <span aria-hidden="true">·</span>
                <span>{record.templateName}</span>
              </>
            )}
            {record.modelLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span>{record.modelLabel}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="capitalize">{record.strictness} rubric</span>
            <span aria-hidden="true">·</span>
            <span className={reviewMeta.colorClass}>{reviewMeta.label}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
          {isUnsaved && onSave && (
            <button
              type="button"
              onClick={() => void onSave()}
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save to History'}
            </button>
          )}
          {!isUnsaved && onSaveHumanReview && (
            <button
              type="button"
              onClick={() => setReviewOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{hasHumanScore ? 'Update Review' : 'Review & Edit Scores'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
          {onDelete && !isUnsaved && (
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#B91C1C] dark:text-red-400 bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-700 hover:bg-[#FEF2F2] dark:hover:bg-red-950/30 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          )}
        </div>
      </div>

      {/* Score overview clearly distinguishing AI vs Human score */}
      <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6 grid grid-cols-1 md:grid-cols-[auto_1fr] gap-6 items-center">
        <div className="flex flex-wrap items-center gap-6 md:border-r md:border-[#E6E9EF] dark:md:border-slate-800 md:pr-6">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              AI-Generated Score
            </p>
            <div className="flex items-baseline gap-1">
              <span className={`text-3xl font-semibold font-mono tabular-nums ${getScoreColorClass(record.overallScore)}`}>
                {record.overallScore}
              </span>
              <span className="text-xs font-mono text-slate-400">/ 100</span>
            </div>
            <p className={`mt-1 text-xs font-medium ${verdict.colorClass}`}>{verdict.label}</p>
          </div>

          {hasHumanScore && (
            <div className="pl-6 border-l border-[#E6E9EF] dark:border-slate-800">
              <p className="text-xs font-medium text-[#2563EB] dark:text-blue-400 mb-1 flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5" />
                <span>Human-Approved</span>
              </p>
              <div className="flex items-baseline gap-1">
                <span className={`text-3xl font-semibold font-mono tabular-nums ${getScoreColorClass(effectiveScore)}`}>
                  {record.humanOverallScore}
                </span>
                <span className="text-xs font-mono text-slate-400">/ 100</span>
              </div>
              <p className={`mt-1 text-xs font-medium ${reviewMeta.colorClass}`}>
                {reviewMeta.label}
              </p>
            </div>
          )}
        </div>

        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
            Evaluation Summary
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {record.summary}
          </p>
          {hasHumanScore && record.humanComment && (
            <p className="mt-3 pt-3 border-t border-[#E6E9EF] dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <span className="font-semibold text-slate-900 dark:text-slate-200">Reviewer note:</span>{' '}
              {record.humanComment}
            </p>
          )}
        </div>
      </section>

      {/* Human review editor drawer/panel */}
      {reviewOpen && onSaveHumanReview && (
        <form
          onSubmit={(e) => void handleSubmitReview(e)}
          className="bg-white dark:bg-[#111827] border border-[#2563EB]/40 dark:border-blue-500/40 rounded-xl p-6 space-y-5 no-print"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Human Review &amp; Score Calibration
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Original AI-generated scores remain preserved for audit comparison.
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Weighted Human Score</p>
              <p className="text-xl font-mono tabular-nums font-semibold text-[#2563EB] dark:text-blue-400">
                {draftOverall} / 100
              </p>
            </div>
          </div>

          {reviewError && (
            <p role="alert" className="text-xs text-[#B91C1C] dark:text-red-400">
              {reviewError}
            </p>
          )}

          <div className="space-y-3">
            {criterionResults.map((item) => {
              const humanVal = draftScores[item.key] ?? item.score;
              return (
                <div
                  key={item.key}
                  className="flex flex-col sm:flex-row sm:items-center gap-3 py-2 border-b border-[#E6E9EF] dark:border-slate-800 last:border-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {item.label}{' '}
                      <span className="font-normal text-slate-400 font-mono">({item.weight}%)</span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      AI score: {item.score.toFixed(1)} / 10
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <input
                      type="range"
                      min={0}
                      max={10}
                      step={0.5}
                      aria-label={`Human score for ${item.label}`}
                      value={humanVal}
                      onChange={(e) => {
                        const next = Number(e.target.value);
                        setDraftScores((prev) => ({ ...prev, [item.key]: next }));
                        if (Math.abs(next - item.score) >= 0.5 && draftStatus === 'agreed') {
                          setDraftStatus('adjusted');
                        }
                      }}
                      className="w-32 accent-[#2563EB] cursor-pointer"
                    />
                    <span className="w-14 text-right text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {humanVal.toFixed(1)} / 10
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Do you agree with the AI evaluation?
            </span>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'agreed', label: 'Agree with AI' },
                  { id: 'adjusted', label: 'Partially Adjusted' },
                  { id: 'disagreed', label: 'Disagree with AI' },
                ] as Array<{ id: ReviewStatus; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDraftStatus(opt.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    draftStatus === opt.id
                      ? 'border-[#2563EB] bg-[#EFF6FF] dark:bg-blue-950/40 text-[#2563EB] dark:text-blue-400'
                      : 'border-[#E6E9EF] dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="human-comment" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Reviewer Comments
            </label>
            <textarea
              id="human-comment"
              rows={3}
              maxLength={FIELD_LIMITS.humanComment}
              value={draftComment}
              onChange={(e) => setDraftComment(e.target.value)}
              placeholder="Document why scores were approved or adjusted..."
              className="w-full rounded-lg border border-[#E6E9EF] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0F17] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setReviewOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingReview}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {savingReview ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>{savingReview ? 'Saving...' : 'Save Human Review'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Criterion breakdown */}
      <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E6E9EF] dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Criterion Breakdown
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Weighted rubric scores (0–10)
          </span>
        </div>
        <div className="divide-y divide-[#E6E9EF] dark:divide-slate-800">
          {criterionResults.map((item) => {
            const humanVal = record.humanCriterionScores?.[item.key];
            const showHuman = typeof humanVal === 'number' && humanVal >= 0 && hasHumanScore;
            const pct = Math.max(0, Math.min(100, (showHuman ? humanVal : item.score) * 10));
            return (
              <div key={item.key} className="px-6 py-5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {item.label}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-400">
                      {item.weight}% weight
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-sm font-mono tabular-nums">
                    <span className={showHuman ? 'text-slate-400 line-through text-xs' : 'font-semibold text-slate-900 dark:text-slate-100'}>
                      AI: {item.score.toFixed(1)}
                    </span>
                    {showHuman && (
                      <span className="font-semibold text-[#2563EB] dark:text-blue-400">
                        Human: {humanVal.toFixed(1)} / 10
                      </span>
                    )}
                    {!showHuman && <span className="text-slate-400">/ 10</span>}
                  </div>
                </div>
                <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      backgroundColor:
                        (showHuman ? humanVal : item.score) >= 8
                          ? '#2563EB'
                          : (showHuman ? humanVal : item.score) >= 6
                            ? '#D97706'
                            : '#DC2626',
                    }}
                  />
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {item.reason}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Weaknesses & Suggestions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Identified Weaknesses
          </h3>
          {record.weaknesses.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No major weaknesses were flagged in this evaluation.
            </p>
          ) : (
            <ul className="space-y-3">
              {record.weaknesses.map((item, idx) => (
                <li
                  key={`w-${idx}`}
                  className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed flex gap-3"
                >
                  <span className="font-mono text-xs text-slate-400 tabular-nums pt-0.5 shrink-0">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Suggestions for Improvement
          </h3>
          {record.suggestions.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No specific improvement suggestions were provided.
            </p>
          ) : (
            <ul className="space-y-3">
              {record.suggestions.map((item, idx) => (
                <li
                  key={`s-${idx}`}
                  className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed flex gap-3"
                >
                  <span className="font-mono text-xs text-[#2563EB] dark:text-blue-400 tabular-nums pt-0.5 shrink-0">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Response viewer with highlighted problematic excerpts */}
      <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Evaluated Prompt &amp; Annotated Response
          </h3>
          {record.flaggedExcerpts && record.flaggedExcerpts.length > 0 && (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {record.flaggedExcerpts.length} flagged passage
              {record.flaggedExcerpts.length === 1 ? '' : 's'} highlighted below
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Prompt</p>
            <div className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed bg-[#F7F8FA] dark:bg-[#0B0F17] rounded-lg p-4 max-h-96 overflow-y-auto">
              {record.prompt}
            </div>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              AI Response
            </p>
            <div className="bg-[#F7F8FA] dark:bg-[#0B0F17] rounded-lg p-4 max-h-96 overflow-y-auto">
              <HighlightedResponse text={record.responseText} excerpts={record.flaggedExcerpts} />
            </div>
          </div>
        </div>

        {record.flaggedExcerpts && record.flaggedExcerpts.length > 0 && (
          <div className="pt-4 border-t border-[#E6E9EF] dark:border-slate-800 space-y-2.5">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Flagged Excerpt Notes
            </p>
            {record.flaggedExcerpts.map((ex, idx) => (
              <div key={idx} className="text-xs flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-2.5">
                <span
                  className={`font-medium shrink-0 capitalize ${
                    ex.severity === 'high'
                      ? 'text-[#B91C1C] dark:text-[#F87171]'
                      : ex.severity === 'medium'
                        ? 'text-[#B45309] dark:text-[#FBBF24]'
                        : 'text-[#2563EB] dark:text-blue-400'
                  }`}
                >
                  {ex.severity}:
                </span>
                <span className="text-slate-700 dark:text-slate-200 italic">“{ex.quote}”</span>
                <span className="text-slate-500 dark:text-slate-400">— {ex.issue}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />
        <p>{record.disclaimer}</p>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Delete evaluation?"
        description={`This will permanently remove "${record.title}" and any associated human review notes from your history.`}
        confirmLabel="Delete Evaluation"
        destructive
        busy={deleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
