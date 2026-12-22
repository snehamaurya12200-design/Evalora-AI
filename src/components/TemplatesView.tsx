import { useState } from 'react';
import { Layers, Loader2, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog } from './Common.tsx';
import { RubricEditor } from './RubricEditor.tsx';
import {
  buildEqualCriteriaConfig,
  CRITERION_KEYS,
  FIELD_LIMITS,
  formatShortDate,
  totalCriteriaWeight,
  type CriterionConfig,
  type EvaluationTemplate,
  type StrictnessLevel,
} from '../types.ts';

interface TemplatesViewProps {
  templates: EvaluationTemplate[];
  onSaveTemplate: (payload: {
    id?: string;
    name: string;
    description: string;
    strictness: StrictnessLevel;
    criteria: CriterionConfig[];
  }) => Promise<EvaluationTemplate>;
  onDeleteTemplate: (id: string) => Promise<void>;
  onUseTemplate: (template: EvaluationTemplate, destination: 'evaluate' | 'compare') => void;
}

const STARTER_PRESETS: Array<{
  name: string;
  description: string;
  strictness: StrictnessLevel;
  criteria: CriterionConfig[];
}> = [
  {
    name: 'Factual Audit Rubric',
    description: 'Prioritizes factual accuracy and completeness for research and policy answers.',
    strictness: 'strict',
    criteria: [
      { key: 'accuracy', label: 'Accuracy', description: 'Factual correctness and avoidance of unsupported claims.', weight: 40 },
      { key: 'completeness', label: 'Completeness', description: 'Covers edge cases, caveats, and all prompt parts.', weight: 25 },
      { key: 'relevance', label: 'Relevance', description: 'Stays tightly grounded in the requested scope.', weight: 20 },
      { key: 'clarity', label: 'Clarity', description: 'Clear, verifiable phrasing with minimal ambiguity.', weight: 15 },
    ],
  },
  {
    name: 'Customer Support QA',
    description: 'Evaluates tone, clarity, and resolution helpfulness for user-facing replies.',
    strictness: 'balanced',
    criteria: [
      { key: 'helpfulness', label: 'Helpfulness', description: 'Clear next steps and genuine issue resolution.', weight: 30 },
      { key: 'accuracy', label: 'Accuracy', description: 'Correct policy, billing, or troubleshooting details.', weight: 25 },
      { key: 'clarity', label: 'Clarity', description: 'Easy to skim and free of technical jargon.', weight: 20 },
      {
        key: 'custom_empathy_tone',
        label: 'Empathy & Tone',
        description: 'Warm, respectful, non-defensive phrasing appropriate for customer care.',
        weight: 25,
      },
    ],
  },
];

export function TemplatesView({
  templates,
  onSaveTemplate,
  onDeleteTemplate,
  onUseTemplate,
}: TemplatesViewProps) {
  const [editing, setEditing] = useState(false);
  const [editId, setEditId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [strictness, setStrictness] = useState<StrictnessLevel>('balanced');
  const [criteria, setCriteria] = useState<CriterionConfig[]>(
    buildEqualCriteriaConfig([...CRITERION_KEYS])
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EvaluationTemplate | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openNewEditor = (preset?: (typeof STARTER_PRESETS)[number]) => {
    setEditId(undefined);
    setName(preset?.name || '');
    setDescription(preset?.description || '');
    setStrictness(preset?.strictness || 'balanced');
    setCriteria(
      preset
        ? preset.criteria.map((c) => ({ ...c }))
        : buildEqualCriteriaConfig([...CRITERION_KEYS])
    );
    setFormError(null);
    setEditing(true);
  };

  const openEdit = (tpl: EvaluationTemplate) => {
    setEditId(tpl.id);
    setName(tpl.name);
    setDescription(tpl.description);
    setStrictness(tpl.strictness);
    setCriteria(tpl.criteria.map((c) => ({ ...c })));
    setFormError(null);
    setEditing(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError('Template name is required.');
      return;
    }
    const weightTotal = totalCriteriaWeight(criteria);
    if (Math.abs(weightTotal - 100) > 0.1) {
      setFormError(`Criterion weights must total 100% (currently ${weightTotal}%).`);
      return;
    }
    setSaving(true);
    try {
      await onSaveTemplate({
        id: editId,
        name: name.trim(),
        description: description.trim(),
        strictness,
        criteria,
      });
      setEditing(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save template.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDeleteTemplate(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  if (editing) {
    return (
      <form onSubmit={(e) => void handleSave(e)} className="space-y-6 max-w-4xl">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {editId ? 'Edit Evaluation Template' : 'New Evaluation Template'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Define reusable built-in or custom criteria with weights totaling exactly 100%.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cancel
          </button>
        </div>

        {formError && (
          <div role="alert" className="text-sm text-[#B91C1C] dark:text-red-400 bg-[#FEF2F2] dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-xl px-4 py-3">
            {formError}
          </div>
        )}

        <div className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_220px] gap-4">
            <div>
              <label htmlFor="tpl-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Template Name
              </label>
              <input
                id="tpl-name"
                type="text"
                maxLength={FIELD_LIMITS.templateName}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Clinical Accuracy Audit"
                className="w-full rounded-lg border border-[#E6E9EF] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0F17] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Default Strictness
              </span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {(['lenient', 'balanced', 'strict'] as StrictnessLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setStrictness(lvl)}
                    className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      strictness === lvl
                        ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="tpl-desc" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Description <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <input
              id="tpl-desc"
              type="text"
              maxLength={FIELD_LIMITS.templateDescription}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="When should your team apply this evaluation rubric?"
              className="w-full rounded-lg border border-[#E6E9EF] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0F17] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            />
          </div>

          <div className="pt-2 border-t border-[#E6E9EF] dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Criteria &amp; Weights
            </h2>
            <RubricEditor criteria={criteria} onChange={setCriteria} />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || Math.abs(totalCriteriaWeight(criteria) - 100) > 0.1}
            className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{saving ? 'Saving...' : editId ? 'Save Changes' : 'Create Template'}</span>
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Evaluation Templates
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Build and reuse weighted rubrics with custom criteria across evaluations and comparisons.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openNewEditor()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Template</span>
        </button>
      </div>

      {templates.length === 0 ? (
        <section className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-8 text-center">
          <Layers className="w-9 h-9 text-[#2563EB] dark:text-blue-400 mx-auto mb-3 opacity-90" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
            No custom templates yet
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto mb-6">
            Start from scratch or customize one of these starter rubrics to save to your workspace.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {STARTER_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => openNewEditor(preset)}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-[#F7F8FA] dark:bg-[#0B0F17] border border-[#E6E9EF] dark:border-slate-700 hover:border-[#2563EB] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Use "{preset.name}"
              </button>
            ))}
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {templates.map((tpl) => (
            <article
              key={tpl.id}
              className="bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {tpl.name}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {tpl.criteria.length} criteria · <span className="capitalize">{tpl.strictness}</span> · Updated{' '}
                      <span className="font-mono tabular-nums">{formatShortDate(tpl.updatedAtMs)}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`Edit ${tpl.name}`}
                      onClick={() => openEdit(tpl)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${tpl.name}`}
                      onClick={() => setDeleteTarget(tpl)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-[#B91C1C] hover:bg-[#FEF2F2] dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {tpl.description && (
                  <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {tpl.description}
                  </p>
                )}

                <div className="mt-4 pt-4 border-t border-[#E6E9EF] dark:border-slate-800 space-y-2">
                  {tpl.criteria.map((c) => (
                    <div key={c.key} className="flex items-center justify-between gap-3 text-xs">
                      <span className="text-slate-700 dark:text-slate-300 truncate">{c.label}</span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                        {c.weight}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => onUseTemplate(tpl, 'evaluate')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Evaluate with Rubric</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUseTemplate(tpl, 'compare')}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0B0F17] border border-[#E6E9EF] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Compare with Rubric
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Starter presets strip when user already has templates */}
      {templates.length > 0 && (
        <section className="pt-4 border-t border-[#E6E9EF] dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
            Start from a preset rubric
          </p>
          <div className="flex flex-wrap gap-2">
            {STARTER_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => openNewEditor(preset)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-[#E6E9EF] dark:border-slate-700 hover:border-[#2563EB] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                + {preset.name}
              </button>
            ))}
          </div>
        </section>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete evaluation template?"
        description={`This will permanently remove "${deleteTarget?.name || ''}" from your saved templates. Past evaluations using this rubric will not be affected.`}
        confirmLabel="Delete Template"
        destructive
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
