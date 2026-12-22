import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, Download, FileText, Printer } from 'lucide-react';
import { buildEvaluationMarkdown, triggerTextDownload } from './EvaluationDetailView.tsx';
import { buildComparisonMarkdown } from './ComparisonView.tsx';
import {
  AUTOMATED_DISCLAIMER,
  formatDateTime,
  formatShortDate,
  getEffectiveScore,
  getNormalizedCriterionResults,
  getScoreColorClass,
  REVIEW_STATUS_META,
  VERDICT_META,
  type ComparisonRecord,
  type EvaluationRecord,
  type NavView,
} from '../types.ts';

interface ReportsViewProps {
  evaluations: EvaluationRecord[];
  comparisons: ComparisonRecord[];
  onOpenEvaluation: (record: EvaluationRecord) => void;
  onOpenComparison: (record: ComparisonRecord) => void;
  onNavigate: (view: NavView) => void;
}

export function ReportsView({
  evaluations,
  comparisons,
  onOpenEvaluation,
  onOpenComparison,
  onNavigate,
}: ReportsViewProps) {
  const analytics = useMemo(() => {
    const count = evaluations.length;
    const avgOverall =
      count > 0 ? Math.round(evaluations.reduce((s, e) => s + getEffectiveScore(e), 0) / count) : 0;
    const reviewedCount = evaluations.filter(
      (e) => e.reviewStatus && e.reviewStatus !== 'pending'
    ).length;
    const strong = evaluations.filter((e) => getEffectiveScore(e) >= 80).length;
    const adequate = evaluations.filter((e) => {
      const s = getEffectiveScore(e);
      return s >= 60 && s < 80;
    }).length;
    const needsReview = evaluations.filter((e) => getEffectiveScore(e) < 60).length;

    const bucketMap = new Map<string, { label: string; scores: number[] }>();
    for (const ev of evaluations) {
      for (const cr of getNormalizedCriterionResults(ev)) {
        const humanOverride = ev.humanCriterionScores?.[cr.key];
        const effective =
          typeof humanOverride === 'number' && humanOverride >= 0 ? humanOverride : cr.score;
        const entry = bucketMap.get(cr.key) ?? { label: cr.label, scores: [] };
        entry.scores.push(effective);
        bucketMap.set(cr.key, entry);
      }
    }

    const breakdown = Array.from(bucketMap.entries())
      .map(([key, { label, scores }]) => {
        const mean =
          scores.length > 0
            ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10
            : 0;
        return {
          key,
          criterion: label,
          average: mean,
          min: scores.length > 0 ? Math.min(...scores) : 0,
          max: scores.length > 0 ? Math.max(...scores) : 0,
          samples: scores.length,
        };
      })
      .sort((a, b) => b.samples - a.samples || a.criterion.localeCompare(b.criterion));

    return { count, avgOverall, reviewedCount, strong, adequate, needsReview, breakdown };
  }, [evaluations]);

  const handleExportSummaryMarkdown = () => {
    const lines: string[] = [
      `# Evalora AI — Portfolio Evaluation Report`,
      ``,
      `Generated: ${formatDateTime(Date.now())}`,
      ``,
      `## Executive Summary`,
      `- Total Evaluations: ${analytics.count}`,
      `- Human-Reviewed Evaluations: ${analytics.reviewedCount}`,
      `- Total Comparisons: ${comparisons.length}`,
      `- Average Effective Score: ${analytics.count > 0 ? `${analytics.avgOverall}/100` : 'N/A'}`,
      `- Strong (80+): ${analytics.strong}`,
      `- Adequate (60–79): ${analytics.adequate}`,
      `- Needs Review (<60): ${analytics.needsReview}`,
      ``,
      `## Criterion Averages (Effective AI / Human-Approved)`,
      `| Criterion | Average (/10) | Min | Max | Samples |`,
      `| --- | ---: | ---: | ---: | ---: |`,
      ...analytics.breakdown.map(
        (b) =>
          `| ${b.criterion} | ${b.samples > 0 ? b.average.toFixed(1) : '—'} | ${
            b.samples > 0 ? b.min.toFixed(1) : '—'
          } | ${b.samples > 0 ? b.max.toFixed(1) : '—'} | ${b.samples} |`
      ),
      ``,
      `## Saved Evaluations`,
      ...evaluations.map((e) => {
        const eff = getEffectiveScore(e);
        const review = e.reviewStatus && e.reviewStatus !== 'pending'
          ? ` · Human: ${REVIEW_STATUS_META[e.reviewStatus].label}`
          : ' · AI Only';
        return `- **${e.title}** (${formatShortDate(e.createdAtMs)}) — ${eff}/100 (AI: ${e.overallScore}/100 · ${VERDICT_META[e.verdict].label}${review})`;
      }),
      ``,
      `---`,
      `*Disclaimer: ${AUTOMATED_DISCLAIMER}*`,
    ];

    triggerTextDownload(`evalora-summary-report-${new Date().toISOString().slice(0, 10)}.md`, lines.join('\n'));
  };

  const handleExportCsv = () => {
    const esc = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const header = [
      'Title',
      'Date',
      'Model Label',
      'Template',
      'Strictness',
      'AI Score (/100)',
      'Effective Score (/100)',
      'Human Score (/100)',
      'Review Status',
      'Verdict',
      'Accuracy (/10)',
      'Relevance (/10)',
      'Clarity (/10)',
      'Completeness (/10)',
      'Helpfulness (/10)',
      'Reviewer Comment',
    ];
    const rows = evaluations.map((e) => [
      esc(e.title),
      esc(formatShortDate(e.createdAtMs)),
      esc(e.modelLabel),
      esc(e.templateName || 'Custom'),
      esc(e.strictness),
      e.overallScore,
      getEffectiveScore(e),
      typeof e.humanOverallScore === 'number' && e.humanOverallScore >= 0 ? e.humanOverallScore : '',
      esc(REVIEW_STATUS_META[e.reviewStatus ?? 'pending'].label),
      esc(VERDICT_META[e.verdict].label),
      e.accuracyScore >= 0 ? e.accuracyScore.toFixed(1) : '',
      e.relevanceScore >= 0 ? e.relevanceScore.toFixed(1) : '',
      e.clarityScore >= 0 ? e.clarityScore.toFixed(1) : '',
      e.completenessScore >= 0 ? e.completenessScore.toFixed(1) : '',
      e.helpfulnessScore >= 0 ? e.helpfulnessScore.toFixed(1) : '',
      esc(e.humanComment ?? ''),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    triggerTextDownload(
      `evalora-evaluations-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
  };

  if (evaluations.length === 0 && comparisons.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Reports
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Aggregate score breakdowns and downloadable evaluation reports.
          </p>
        </div>
        <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl px-6 py-16 text-center">
          <FileText className="w-9 h-9 text-[#2563EB] dark:text-blue-400 mx-auto mb-4 opacity-90" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-2">
            No report data available yet
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto mb-6">
            Complete at least one evaluation or comparison to generate downloadable Markdown, CSV, and printable reports.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('evaluate')}
            className="px-5 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Create First Evaluation
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Reports
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Portfolio-level quality breakdown and exportable reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={handleExportSummaryMarkdown}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Report (.md)</span>
          </button>
          {evaluations.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Summary metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Average Effective Score</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {analytics.count > 0 ? `${analytics.avgOverall}/100` : '—'}
          </p>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Strong (80+)</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#15803D] dark:text-[#4ADE80]">
            {analytics.strong}
          </p>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Adequate (60–79)</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#B45309] dark:text-[#FBBF24]">
            {analytics.adequate}
          </p>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Needs Review (&lt;60)</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#B91C1C] dark:text-[#F87171]">
            {analytics.needsReview}
          </p>
        </div>
      </section>

      {/* Score breakdown table + chart */}
      {analytics.count > 0 && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
              Criterion Performance Distribution
            </h2>
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.breakdown} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" strokeOpacity={0.6} vertical={false} />
                  <XAxis dataKey="criterion" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 10]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                      backgroundColor: '#FFFFFF',
                      color: '#0F172A',
                    }}
                    formatter={(val) => [`${Number(val).toFixed(1)} / 10`, 'Average']}
                  />
                  <Bar dataKey="average" fill="#2563EB" radius={[4, 4, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6 overflow-x-auto">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
              Score Breakdown Table
            </h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2 text-left">Criterion</th>
                  <th className="py-2 text-right">Avg</th>
                  <th className="py-2 text-right">Min</th>
                  <th className="py-2 text-right">Max</th>
                  <th className="py-2 text-right">Runs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E9EF] dark:divide-slate-800">
                {analytics.breakdown.map((row) => (
                  <tr key={row.key}>
                    <td className="py-3 font-medium text-slate-900 dark:text-slate-100">
                      {row.criterion}
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 font-semibold">
                      {row.samples > 0 ? row.average.toFixed(1) : '—'}
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {row.samples > 0 ? row.min.toFixed(1) : '—'}
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {row.samples > 0 ? row.max.toFixed(1) : '—'}
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {row.samples}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Individual downloadable reports */}
      <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E6E9EF] dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Individual Reports
          </h2>
        </div>
        <div className="divide-y divide-[#E6E9EF] dark:divide-slate-800">
          {evaluations.map((item) => {
            const effectiveScore = getEffectiveScore(item);
            const hasHumanReview = item.reviewStatus && item.reviewStatus !== 'pending';
            return (
              <div
                key={item.id}
                className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onOpenEvaluation(item)}
                  className="min-w-0 text-left flex-1 cursor-pointer"
                >
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {item.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Evaluation{item.templateName ? ` · ${item.templateName}` : ''} ·{' '}
                    <span className="font-mono tabular-nums">{formatShortDate(item.createdAtMs)}</span>
                    {hasHumanReview ? ` · ${REVIEW_STATUS_META[item.reviewStatus!].label}` : ''}
                  </p>
                </button>
                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right">
                    <span className={`text-sm font-mono tabular-nums font-semibold ${getScoreColorClass(effectiveScore)}`}>
                      {effectiveScore}/100
                    </span>
                    {hasHumanReview && typeof item.humanOverallScore === 'number' && item.humanOverallScore !== item.overallScore && (
                      <p className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                        AI {item.overallScore}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      triggerTextDownload(
                        `evalora-${item.id}.md`,
                        buildEvaluationMarkdown(item)
                      )
                    }
                    className="text-xs font-medium text-[#2563EB] dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer no-print"
                  >
                    Download
                  </button>
                </div>
              </div>
            );
          })}

          {comparisons.map((item) => (
            <div
              key={item.id}
              className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
            >
              <button
                type="button"
                onClick={() => onOpenComparison(item)}
                className="min-w-0 text-left flex-1 cursor-pointer"
              >
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                  {item.title}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Comparison · {item.labelA} vs {item.labelB} ·{' '}
                  <span className="font-mono tabular-nums">{formatShortDate(item.createdAtMs)}</span>
                </p>
              </button>
              <div className="flex items-center gap-4 shrink-0">
                <span className="text-xs font-medium text-[#2563EB] dark:text-blue-400">
                  {item.winner === 'tie' ? 'Tie' : item.winner === 'A' ? item.labelA : item.labelB}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    triggerTextDownload(
                      `evalora-${item.id}.md`,
                      buildComparisonMarkdown(item)
                    )
                  }
                  className="text-xs font-medium text-[#2563EB] dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer no-print"
                >
                  Download
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />
        <p>{AUTOMATED_DISCLAIMER}</p>
      </div>
    </div>
  );
}
