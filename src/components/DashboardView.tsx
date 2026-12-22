import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, CheckCircle2, ClipboardCheck, GitCompare, X } from 'lucide-react';
import {
  formatShortDate,
  getEffectiveScore,
  getNormalizedCriterionResults,
  getScoreColorClass,
  REVIEW_STATUS_META,
  type ComparisonRecord,
  type EvaluationRecord,
  type EvaluationTemplate,
  type NavView,
} from '../types.ts';

interface DashboardViewProps {
  evaluations: EvaluationRecord[];
  comparisons: ComparisonRecord[];
  templates: EvaluationTemplate[];
  loading: boolean;
  onNavigate: (view: NavView) => void;
  onOpenEvaluation: (record: EvaluationRecord) => void;
  onOpenComparison: (record: ComparisonRecord) => void;
}

const ONBOARDING_STORAGE_KEY = 'evalora_onboarding_dismissed_v1';

export function DashboardView({
  evaluations,
  comparisons,
  templates,
  loading,
  onNavigate,
  onOpenEvaluation,
  onOpenComparison,
}: DashboardViewProps) {
  const [onboardingDismissed, setOnboardingDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(ONBOARDING_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const dismissOnboarding = () => {
    setOnboardingDismissed(true);
    try {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, '1');
    } catch {
      // Ignore storage quota errors
    }
  };

  const stats = useMemo(() => {
    const totalEvaluations = evaluations.length;
    const totalComparisons = comparisons.length;
    const reviewedCount = evaluations.filter(
      (e) => e.reviewStatus && e.reviewStatus !== 'pending'
    ).length;
    const avgScore =
      totalEvaluations > 0
        ? Math.round(evaluations.reduce((sum, item) => sum + getEffectiveScore(item), 0) / totalEvaluations)
        : 0;
    const strongCount = evaluations.filter((item) => getEffectiveScore(item) >= 80).length;

    const critMap = new Map<string, { criterion: string; sum: number; count: number }>();
    for (const e of evaluations) {
      for (const c of getNormalizedCriterionResults(e)) {
        const entry = critMap.get(c.label) || { criterion: c.label, sum: 0, count: 0 };
        entry.sum += c.score;
        entry.count += 1;
        critMap.set(c.label, entry);
      }
    }
    const criterionAverages = Array.from(critMap.values())
      .map((c) => ({
        criterion: c.criterion,
        average: Math.round((c.sum / c.count) * 10) / 10,
        count: c.count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const trendData = [...evaluations]
      .slice(0, 16)
      .reverse()
      .map((item, idx) => ({
        label: `#${idx + 1}`,
        date: formatShortDate(item.createdAtMs),
        score: getEffectiveScore(item),
        title: item.title,
      }));

    return {
      totalEvaluations,
      totalComparisons,
      reviewedCount,
      avgScore,
      strongCount,
      criterionAverages,
      trendData,
    };
  }, [evaluations, comparisons]);

  const recentActivity = useMemo(() => {
    const evalItems = evaluations.slice(0, 8).map((e) => {
      const eff = getEffectiveScore(e);
      const status = REVIEW_STATUS_META[e.reviewStatus || 'pending'];
      return {
        id: e.id,
        kind: 'evaluation' as const,
        title: e.title,
        subtitle: `${e.selectedCriteria.length} criteria · ${status.label}`,
        metric: `${eff}/100`,
        metricClass: getScoreColorClass(eff),
        createdAtMs: e.createdAtMs,
        record: e,
      };
    });

    const cmpItems = comparisons.slice(0, 6).map((c) => ({
      id: c.id,
      kind: 'comparison' as const,
      title: c.title,
      subtitle: `${c.labelA} vs ${c.labelB}`,
      metric: c.winner === 'tie' ? 'Tie' : c.winner === 'A' ? c.labelA : c.labelB,
      metricClass: 'text-[#2563EB] dark:text-blue-400',
      createdAtMs: c.createdAtMs,
      record: c,
    }));

    return [...evalItems, ...cmpItems]
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, 6);
  }, [evaluations, comparisons]);

  const checklistSteps = [
    {
      done: evaluations.length > 0,
      label: 'Run your first response evaluation',
      action: () => onNavigate('evaluate'),
    },
    {
      done: templates.length > 0,
      label: 'Create a reusable weighted rubric template',
      action: () => onNavigate('templates'),
    },
    {
      done: comparisons.length > 0,
      label: 'Compare two AI responses side by side',
      action: () => onNavigate('compare'),
    },
    {
      done: stats.reviewedCount > 0,
      label: 'Complete a human score review',
      action: () => onNavigate('history'),
    },
  ];
  const allStepsDone = checklistSteps.every((s) => s.done);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-80 bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl" />
          <div className="h-80 bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* First-time onboarding checklist (non-blocking, dismissible) */}
      {!onboardingDismissed && !allStepsDone && (
        <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Getting Started with Evalora AI
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Follow these steps to configure your evaluation workflow.
              </p>
            </div>
            <button
              type="button"
              aria-label="Dismiss getting started guide"
              onClick={dismissOnboarding}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {checklistSteps.map((step) => (
              <button
                key={step.label}
                type="button"
                onClick={step.action}
                className="flex items-start gap-2.5 p-3 rounded-lg border border-[#E6E9EF] dark:border-slate-800 hover:border-[#2563EB] text-left transition-colors cursor-pointer"
              >
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    step.done ? 'text-[#15803D] dark:text-[#4ADE80]' : 'text-slate-300 dark:text-slate-600'
                  }`}
                />
                <span className={`text-xs leading-snug ${step.done ? 'text-slate-400 line-through' : 'font-medium text-slate-800 dark:text-slate-200'}`}>
                  {step.label}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* KPI strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Evaluations</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {stats.totalEvaluations}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Saved response audits</p>
        </div>

        <div className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Average Score</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {stats.totalEvaluations > 0 ? stats.avgScore : '—'}
            {stats.totalEvaluations > 0 && <span className="text-sm font-normal text-slate-400"> / 100</span>}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {stats.totalEvaluations > 0 ? `${stats.strongCount} scored 80 or above` : 'No scores recorded yet'}
          </p>
        </div>

        <div className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Human Reviews</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {stats.reviewedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {stats.totalEvaluations > 0
              ? `${Math.round((stats.reviewedCount / stats.totalEvaluations) * 100)}% of evaluations reviewed`
              : 'Pending first evaluation'}
          </p>
        </div>

        <div className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Comparisons Run</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {stats.totalComparisons}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {templates.length} saved template{templates.length === 1 ? '' : 's'}
          </p>
        </div>
      </section>

      {evaluations.length === 0 && comparisons.length === 0 ? (
        <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl px-6 py-16 text-center">
          <ClipboardCheck className="w-9 h-9 text-[#2563EB] dark:text-blue-400 mx-auto mb-4 opacity-90" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-2">
            Start your first evaluation
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto mb-6 leading-relaxed">
            Paste a prompt and AI-generated response—or try a built-in sample—to measure quality with custom weighted rubrics.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('evaluate')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Run Evaluation</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('compare')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <GitCompare className="w-4 h-4" />
              <span>Compare Responses</span>
            </button>
          </div>
        </section>
      ) : (
        <>
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6">
              <div className="flex items-center justify-between gap-4 mb-5">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Evaluation Score Trend
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Uses human-approved scores when reviewed
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('analytics')}
                  className="text-xs font-medium text-[#2563EB] dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open Analytics
                </button>
              </div>
              {stats.trendData.length === 0 ? (
                <div className="h-[240px] flex items-center justify-center text-sm text-slate-500">
                  Run a single evaluation to populate your trend chart.
                </div>
              ) : (
                <div className="h-[240px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={stats.trendData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="evaloraArea" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#2563EB" stopOpacity={0.18} />
                          <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" strokeOpacity={0.6} vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '8px',
                          border: '1px solid #E2E8F0',
                          fontSize: '12px',
                          backgroundColor: '#FFFFFF',
                          color: '#0F172A',
                        }}
                        formatter={(value) => [`${value}/100`, 'Score']}
                        labelFormatter={(_label, payload) => {
                          const row = payload?.[0]?.payload as { title?: string; date?: string } | undefined;
                          return row ? `${row.title} (${row.date})` : '';
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="score"
                        stroke="#2563EB"
                        strokeWidth={2}
                        fill="url(#evaloraArea)"
                        dot={{ r: 3.5, fill: '#2563EB', strokeWidth: 0 }}
                        activeDot={{ r: 5 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6">
              <div className="mb-5">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Average by Criterion
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Mean score out of 10
                </p>
              </div>
              {stats.criterionAverages.length === 0 ? (
                <div className="h-[240px] flex items-center justify-center text-sm text-slate-500 text-center">
                  No criterion scores yet.
                </div>
              ) : (
                <div className="h-[240px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={stats.criterionAverages}
                      layout="vertical"
                      margin={{ top: 0, right: 16, left: 8, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" strokeOpacity={0.6} horizontal={false} />
                      <XAxis type="number" domain={[0, 10]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <YAxis type="category" dataKey="criterion" width={92} tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '8px',
                          border: '1px solid #E2E8F0',
                          fontSize: '12px',
                          backgroundColor: '#FFFFFF',
                          color: '#0F172A',
                        }}
                        formatter={(value) => [`${Number(value).toFixed(1)} / 10`, 'Average']}
                      />
                      <Bar dataKey="average" fill="#2563EB" radius={[0, 4, 4, 0]} barSize={18} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </section>

          <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E6E9EF] dark:border-slate-800 flex items-center justify-between gap-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recent Activity
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="text-xs font-medium text-[#2563EB] dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                View All History
              </button>
            </div>
            <div className="divide-y divide-[#E6E9EF] dark:divide-slate-800">
              {recentActivity.map((item) => (
                <button
                  key={`${item.kind}-${item.id}`}
                  type="button"
                  onClick={() =>
                    item.kind === 'evaluation'
                      ? onOpenEvaluation(item.record)
                      : onOpenComparison(item.record)
                  }
                  className="w-full px-6 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {item.kind === 'comparison' ? 'Comparison' : 'Evaluation'}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      {item.subtitle}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatShortDate(item.createdAtMs)}</span>
                    </p>
                  </div>
                  <span className={`text-sm font-mono tabular-nums font-semibold shrink-0 max-w-[140px] truncate ${item.metricClass}`}>
                    {item.metric}
                  </span>
                </button>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
