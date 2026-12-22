import { useMemo, useState } from 'react';
import { ArrowRight, Search, Trash2 } from 'lucide-react';
import { ConfirmDialog } from './Common.tsx';
import {
  formatShortDate,
  getEffectiveScore,
  getScoreColorClass,
  REVIEW_STATUS_META,
  type ComparisonRecord,
  type EvaluationRecord,
  type NavView,
} from '../types.ts';

interface HistoryViewProps {
  evaluations: EvaluationRecord[];
  comparisons: ComparisonRecord[];
  onOpenEvaluation: (record: EvaluationRecord) => void;
  onOpenComparison: (record: ComparisonRecord) => void;
  onDeleteEvaluation: (id: string) => Promise<void>;
  onDeleteComparison: (id: string) => Promise<void>;
  onNavigate: (view: NavView) => void;
}

type TypeFilter = 'all' | 'evaluations' | 'comparisons';
type VerdictFilter = 'all' | 'strong' | 'adequate' | 'needs_improvement';
type ReviewFilter = 'all' | 'reviewed' | 'pending';

export function HistoryView({
  evaluations,
  comparisons,
  onOpenEvaluation,
  onOpenComparison,
  onDeleteEvaluation,
  onDeleteComparison,
  onNavigate,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [verdictFilter, setVerdictFilter] = useState<VerdictFilter>('all');
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    title: string;
    kind: 'evaluation' | 'comparison';
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();

    const evalRows =
      typeFilter === 'comparisons'
        ? []
        : evaluations
            .filter((e) => {
              const eff = getEffectiveScore(e);
              if (verdictFilter === 'strong') return eff >= 80;
              if (verdictFilter === 'adequate') return eff >= 60 && eff < 80;
              if (verdictFilter === 'needs_improvement') return eff < 60;
              return true;
            })
            .filter((e) => {
              const isReviewed = Boolean(e.reviewStatus && e.reviewStatus !== 'pending');
              if (reviewFilter === 'reviewed') return isReviewed;
              if (reviewFilter === 'pending') return !isReviewed;
              return true;
            })
            .filter((e) =>
              !q
                ? true
                : e.title.toLowerCase().includes(q) ||
                  e.prompt.toLowerCase().includes(q) ||
                  e.modelLabel.toLowerCase().includes(q) ||
                  (e.templateName || '').toLowerCase().includes(q) ||
                  (e.humanComment || '').toLowerCase().includes(q)
            )
            .map((e) => {
              const eff = getEffectiveScore(e);
              const hasHuman = typeof e.humanOverallScore === 'number' && e.humanOverallScore >= 0;
              const statusMeta = REVIEW_STATUS_META[e.reviewStatus || 'pending'];
              return {
                id: e.id,
                kind: 'evaluation' as const,
                title: e.title,
                meta: [
                  e.templateName || '',
                  e.modelLabel || '',
                  statusMeta.label,
                ]
                  .filter(Boolean)
                  .join(' · '),
                scoreDisplay: hasHuman ? `${eff}/100 (AI ${e.overallScore})` : `${e.overallScore}/100`,
                scoreClass: getScoreColorClass(eff),
                createdAtMs: e.createdAtMs,
                record: e,
              };
            });

    const cmpRows =
      typeFilter === 'evaluations' || verdictFilter !== 'all' || reviewFilter !== 'all'
        ? []
        : comparisons
            .filter((c) =>
              !q
                ? true
                : c.title.toLowerCase().includes(q) ||
                  c.prompt.toLowerCase().includes(q) ||
                  c.labelA.toLowerCase().includes(q) ||
                  c.labelB.toLowerCase().includes(q) ||
                  (c.templateName || '').toLowerCase().includes(q)
            )
            .map((c) => ({
              id: c.id,
              kind: 'comparison' as const,
              title: c.title,
              meta: [
                c.templateName || '',
                `${c.labelA} vs ${c.labelB}`,
                c.blindMode ? 'Blind' : '',
              ]
                .filter(Boolean)
                .join(' · '),
              scoreDisplay:
                c.winner === 'tie' ? 'Tie' : `${c.winner === 'A' ? c.labelA : c.labelB}`,
              scoreClass: 'text-[#2563EB] dark:text-blue-400',
              createdAtMs: c.createdAtMs,
              record: c,
            }));

    return [...evalRows, ...cmpRows].sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [evaluations, comparisons, search, typeFilter, verdictFilter, reviewFilter]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'evaluation') {
        await onDeleteEvaluation(deleteTarget.id);
      } else {
        await onDeleteComparison(deleteTarget.id);
      }
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const hasAnyData = evaluations.length > 0 || comparisons.length > 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Evaluation History
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Search, filter by human review status, open full breakdowns, or manage saved records.
        </p>
      </div>

      {/* Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search titles, prompts, templates, or reviewer notes..."
            className="w-full rounded-lg border border-[#E6E9EF] dark:border-slate-700 bg-white dark:bg-[#111827] pl-9 pr-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'evaluations', label: 'Evaluations' },
                { id: 'comparisons', label: 'Comparisons' },
              ] as Array<{ id: TypeFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setTypeFilter(tab.id);
                  if (tab.id === 'comparisons') {
                    setVerdictFilter('all');
                    setReviewFilter('all');
                  }
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  typeFilter === tab.id
                    ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {typeFilter !== 'comparisons' && (
            <>
              <select
                aria-label="Filter by evaluation score band"
                value={verdictFilter}
                onChange={(e) => setVerdictFilter(e.target.value as VerdictFilter)}
                className="rounded-lg border border-[#E6E9EF] dark:border-slate-700 bg-white dark:bg-[#111827] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
              >
                <option value="all">All Scores</option>
                <option value="strong">Strong (80+)</option>
                <option value="adequate">Adequate (60–79)</option>
                <option value="needs_improvement">Needs Review (&lt;60)</option>
              </select>

              <select
                aria-label="Filter by human review status"
                value={reviewFilter}
                onChange={(e) => setReviewFilter(e.target.value as ReviewFilter)}
                className="rounded-lg border border-[#E6E9EF] dark:border-slate-700 bg-white dark:bg-[#111827] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
              >
                <option value="all">All Review States</option>
                <option value="reviewed">Human Reviewed</option>
                <option value="pending">AI Only</option>
              </select>
            </>
          )}
        </div>
      </div>

      {!hasAnyData ? (
        <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl px-6 py-16 text-center">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-2">
            No saved records yet
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
            Run an evaluation or comparison to start building your history.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('evaluate')}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>New Evaluation</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>
      ) : items.length === 0 ? (
        <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl px-6 py-12 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No records match your current search or filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setTypeFilter('all');
              setVerdictFilter('all');
              setReviewFilter('all');
            }}
            className="mt-3 text-xs font-medium text-[#2563EB] dark:text-blue-400 hover:underline cursor-pointer"
          >
            Clear filters
          </button>
        </section>
      ) : (
        <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="divide-y divide-[#E6E9EF] dark:divide-slate-800">
            {items.map((row) => (
              <div
                key={`${row.kind}-${row.id}`}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
              >
                <button
                  type="button"
                  onClick={() =>
                    row.kind === 'evaluation'
                      ? onOpenEvaluation(row.record)
                      : onOpenComparison(row.record)
                  }
                  className="min-w-0 flex-1 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded"
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {row.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {row.kind === 'comparison' ? 'Comparison' : 'Evaluation'}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    {row.meta}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatShortDate(row.createdAtMs)}</span>
                  </p>
                </button>

                <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                  <span className={`text-xs sm:text-sm font-mono tabular-nums font-semibold max-w-[180px] truncate ${row.scoreClass}`}>
                    {row.scoreDisplay}
                  </span>

                  <button
                    type="button"
                    aria-label={`Delete ${row.title}`}
                    onClick={() => setDeleteTarget({ id: row.id, title: row.title, kind: row.kind })}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-[#B91C1C] hover:bg-[#FEF2F2] dark:hover:text-red-400 dark:hover:bg-red-950/30 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.kind === 'comparison' ? 'comparison' : 'evaluation'}?`}
        description={`This will permanently remove "${deleteTarget?.title || ''}" from your saved history.`}
        confirmLabel="Delete"
        destructive
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
