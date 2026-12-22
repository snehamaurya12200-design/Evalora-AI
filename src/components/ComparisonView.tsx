import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Printer,
  Trash2,
} from 'lucide-react';
import { requestComparison } from '../lib/apiClient.ts';
import { COMPARISON_SAMPLES } from '../lib/samples.ts';
import { ConfirmDialog } from './Common.tsx';
import { triggerTextDownload } from './EvaluationDetailView.tsx';
import { RubricEditor } from './RubricEditor.tsx';
import {
  buildEqualCriteriaConfig,
  CRITERION_KEYS,
  FIELD_LIMITS,
  formatDateTime,
  getNormalizedComparisonResults,
  getScoreColorClass,
  totalCriteriaWeight,
  type ApiCompareResult,
  type ComparisonRecord,
  type CriterionConfig,
  type EvaluationTemplate,
  type StrictnessLevel,
  type UserProfile,
} from '../types.ts';

export function buildComparisonMarkdown(record: ComparisonRecord): string {
  const results = getNormalizedComparisonResults(record);
  const winnerLabel =
    record.winner === 'tie' ? 'Tie' : record.winner === 'A' ? record.labelA : record.labelB;
  const lines: string[] = [
    `# Evalora AI — Comparison Report`,
    ``,
    `**Title:** ${record.title}`,
    `**Date:** ${formatDateTime(record.createdAtMs)}`,
    `**Outcome:** ${winnerLabel}`,
    `**${record.labelA} Overall:** ${record.overallScoreA}/100`,
    `**${record.labelB} Overall:** ${record.overallScoreB}/100`,
  ];
  if (record.templateName) lines.push(`**Rubric Template:** ${record.templateName}`);
  if (record.humanPick) {
    const pickLabel =
      record.humanPick === 'tie' ? 'Tie' : record.humanPick === 'A' ? record.labelA : record.labelB;
    lines.push(`**Human Blind Pick:** ${pickLabel}`);
  }
  lines.push(
    ``,
    `## Why ${winnerLabel === 'Tie' ? 'Both Performed Equally' : `${winnerLabel} Performed Better`}`,
    record.winnerReason,
    ``,
    `## Summary`,
    record.summary,
    ``,
    `## Side-by-Side Scores`,
    `| Criterion | Weight | ${record.labelA} | ${record.labelB} |`,
    `| --- | ---: | ---: | ---: |`
  );

  for (const row of results) {
    lines.push(`| ${row.label} | ${row.weight}% | ${row.scoreA.toFixed(1)}/10 | ${row.scoreB.toFixed(1)}/10 |`);
  }

  lines.push(
    ``,
    `## ${record.labelA} Strengths`,
    ...record.strengthsA.map((s) => `- ${s}`),
    ``,
    `## ${record.labelA} Weaknesses`,
    ...record.weaknessesA.map((s) => `- ${s}`),
    ``,
    `## ${record.labelB} Strengths`,
    ...record.strengthsB.map((s) => `- ${s}`),
    ``,
    `## ${record.labelB} Weaknesses`,
    ...record.weaknessesB.map((s) => `- ${s}`),
    ``,
    `## Prompt`,
    record.prompt,
    ``,
    `---`,
    `*Disclaimer: ${record.disclaimer}*`
  );

  return lines.join('\n');
}

interface ComparisonDetailViewProps {
  record: ComparisonRecord;
  onBack?: () => void;
  onDelete?: (id: string) => Promise<void>;
  onSave?: () => Promise<void>;
  onSaveHumanPick?: (id: string, pick: 'A' | 'B' | 'tie') => Promise<void>;
  isUnsaved?: boolean;
  saving?: boolean;
}

export function ComparisonDetailView({
  record,
  onBack,
  onDelete,
  onSave,
  onSaveHumanPick,
  isUnsaved = false,
  saving = false,
}: ComparisonDetailViewProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [revealed, setRevealed] = useState(!record.blindMode || Boolean(record.humanPick));
  const [savingPick, setSavingPick] = useState(false);

  const results = getNormalizedComparisonResults(record);
  const displayA = revealed ? record.labelA : 'Candidate 1';
  const displayB = revealed ? record.labelB : 'Candidate 2';
  const winnerLabel =
    record.winner === 'tie' ? 'Tie' : record.winner === 'A' ? displayA : displayB;

  const chartData = results.map((row) => ({
    criterion: row.label,
    scoreA: row.scoreA,
    scoreB: row.scoreB,
    weight: row.weight,
  }));

  const handleVote = async (pick: 'A' | 'B' | 'tie') => {
    if (!onSaveHumanPick || isUnsaved) {
      setRevealed(true);
      return;
    }
    setSavingPick(true);
    try {
      await onSaveHumanPick(record.id, pick);
      setRevealed(true);
    } finally {
      setSavingPick(false);
    }
  };

  const handleDownload = () => {
    const slug = record.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    triggerTextDownload(`evalora-comparison-${slug || 'report'}.md`, buildComparisonMarkdown(record));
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

  return (
    <div className="space-y-6">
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
            <span aria-hidden="true">·</span>
            <span>
              {displayA} vs {displayB}
            </span>
            {record.blindMode && (
              <>
                <span aria-hidden="true">·</span>
                <span>{revealed ? 'Blind labels revealed' : 'Blind review active'}</span>
              </>
            )}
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
          {record.blindMode && (
            <button
              type="button"
              onClick={() => setRevealed((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{revealed ? 'Hide Labels' : 'Reveal Labels'}</span>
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

      {/* Blind review voting bar before reveal */}
      {!revealed && (
        <section className="bg-[#EFF6FF] dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 rounded-xl p-6 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Blind Comparison Mode Active
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
              Model names and AI scores are hidden. Read both responses side by side and record your preference to reveal the full results.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={savingPick}
              onClick={() => void handleVote('A')}
              className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
            >
              Prefer Candidate 1
            </button>
            <button
              type="button"
              disabled={savingPick}
              onClick={() => void handleVote('B')}
              className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
            >
              Prefer Candidate 2
            </button>
            <button
              type="button"
              disabled={savingPick}
              onClick={() => void handleVote('tie')}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-700 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              Tie
            </button>
          </div>
        </section>
      )}

      {/* Side-by-side response texts (always visible for blind review!) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div
          className={`bg-white dark:bg-[#111827] rounded-xl p-6 border ${
            revealed && record.winner === 'A'
              ? 'border-[#2563EB] dark:border-blue-500'
              : 'border-[#E6E9EF] dark:border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between gap-3 mb-3">
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {displayA}
            </span>
            {revealed && (
              <span className={`text-sm font-mono tabular-nums font-semibold ${getScoreColorClass(record.overallScoreA)}`}>
                {record.overallScoreA}/100
              </span>
            )}
          </div>
          <div className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed bg-[#F7F8FA] dark:bg-[#0B0F17] rounded-lg p-4 max-h-80 overflow-y-auto">
            {record.responseA}
          </div>
          {revealed && record.winner === 'A' && (
            <p className="mt-2.5 text-xs font-medium text-[#2563EB] dark:text-blue-400">
              AI Higher-Scoring Response
            </p>
          )}
        </div>

        <div
          className={`bg-white dark:bg-[#111827] rounded-xl p-6 border ${
            revealed && record.winner === 'B'
              ? 'border-[#2563EB] dark:border-blue-500'
              : 'border-[#E6E9EF] dark:border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between gap-3 mb-3">
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {displayB}
            </span>
            {revealed && (
              <span className={`text-sm font-mono tabular-nums font-semibold ${getScoreColorClass(record.overallScoreB)}`}>
                {record.overallScoreB}/100
              </span>
            )}
          </div>
          <div className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed bg-[#F7F8FA] dark:bg-[#0B0F17] rounded-lg p-4 max-h-80 overflow-y-auto">
            {record.responseB}
          </div>
          {revealed && record.winner === 'B' && (
            <p className="mt-2.5 text-xs font-medium text-[#2563EB] dark:text-blue-400">
              AI Higher-Scoring Response
            </p>
          )}
        </div>
      </section>

      {revealed && (
        <>
          {/* Verdict banner */}
          <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] dark:bg-blue-950/50 text-[#2563EB] dark:text-blue-400 flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#2563EB] dark:text-blue-400">
                  {record.winner === 'tie' ? 'Outcome: Tie' : `Higher-Scoring Response: ${winnerLabel}`}
                  {record.humanPick && (
                    <span className="text-slate-500 dark:text-slate-400 font-normal">
                      {' '}
                      · Your pick:{' '}
                      {record.humanPick === 'tie'
                        ? 'Tie'
                        : record.humanPick === 'A'
                          ? record.labelA
                          : record.labelB}
                    </span>
                  )}
                </p>
                <p className="mt-1 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {record.winnerReason}
                </p>
              </div>
            </div>
          </section>

          {/* Visual comparison chart + delta table */}
          <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6 space-y-6">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Criterion Comparison
            </h3>
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" strokeOpacity={0.6} vertical={false} />
                  <XAxis dataKey="criterion" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 10]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                      backgroundColor: '#FFFFFF',
                      color: '#0F172A',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="scoreA" name={displayA} fill="#2563EB" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  <Bar dataKey="scoreB" name={displayB} fill="#64748B" radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto border-t border-[#E6E9EF] dark:border-slate-800 pt-4">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2 text-left">Criterion</th>
                    <th className="py-2 text-right">Weight</th>
                    <th className="py-2 text-right">{displayA}</th>
                    <th className="py-2 text-right">{displayB}</th>
                    <th className="py-2 text-right">Difference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E9EF] dark:divide-slate-800">
                  {chartData.map((row) => {
                    const diff = Math.round((row.scoreA - row.scoreB) * 10) / 10;
                    return (
                      <tr key={row.criterion}>
                        <td className="py-2.5 font-medium text-slate-900 dark:text-slate-100">
                          {row.criterion}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-slate-400 text-xs">
                          {row.weight}%
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {row.scoreA.toFixed(1)}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {row.scoreB.toFixed(1)}
                        </td>
                        <td
                          className={`py-2.5 text-right font-mono tabular-nums font-medium ${
                            diff > 0
                              ? 'text-[#2563EB] dark:text-blue-400'
                              : diff < 0
                                ? 'text-[#B45309] dark:text-[#FBBF24]'
                                : 'text-slate-400'
                          }`}
                        >
                          {diff > 0 ? `+${diff.toFixed(1)} A` : diff < 0 ? `+${Math.abs(diff).toFixed(1)} B` : '0.0'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Strengths & Weaknesses */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6 space-y-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{displayA}</h3>
              <div>
                <p className="text-xs font-medium text-[#15803D] dark:text-[#4ADE80] mb-2">Strengths</p>
                <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
                  {record.strengthsA.map((item, i) => (
                    <li key={i} className="leading-relaxed">• {item}</li>
                  ))}
                </ul>
              </div>
              <div className="pt-4 border-t border-[#E6E9EF] dark:border-slate-800">
                <p className="text-xs font-medium text-[#B91C1C] dark:text-[#F87171] mb-2">Weaknesses</p>
                <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
                  {record.weaknessesA.map((item, i) => (
                    <li key={i} className="leading-relaxed">• {item}</li>
                  ))}
                </ul>
              </div>
            </section>

            <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6 space-y-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{displayB}</h3>
              <div>
                <p className="text-xs font-medium text-[#15803D] dark:text-[#4ADE80] mb-2">Strengths</p>
                <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
                  {record.strengthsB.map((item, i) => (
                    <li key={i} className="leading-relaxed">• {item}</li>
                  ))}
                </ul>
              </div>
              <div className="pt-4 border-t border-[#E6E9EF] dark:border-slate-800">
                <p className="text-xs font-medium text-[#B91C1C] dark:text-[#F87171] mb-2">Weaknesses</p>
                <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
                  {record.weaknessesB.map((item, i) => (
                    <li key={i} className="leading-relaxed">• {item}</li>
                  ))}
                </ul>
              </div>
            </section>
          </div>

          <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
              Comparison Summary
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {record.summary}
            </p>
          </section>
        </>
      )}

      <div className="flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />
        <p>{record.disclaimer}</p>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Delete comparison?"
        description={`This will permanently remove "${record.title}" from your evaluation history.`}
        confirmLabel="Delete Comparison"
        destructive
        busy={deleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}

interface ComparisonViewProps {
  uid: string;
  profile: UserProfile | null;
  templates: EvaluationTemplate[];
  initialTemplate?: EvaluationTemplate | null;
  onClearInitialTemplate?: () => void;
  onSaveComparison: (payload: {
    prompt: string;
    labelA: string;
    labelB: string;
    responseA: string;
    responseB: string;
    templateName?: string;
    blindMode?: boolean;
    selectedCriteria: string[];
    strictness: StrictnessLevel;
    result: ApiCompareResult;
  }) => Promise<ComparisonRecord>;
  onSaveHumanPick: (id: string, pick: 'A' | 'B' | 'tie') => Promise<void>;
  onDeleteComparison: (id: string) => Promise<void>;
}

export function ComparisonView({
  uid,
  profile,
  templates,
  initialTemplate,
  onClearInitialTemplate,
  onSaveComparison,
  onSaveHumanPick,
  onDeleteComparison,
}: ComparisonViewProps) {
  const [prompt, setPrompt] = useState('');
  const [labelA, setLabelA] = useState('Response A');
  const [labelB, setLabelB] = useState('Response B');
  const [responseA, setResponseA] = useState('');
  const [responseB, setResponseB] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [templateName, setTemplateName] = useState('');
  const [blindMode, setBlindMode] = useState(false);
  const [showRubric, setShowRubric] = useState(false);
  const [criteriaConfig, setCriteriaConfig] = useState<CriterionConfig[]>(() =>
    buildEqualCriteriaConfig(
      profile?.defaultCriteria?.length ? profile.defaultCriteria : [...CRITERION_KEYS]
    )
  );
  const [strictness, setStrictness] = useState<StrictnessLevel>(profile?.strictness || 'balanced');

  const [submitting, setSubmitting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<ComparisonRecord | null>(null);
  const [pendingRaw, setPendingRaw] = useState<ApiCompareResult | null>(null);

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
    const sample = COMPARISON_SAMPLES.find((s) => s.id === sampleId);
    if (!sample) return;
    setPrompt(sample.prompt);
    setLabelA(sample.labelA);
    setLabelB(sample.labelB);
    setResponseA(sample.responseA);
    setResponseB(sample.responseB);
    setError(null);
  };

  const weightTotal = totalCriteriaWeight(criteriaConfig);
  const weightsValid = Math.abs(weightTotal - 100) <= 0.1;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!prompt.trim()) {
      setError('Please enter the shared prompt.');
      return;
    }
    if (!responseA.trim() || !responseB.trim()) {
      setError('Please paste both AI responses to compare.');
      return;
    }
    if (!weightsValid) {
      setShowRubric(true);
      setError(`Criterion weights must total 100% (currently ${weightTotal}%).`);
      return;
    }

    setSubmitting(true);
    try {
      const cleanA = labelA.trim() || 'Response A';
      const cleanB = labelB.trim() || 'Response B';
      const result = await requestComparison({
        prompt: prompt.trim(),
        labelA: cleanA,
        labelB: cleanB,
        responseA: responseA.trim(),
        responseB: responseB.trim(),
        criteriaConfig,
        templateName,
        blindMode,
        strictness,
      });

      const autoSave = profile?.autoSave ?? true;
      const selectedKeys = criteriaConfig.map((c) => c.key);
      if (autoSave) {
        const saved = await onSaveComparison({
          prompt: prompt.trim(),
          labelA: cleanA,
          labelB: cleanB,
          responseA: responseA.trim(),
          responseB: responseB.trim(),
          templateName,
          blindMode,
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
          labelA: cleanA,
          labelB: cleanB,
          responseA: responseA.trim(),
          responseB: responseB.trim(),
          templateName,
          blindMode,
          humanPick: '',
          selectedCriteria: selectedKeys,
          criterionResults: result.criterionResults,
          overallScoreA: result.overallScoreA,
          overallScoreB: result.overallScoreB,
          accuracyScoreA: result.scoresA.accuracy,
          relevanceScoreA: result.scoresA.relevance,
          clarityScoreA: result.scoresA.clarity,
          completenessScoreA: result.scoresA.completeness,
          helpfulnessScoreA: result.scoresA.helpfulness,
          accuracyScoreB: result.scoresB.accuracy,
          relevanceScoreB: result.scoresB.relevance,
          clarityScoreB: result.scoresB.clarity,
          completenessScoreB: result.scoresB.completeness,
          helpfulnessScoreB: result.scoresB.helpfulness,
          strengthsA: result.strengthsA,
          weaknessesA: result.weaknessesA,
          strengthsB: result.strengthsB,
          weaknessesB: result.weaknessesB,
          winner: result.winner,
          winnerReason: result.winnerReason,
          summary: result.summary,
          disclaimer: result.disclaimer,
          strictness,
          createdAtMs: Date.now(),
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Comparison failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualSave = async () => {
    if (!pendingRaw || !activeResult) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await onSaveComparison({
        prompt: activeResult.prompt,
        labelA: activeResult.labelA,
        labelB: activeResult.labelB,
        responseA: activeResult.responseA,
        responseB: activeResult.responseB,
        templateName: activeResult.templateName,
        blindMode: activeResult.blindMode,
        selectedCriteria: activeResult.selectedCriteria,
        strictness: activeResult.strictness,
        result: pendingRaw,
      });
      setPendingRaw(null);
      setActiveResult(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save comparison.');
    } finally {
      setSaving(false);
    }
  };

  if (activeResult) {
    return (
      <ComparisonDetailView
        record={activeResult}
        isUnsaved={Boolean(pendingRaw)}
        saving={saving}
        onSave={pendingRaw ? handleManualSave : undefined}
        onSaveHumanPick={
          pendingRaw
            ? undefined
            : async (id, pick) => {
                await onSaveHumanPick(id, pick);
                setActiveResult((prev) => (prev && prev.id === id ? { ...prev, humanPick: pick } : prev));
              }
        }
        onDelete={
          pendingRaw
            ? undefined
            : async (id) => {
                await onDeleteComparison(id);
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
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Compare Responses
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Benchmark two AI answers side by side with identical weighted criteria and optional blind mode.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="text-xs text-slate-500 dark:text-slate-400">Load sample:</span>
          {COMPARISON_SAMPLES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => applySample(s.id)}
              className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-700 hover:border-[#2563EB] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {s.label}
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

      <div className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6 space-y-6">
        <div>
          <label htmlFor="cmp-prompt" className="block text-sm font-medium text-slate-900 dark:text-slate-100 mb-2">
            Shared Prompt or Question
          </label>
          <textarea
            id="cmp-prompt"
            rows={3}
            maxLength={FIELD_LIMITS.prompt}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Enter the prompt given to both models..."
            className="w-full rounded-lg border border-[#E6E9EF] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-2.5">
            <input
              type="text"
              aria-label="Label for Response A"
              maxLength={FIELD_LIMITS.label}
              value={labelA}
              onChange={(e) => setLabelA(e.target.value)}
              className="w-full rounded-lg border border-[#E6E9EF] dark:border-slate-700 bg-white dark:bg-[#0B0F17] px-3 py-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            />
            <textarea
              rows={8}
              maxLength={FIELD_LIMITS.response}
              value={responseA}
              onChange={(e) => setResponseA(e.target.value)}
              placeholder="Paste Response A..."
              className="w-full rounded-lg border border-[#E6E9EF] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            />
          </div>

          <div className="space-y-2.5">
            <input
              type="text"
              aria-label="Label for Response B"
              maxLength={FIELD_LIMITS.label}
              value={labelB}
              onChange={(e) => setLabelB(e.target.value)}
              className="w-full rounded-lg border border-[#E6E9EF] dark:border-slate-700 bg-white dark:bg-[#0B0F17] px-3 py-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            />
            <textarea
              rows={8}
              maxLength={FIELD_LIMITS.response}
              value={responseB}
              onChange={(e) => setResponseB(e.target.value)}
              placeholder="Paste Response B..."
              className="w-full rounded-lg border border-[#E6E9EF] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-[#E6E9EF] dark:border-slate-800 items-end">
          <div>
            <label htmlFor="cmp-template" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Rubric Template
            </label>
            <select
              id="cmp-template"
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
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Strictness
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

          <label className="flex items-center gap-2.5 px-3 py-2 rounded-lg border border-[#E6E9EF] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0F17] cursor-pointer">
            <input
              type="checkbox"
              checked={blindMode}
              onChange={(e) => setBlindMode(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
            />
            <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
              Blind comparison mode
            </span>
          </label>
        </div>

        <div className="pt-2 border-t border-[#E6E9EF] dark:border-slate-800">
          <button
            type="button"
            onClick={() => setShowRubric((prev) => !prev)}
            className="w-full flex items-center justify-between py-1 text-left cursor-pointer"
          >
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Customize Criteria &amp; Weights ({criteriaConfig.length} criteria · Total {weightTotal}%)
            </span>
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
          Blind comparison hides model names from both the evaluator and reviewer until you pick a preference or reveal labels.
        </p>
        <button
          type="submit"
          disabled={submitting || !weightsValid}
          className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{submitting ? 'Comparing Responses...' : 'Compare Responses'}</span>
        </button>
      </div>
    </form>
  );
}
