import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import {
  formatShortDate,
  getEffectiveScore,
  getNormalizedCriterionResults,
  type ComparisonRecord,
  type EvaluationRecord,
  type NavView,
} from '../types.ts';

interface AnalyticsViewProps {
  evaluations: EvaluationRecord[];
  comparisons: ComparisonRecord[];
  onNavigate: (view: NavView) => void;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'does', 'not', 'are', 'but',
  'have', 'has', 'had', 'were', 'was', 'into', 'more', 'some', 'very', 'could', 'would',
  'should', 'about', 'there', 'their', 'which', 'when', 'where', 'what', 'than', 'then',
  'also', 'response', 'answer', 'model', 'user', 'prompt', 'provides', 'provided', 'make',
  'may', 'can', 'will', 'only', 'such', 'over', 'they', 'them', 'been',
]);

export function AnalyticsView({ evaluations, comparisons, onNavigate }: AnalyticsViewProps) {
  const analytics = useMemo(() => {
    const total = evaluations.length;
    const avgAi =
      total > 0 ? Math.round(evaluations.reduce((s, e) => s + e.overallScore, 0) / total) : 0;
    const avgEffective =
      total > 0 ? Math.round(evaluations.reduce((s, e) => s + getEffectiveScore(e), 0) / total) : 0;

    // Trend series: AI vs Human-adjusted
    const trends = [...evaluations]
      .slice(0, 24)
      .reverse()
      .map((e, idx) => ({
        label: `#${idx + 1}`,
        date: formatShortDate(e.createdAtMs),
        title: e.title,
        aiScore: e.overallScore,
        humanScore:
          typeof e.humanOverallScore === 'number' && e.humanOverallScore >= 0
            ? e.humanOverallScore
            : null,
      }));

    // Score distribution histogram
    const buckets = [
      { range: '0–39', count: 0 },
      { range: '40–59', count: 0 },
      { range: '60–79', count: 0 },
      { range: '80–89', count: 0 },
      { range: '90–100', count: 0 },
    ];
    for (const e of evaluations) {
      const s = getEffectiveScore(e);
      if (s < 40) buckets[0].count += 1;
      else if (s < 60) buckets[1].count += 1;
      else if (s < 80) buckets[2].count += 1;
      else if (s < 90) buckets[3].count += 1;
      else buckets[4].count += 1;
    }

    // Criterion averages across all custom & built-in results
    const criterionAgg = new Map<string, { label: string; sum: number; count: number }>();
    for (const e of evaluations) {
      for (const c of getNormalizedCriterionResults(e)) {
        const entry = criterionAgg.get(c.label) || { label: c.label, sum: 0, count: 0 };
        entry.sum += c.score;
        entry.count += 1;
        criterionAgg.set(c.label, entry);
      }
    }
    const criterionStats = Array.from(criterionAgg.values())
      .map((entry) => ({
        criterion: entry.label,
        average: Math.round((entry.sum / entry.count) * 10) / 10,
        count: entry.count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    // Human review agreement breakdown
    const reviewed = evaluations.filter(
      (e) => e.reviewStatus && e.reviewStatus !== 'pending'
    );
    const agreedCount = reviewed.filter((e) => e.reviewStatus === 'agreed').length;
    const adjustedCount = reviewed.filter((e) => e.reviewStatus === 'adjusted').length;
    const disagreedCount = reviewed.filter((e) => e.reviewStatus === 'disagreed').length;
    const agreementRate =
      reviewed.length > 0 ? Math.round((agreedCount / reviewed.length) * 100) : null;

    // Most common weakness phrases/keywords extracted from real evaluations
    const termFreq = new Map<string, number>();
    for (const e of evaluations) {
      for (const w of e.weaknesses) {
        const words = w
          .toLowerCase()
          .replace(/[^a-z0-9\s-]/g, '')
          .split(/\s+/)
          .filter((word) => word.length >= 5 && !STOP_WORDS.has(word));
        const seen = new Set<string>();
        for (const word of words) {
          if (seen.has(word)) continue;
          seen.add(word);
          termFreq.set(word, (termFreq.get(word) || 0) + 1);
        }
      }
    }
    const topWeaknessTerms = Array.from(termFreq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([term, count]) => ({ term, count }));

    // Model comparison leaderboard computed from real comparisons
    const modelMap = new Map<
      string,
      { label: string; wins: number; losses: number; ties: number; scoreSum: number; runs: number }
    >();
    const ensureModel = (label: string) => {
      const clean = label.trim() || 'Unnamed';
      const existing = modelMap.get(clean);
      if (existing) return existing;
      const created = { label: clean, wins: 0, losses: 0, ties: 0, scoreSum: 0, runs: 0 };
      modelMap.set(clean, created);
      return created;
    };
    for (const c of comparisons) {
      const a = ensureModel(c.labelA);
      const b = ensureModel(c.labelB);
      a.runs += 1;
      a.scoreSum += c.overallScoreA;
      b.runs += 1;
      b.scoreSum += c.overallScoreB;
      if (c.winner === 'A') {
        a.wins += 1;
        b.losses += 1;
      } else if (c.winner === 'B') {
        b.wins += 1;
        a.losses += 1;
      } else {
        a.ties += 1;
        b.ties += 1;
      }
    }
    const modelStats = Array.from(modelMap.values())
      .map((m) => ({
        ...m,
        avgScore: m.runs > 0 ? Math.round(m.scoreSum / m.runs) : 0,
      }))
      .sort((a, b) => b.wins - a.wins || b.avgScore - a.avgScore);

    return {
      total,
      avgAi,
      avgEffective,
      trends,
      buckets,
      criterionStats,
      reviewedCount: reviewed.length,
      agreedCount,
      adjustedCount,
      disagreedCount,
      agreementRate,
      topWeaknessTerms,
      modelStats,
    };
  }, [evaluations, comparisons]);

  if (evaluations.length === 0 && comparisons.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Real metrics derived exclusively from your stored evaluations, reviews, and comparisons.
          </p>
        </div>
        <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl px-6 py-16 text-center">
          <BarChart3 className="w-9 h-9 text-[#2563EB] dark:text-blue-400 mx-auto mb-3 opacity-90" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-2">
            Not enough data yet
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto mb-6">
            Analytics populate automatically from real saved evaluations and comparisons. No placeholder numbers are shown.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('evaluate')}
            className="px-5 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Run First Evaluation
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Analytics
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Trends, score distributions, recurring weakness themes, and human calibration across saved runs.
        </p>
      </div>

      {/* KPI summary */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Evaluations</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {analytics.total}
          </p>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Average AI Score</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {analytics.total > 0 ? `${analytics.avgAi}/100` : '—'}
          </p>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Human Reviews</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {analytics.reviewedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {analytics.agreementRate !== null ? `${analytics.agreementRate}% agreed with AI` : 'No reviews yet'}
          </p>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Comparisons Logged</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {comparisons.length}
          </p>
        </div>
      </section>

      {/* Trends + Distribution */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
            Evaluation Trends (AI vs. Human)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
            Blue shows AI scores; emerald markers show human-approved overrides
          </p>
          {analytics.trends.length === 0 ? (
            <div className="h-[250px] flex items-center justify-center text-sm text-slate-500">
              No single evaluations recorded yet.
            </div>
          ) : (
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={analytics.trends} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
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
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line type="monotone" dataKey="aiScore" name="AI Score" stroke="#2563EB" strokeWidth={2} dot={{ r: 3 }} />
                  <Line
                    type="monotone"
                    dataKey="humanScore"
                    name="Human Score"
                    stroke="#15803D"
                    strokeWidth={2}
                    connectNulls={false}
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
            Score Distribution
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
            Count of evaluations per score range
          </p>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.buckets} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" strokeOpacity={0.6} vertical={false} />
                <XAxis dataKey="range" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                    backgroundColor: '#FFFFFF',
                    color: '#0F172A',
                  }}
                />
                <Bar dataKey="count" name="Evaluations" fill="#2563EB" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Weaknesses + Criterion averages */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
            Most Common Weakness Themes
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
            Recurring keywords extracted from flagged weaknesses across your evaluations
          </p>
          {analytics.topWeaknessTerms.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
              No recurring weakness terms found yet.
            </p>
          ) : (
            <div className="space-y-3">
              {analytics.topWeaknessTerms.map((item) => {
                const max = analytics.topWeaknessTerms[0].count || 1;
                const pct = Math.round((item.count / max) * 100);
                return (
                  <div key={item.term} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200 capitalize">
                        {item.term}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {item.count} evaluation{item.count === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-[#B45309] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
            Human Review Alignment
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
            Breakdown of reviewer decisions compared to automated AI scores
          </p>
          {analytics.reviewedCount === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
              Open any evaluation and click “Review &amp; Edit Scores” to track human agreement.
            </p>
          ) : (
            <div className="space-y-4">
              {[
                { label: 'Agreed with AI', count: analytics.agreedCount, color: '#15803D' },
                { label: 'Partially Adjusted', count: analytics.adjustedCount, color: '#2563EB' },
                { label: 'Disagreed with AI', count: analytics.disagreedCount, color: '#B91C1C' },
              ].map((row) => {
                const pct = Math.round((row.count / analytics.reviewedCount) * 100);
                return (
                  <div key={row.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200">{row.label}</span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: row.color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Model Comparison Stats */}
      <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E6E9EF] dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Model Comparison Statistics
          </h2>
        </div>
        {analytics.modelStats.length === 0 ? (
          <p className="px-6 py-10 text-sm text-slate-500 dark:text-slate-400 text-center">
            Run side-by-side comparisons to view win/loss/tie records per model or draft label.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs font-medium text-slate-500 dark:text-slate-400 border-b border-[#E6E9EF] dark:border-slate-800">
                  <th className="px-6 py-3 text-left">Label</th>
                  <th className="px-4 py-3 text-right">Runs</th>
                  <th className="px-4 py-3 text-right">Wins</th>
                  <th className="px-4 py-3 text-right">Losses</th>
                  <th className="px-4 py-3 text-right">Ties</th>
                  <th className="px-6 py-3 text-right">Avg Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E9EF] dark:divide-slate-800">
                {analytics.modelStats.map((m) => (
                  <tr key={m.label}>
                    <td className="px-6 py-3 font-medium text-slate-900 dark:text-slate-100">{m.label}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">{m.runs}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#15803D] dark:text-[#4ADE80] font-semibold">{m.wins}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">{m.losses}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">{m.ties}</td>
                    <td className="px-6 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">{m.avgScore}/100</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
