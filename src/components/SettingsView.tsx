import { useEffect, useState } from 'react';
import { Check, Download, Loader2, Trash2 } from 'lucide-react';
import { ConfirmDialog } from './Common.tsx';
import { triggerTextDownload } from './EvaluationDetailView.tsx';
import {
  CRITERION_KEYS,
  CRITERION_META,
  FIELD_LIMITS,
  formatShortDate,
  getEffectiveScore,
  REVIEW_STATUS_META,
  VERDICT_META,
  type ComparisonRecord,
  type CriterionKey,
  type EvaluationRecord,
  type EvaluationTemplate,
  type StrictnessLevel,
  type ThemePreference,
  type UserProfile,
} from '../types.ts';

interface SettingsViewProps {
  profile: UserProfile;
  evaluations: EvaluationRecord[];
  comparisons: ComparisonRecord[];
  templates: EvaluationTemplate[];
  onSaveProfile: (updates: {
    displayName: string;
    photoURL: string;
    roleTitle: string;
    organization: string;
    themePreference: ThemePreference;
    defaultCriteria: CriterionKey[];
    strictness: StrictnessLevel;
    autoSave: boolean;
  }) => Promise<void>;
  onClearHistory: () => Promise<void>;
  onThemePreview: (theme: ThemePreference) => void;
}

export function SettingsView({
  profile,
  evaluations,
  comparisons,
  templates,
  onSaveProfile,
  onClearHistory,
  onThemePreview,
}: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [roleTitle, setRoleTitle] = useState(profile.roleTitle);
  const [organization, setOrganization] = useState(profile.organization);
  const [themePreference, setThemePreference] = useState<ThemePreference>(profile.themePreference);
  const [defaultCriteria, setDefaultCriteria] = useState<CriterionKey[]>(profile.defaultCriteria);
  const [strictness, setStrictness] = useState<StrictnessLevel>(profile.strictness);
  const [autoSave, setAutoSave] = useState<boolean>(profile.autoSave);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setRoleTitle(profile.roleTitle);
    setOrganization(profile.organization);
    setThemePreference(profile.themePreference);
    setDefaultCriteria(profile.defaultCriteria);
    setStrictness(profile.strictness);
    setAutoSave(profile.autoSave);
  }, [profile]);

  const toggleCriterion = (key: CriterionKey) => {
    setDefaultCriteria((prev) => {
      if (prev.includes(key)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== key);
      }
      return [...prev, key];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSaveProfile({
        displayName,
        photoURL: profile.photoURL,
        roleTitle,
        organization,
        themePreference,
        defaultCriteria,
        strictness,
        autoSave,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportEvaluationsCsv = () => {
    const esc = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const header = [
      'Title',
      'Date',
      'Template',
      'Model Label',
      'Strictness',
      'AI Score (/100)',
      'Human Score (/100)',
      'Review Status',
      'Verdict',
    ];
    const rows = evaluations.map((e) => [
      esc(e.title),
      esc(formatShortDate(e.createdAtMs)),
      esc(e.templateName || 'Default'),
      esc(e.modelLabel),
      esc(e.strictness),
      e.overallScore,
      typeof e.humanOverallScore === 'number' && e.humanOverallScore >= 0 ? e.humanOverallScore : '',
      esc(REVIEW_STATUS_META[e.reviewStatus || 'pending'].label),
      esc(VERDICT_META[e.verdict].label),
    ]);
    triggerTextDownload(
      `evalora-evaluations-${new Date().toISOString().slice(0, 10)}.csv`,
      [header.join(','), ...rows.map((r) => r.join(','))].join('\n'),
      'text/csv;charset=utf-8'
    );
  };

  const handleExportJson = () => {
    const bundle = {
      exportedAt: new Date().toISOString(),
      workspace: 'Evalora AI',
      evaluations: evaluations.map((e) => ({ ...e, effectiveScore: getEffectiveScore(e) })),
      comparisons,
      templates,
    };
    triggerTextDownload(
      `evalora-workspace-export-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(bundle, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const handleConfirmClear = async () => {
    setClearing(true);
    try {
      await onClearHistory();
      setConfirmClear(false);
    } finally {
      setClearing(false);
    }
  };

  const totalRecords = evaluations.length + comparisons.length;

  return (
    <div className="space-y-6 max-w-3xl">
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage your profile, theme, evaluation defaults, and workspace exports.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="text-sm text-[#B91C1C] dark:text-red-400 bg-[#FEF2F2] dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-xl px-4 py-3"
          >
            {error}
          </div>
        )}

        {/* User profile */}
        <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6 space-y-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Profile Settings
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-name" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Display Name
              </label>
              <input
                id="set-name"
                type="text"
                maxLength={FIELD_LIMITS.displayName}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-lg border border-[#E6E9EF] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0F17] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
              />
            </div>
            <div>
              <label htmlFor="set-email" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Email Address
              </label>
              <input
                id="set-email"
                type="email"
                value={profile.email}
                disabled
                className="w-full rounded-lg border border-[#E6E9EF] dark:border-slate-800 bg-slate-100 dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-500 dark:text-slate-400 cursor-not-allowed"
              />
            </div>
            <div>
              <label htmlFor="set-role" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Role or Title
              </label>
              <input
                id="set-role"
                type="text"
                maxLength={FIELD_LIMITS.roleTitle}
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="e.g., AI Quality Lead"
                className="w-full rounded-lg border border-[#E6E9EF] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0F17] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
              />
            </div>
            <div>
              <label htmlFor="set-org" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Organization
              </label>
              <input
                id="set-org"
                type="text"
                maxLength={FIELD_LIMITS.organization}
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="e.g., Acme Labs"
                className="w-full rounded-lg border border-[#E6E9EF] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0F17] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
              />
            </div>
          </div>
        </section>

        {/* Theme preference */}
        <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Theme Preferences
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Choose your preferred workspace appearance.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(['light', 'dark', 'system'] as ThemePreference[]).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => {
                  setThemePreference(option);
                  onThemePreview(option);
                }}
                className={`px-4 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  themePreference === option
                    ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {option}
              </button>
            ))}
          </div>
        </section>

        {/* Evaluation preferences */}
        <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6 space-y-6">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Evaluation Preferences
          </h2>

          <div>
            <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
              Default Criteria
            </span>
            <div className="flex flex-wrap gap-2">
              {CRITERION_KEYS.map((key) => {
                const active = defaultCriteria.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleCriterion(key)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'border-[#2563EB] bg-[#EFF6FF] dark:bg-blue-950/40 text-[#2563EB] dark:text-blue-400'
                        : 'border-[#E6E9EF] dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5" />}
                    <span>{CRITERION_META[key].label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
              Default Scoring Strictness
            </span>
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(['lenient', 'balanced', 'strict'] as StrictnessLevel[]).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setStrictness(level)}
                  className={`px-4 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    strictness === level
                      ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-start gap-3 cursor-pointer pt-2 border-t border-[#E6E9EF] dark:border-slate-800">
            <input
              type="checkbox"
              checked={autoSave}
              onChange={(e) => setAutoSave(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
            />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Automatically save completed evaluations
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                When disabled, review results before deciding to save them to history.
              </p>
            </div>
          </label>
        </section>

        <div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{saving ? 'Saving...' : 'Save Preferences'}</span>
          </button>
        </div>
      </form>

      {/* Data Management & Export Options */}
      <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Data Management &amp; Export
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Currently storing {evaluations.length} evaluation{evaluations.length === 1 ? '' : 's'},{' '}
            {comparisons.length} comparison{comparisons.length === 1 ? '' : 's'}, and{' '}
            {templates.length} template{templates.length === 1 ? '' : 's'}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={totalRecords === 0 && templates.length === 0}
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-[#F7F8FA] dark:bg-[#0B0F17] border border-[#E6E9EF] dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Full Backup (.json)</span>
          </button>

          <button
            type="button"
            disabled={evaluations.length === 0}
            onClick={handleExportEvaluationsCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-[#F7F8FA] dark:bg-[#0B0F17] border border-[#E6E9EF] dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Evaluations (.csv)</span>
          </button>
        </div>

        <div className="pt-4 border-t border-[#E6E9EF] dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Clear saved history
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Permanently deletes all saved evaluations and comparisons. Templates are kept.
            </p>
          </div>
          <button
            type="button"
            disabled={totalRecords === 0}
            onClick={() => setConfirmClear(true)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#B91C1C] dark:text-red-400 border border-red-200 dark:border-red-900/50 hover:bg-[#FEF2F2] dark:hover:bg-red-950/30 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear History</span>
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={confirmClear}
        title="Clear all saved history?"
        description={`This will permanently delete all ${evaluations.length} evaluation(s) and ${comparisons.length} comparison(s) from your account. This action cannot be undone.`}
        confirmLabel="Delete All History"
        destructive
        busy={clearing}
        onConfirm={handleConfirmClear}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
