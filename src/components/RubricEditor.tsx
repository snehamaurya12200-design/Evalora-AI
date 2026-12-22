import { useState } from 'react';
import { AlertCircle, CheckCircle2, Plus, Scale, Trash2 } from 'lucide-react';
import {
  balanceWeightsTo100,
  CRITERION_KEYS,
  CRITERION_META,
  totalCriteriaWeight,
  type CriterionConfig,
} from '../types.ts';

interface RubricEditorProps {
  criteria: CriterionConfig[];
  onChange: (next: CriterionConfig[]) => void;
  compact?: boolean;
}

export function RubricEditor({ criteria, onChange, compact = false }: RubricEditorProps) {
  const [newLabel, setNewLabel] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const total = totalCriteriaWeight(criteria);
  const isValid = Math.abs(total - 100) <= 0.1;

  const updateWeight = (key: string, weightRaw: number) => {
    const safe = Number.isFinite(weightRaw) ? Math.max(0, Math.min(100, weightRaw)) : 0;
    onChange(criteria.map((c) => (c.key === key ? { ...c, weight: safe } : c)));
  };

  const removeCriterion = (key: string) => {
    if (criteria.length <= 1) return;
    onChange(criteria.filter((c) => c.key !== key));
  };

  const toggleBuiltin = (key: (typeof CRITERION_KEYS)[number]) => {
    const exists = criteria.some((c) => c.key === key);
    if (exists) {
      if (criteria.length <= 1) return;
      onChange(criteria.filter((c) => c.key !== key));
    } else if (criteria.length < 10) {
      onChange([
        ...criteria,
        {
          key,
          label: CRITERION_META[key].label,
          description: CRITERION_META[key].description,
          weight: 0,
        },
      ]);
    }
  };

  const handleAddCustom = () => {
    const label = newLabel.trim();
    if (!label) {
      setAddError('Enter a name for the custom criterion.');
      return;
    }
    if (criteria.length >= 10) {
      setAddError('Maximum of 10 criteria per rubric.');
      return;
    }
    const slug = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 40);
    const key = slug ? `custom_${slug}` : `custom_${Date.now()}`;
    if (criteria.some((c) => c.key === key)) {
      setAddError('A criterion with a similar name already exists.');
      return;
    }
    onChange([
      ...criteria,
      {
        key,
        label: label.slice(0, 60),
        description: newDesc.trim().slice(0, 240) || `Assess response quality for ${label}.`,
        weight: 0,
      },
    ]);
    setNewLabel('');
    setNewDesc('');
    setAddError(null);
  };

  return (
    <div className="space-y-4">
      {/* Quick toggle built-in criteria */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {CRITERION_KEYS.map((key) => {
            const active = criteria.some((c) => c.key === key);
            return (
              <button
                key={key}
                type="button"
                onClick={() => toggleBuiltin(key)}
                aria-pressed={active}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                  active
                    ? 'border-[#2563EB] bg-[#EFF6FF] dark:bg-blue-950/40 text-[#2563EB] dark:text-blue-400'
                    : 'border-[#E6E9EF] dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {active ? '✓ ' : '+ '}
                {CRITERION_META[key].label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onChange(balanceWeightsTo100(criteria))}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-[#0B0F17] border border-[#E6E9EF] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <Scale className="w-3.5 h-3.5" />
          <span>Balance Equally</span>
        </button>
      </div>

      {/* Criteria weight rows */}
      <div className="divide-y divide-[#E6E9EF] dark:divide-slate-800 border border-[#E6E9EF] dark:border-slate-800 rounded-xl bg-white dark:bg-[#0B0F17] overflow-hidden">
        {criteria.map((item) => (
          <div key={item.key} className={`flex flex-col sm:flex-row sm:items-center gap-3 ${compact ? 'px-3.5 py-2.5' : 'px-4 py-3.5'}`}>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                {item.label}
              </p>
              {!compact && item.description && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                  {item.description}
                </p>
              )}
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                aria-label={`Weight slider for ${item.label}`}
                value={item.weight}
                onChange={(e) => updateWeight(item.key, Number(e.target.value))}
                className="w-24 sm:w-28 accent-[#2563EB] cursor-pointer"
              />
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  aria-label={`Weight percentage for ${item.label}`}
                  value={item.weight}
                  onChange={(e) => updateWeight(item.key, Number(e.target.value))}
                  className="w-16 rounded-md border border-[#E6E9EF] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#111827] px-2 py-1 text-right text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                />
                <span className="text-xs text-slate-400 font-mono">%</span>
              </div>
              <button
                type="button"
                disabled={criteria.length <= 1}
                aria-label={`Remove ${item.label}`}
                onClick={() => removeCriterion(item.key)}
                className="p-1 text-slate-400 hover:text-[#B91C1C] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add custom criterion */}
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          maxLength={60}
          value={newLabel}
          onChange={(e) => {
            setNewLabel(e.target.value);
            if (addError) setAddError(null);
          }}
          placeholder="Custom criterion name (e.g., Tone Empathy)"
          className="sm:w-56 rounded-lg border border-[#E6E9EF] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0F17] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
        />
        <input
          type="text"
          maxLength={240}
          value={newDesc}
          onChange={(e) => setNewDesc(e.target.value)}
          placeholder="Scoring guidance (optional)"
          className="flex-1 rounded-lg border border-[#E6E9EF] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0F17] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
        />
        <button
          type="button"
          onClick={handleAddCustom}
          className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium text-[#2563EB] dark:text-blue-400 bg-[#EFF6FF] dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-950/60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Custom</span>
        </button>
      </div>
      {addError && <p className="text-xs text-[#B91C1C] dark:text-red-400">{addError}</p>}

      {/* Weight validation indicator */}
      <div
        className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium ${
          isValid
            ? 'bg-emerald-50/80 dark:bg-emerald-950/30 text-[#15803D] dark:text-[#4ADE80]'
            : 'bg-red-50/80 dark:bg-red-950/30 text-[#B91C1C] dark:text-[#F87171]'
        }`}
      >
        <div className="flex items-center gap-2">
          {isValid ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>
            {isValid
              ? 'Scoring weights are balanced and total 100%.'
              : `Weights must total 100% before running or saving (currently ${total}%).`}
          </span>
        </div>
        <span className="font-mono tabular-nums font-semibold shrink-0">{total}%</span>
      </div>
    </div>
  );
}
