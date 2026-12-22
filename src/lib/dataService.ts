import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import {
  AUTOMATED_DISCLAIMER,
  CRITERION_KEYS,
  FIELD_LIMITS,
  type ApiCompareResult,
  type ApiEvaluateResult,
  type ComparisonCriterionResult,
  type ComparisonRecord,
  type CriterionConfig,
  type CriterionKey,
  type CriterionResult,
  type EvaluationRecord,
  type EvaluationTemplate,
  type FlaggedExcerpt,
  type ReviewStatus,
  type StrictnessLevel,
  type ThemePreference,
  type UserProfile,
} from '../types.ts';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

function clampText(value: string, maxLen: number): string {
  const trimmed = value.trim();
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return -1;
  return Math.max(-1, Math.min(10, Math.round(value * 10) / 10));
}

function clampOverall(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function sanitizeHttpsUrl(url: string | null | undefined): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (trimmed.startsWith('https://') && trimmed.length <= 500) {
    return trimmed;
  }
  return '';
}

function sanitizeBuiltinCriteria(criteria: CriterionKey[]): CriterionKey[] {
  const filtered = Array.from(
    new Set(criteria.filter((key) => CRITERION_KEYS.includes(key)))
  ).slice(0, 5);
  return filtered.length > 0 ? filtered : [...CRITERION_KEYS];
}

function sanitizeCriteriaKeys(keys: string[]): string[] {
  const filtered = Array.from(
    new Set(keys.map((k) => k.trim()).filter((k) => k.length >= 1 && k.length <= 64))
  ).slice(0, 10);
  return filtered.length > 0 ? filtered : [...CRITERION_KEYS];
}

function sanitizeStringArray(items: string[], maxItems: number): string[] {
  return items
    .map((item) => clampText(item, 480))
    .filter((item) => item.length > 0)
    .slice(0, maxItems);
}

function sanitizeCriterionResults(items: CriterionResult[] | undefined): CriterionResult[] {
  if (!Array.isArray(items)) return [];
  return items.slice(0, 10).map((item) => ({
    key: clampText(item.key, 64),
    label: clampText(item.label, 60),
    score: Math.max(0, Math.min(10, Math.round(item.score * 10) / 10)),
    weight: Math.max(0, Math.min(100, Math.round(item.weight * 10) / 10)),
    reason: clampText(item.reason, FIELD_LIMITS.reason),
  }));
}

function sanitizeComparisonCriterionResults(
  items: ComparisonCriterionResult[] | undefined
): ComparisonCriterionResult[] {
  if (!Array.isArray(items)) return [];
  return items.slice(0, 10).map((item) => ({
    key: clampText(item.key, 64),
    label: clampText(item.label, 60),
    weight: Math.max(0, Math.min(100, Math.round(item.weight * 10) / 10)),
    scoreA: Math.max(0, Math.min(10, Math.round(item.scoreA * 10) / 10)),
    scoreB: Math.max(0, Math.min(10, Math.round(item.scoreB * 10) / 10)),
  }));
}

function sanitizeFlaggedExcerpts(items: FlaggedExcerpt[] | undefined): FlaggedExcerpt[] {
  if (!Array.isArray(items)) return [];
  return items
    .slice(0, 12)
    .map((item) => ({
      quote: clampText(item.quote, 220),
      issue: clampText(item.issue, 300),
      severity:
        item.severity === 'high' || item.severity === 'medium' || item.severity === 'low'
          ? item.severity
          : ('medium' as const),
    }))
    .filter((item) => item.quote.length > 0 && item.issue.length > 0);
}

function sanitizeTemplateCriteria(items: CriterionConfig[]): CriterionConfig[] {
  return items.slice(0, 10).map((item) => ({
    key: clampText(item.key.replace(/[^a-zA-Z0-9_\-]/g, '_'), 64) || 'custom',
    label: clampText(item.label, 60) || 'Criterion',
    description: clampText(item.description || '', 240),
    weight: Math.max(0, Math.min(100, Math.round(item.weight * 10) / 10)),
  }));
}

function generateDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now()}_${rand}`;
}

// ---------- User Profile ----------
export async function getOrCreateUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);

    if (snap.exists()) {
      const data = snap.data();
      return {
        ownerId: String(data.ownerId || user.uid),
        displayName: String(data.displayName || user.displayName || ''),
        email: String(data.email || user.email || ''),
        photoURL: sanitizeHttpsUrl(typeof data.photoURL === 'string' ? data.photoURL : user.photoURL),
        roleTitle: String(data.roleTitle || ''),
        organization: String(data.organization || ''),
        themePreference: (data.themePreference as ThemePreference) || 'light',
        defaultCriteria: sanitizeBuiltinCriteria((data.defaultCriteria as CriterionKey[]) || [...CRITERION_KEYS]),
        strictness: (data.strictness as StrictnessLevel) || 'balanced',
        autoSave: typeof data.autoSave === 'boolean' ? data.autoSave : true,
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    }

    const email = clampText(user.email || '', 200);
    const newProfile = {
      ownerId: user.uid,
      displayName: clampText(user.displayName || email.split('@')[0] || 'User', FIELD_LIMITS.displayName),
      email,
      photoURL: sanitizeHttpsUrl(user.photoURL),
      roleTitle: '',
      organization: '',
      themePreference: 'light' as ThemePreference,
      defaultCriteria: [...CRITERION_KEYS] as CriterionKey[],
      strictness: 'balanced' as StrictnessLevel,
      autoSave: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, newProfile);

    return {
      ownerId: newProfile.ownerId,
      displayName: newProfile.displayName,
      email: newProfile.email,
      photoURL: newProfile.photoURL,
      roleTitle: newProfile.roleTitle,
      organization: newProfile.organization,
      themePreference: newProfile.themePreference,
      defaultCriteria: newProfile.defaultCriteria,
      strictness: newProfile.strictness,
      autoSave: newProfile.autoSave,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
    displayName: string;
    photoURL: string;
    roleTitle: string;
    organization: string;
    themePreference: ThemePreference;
    defaultCriteria: CriterionKey[];
    strictness: StrictnessLevel;
    autoSave: boolean;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clampText(updates.displayName, FIELD_LIMITS.displayName),
      photoURL: sanitizeHttpsUrl(updates.photoURL),
      roleTitle: clampText(updates.roleTitle, FIELD_LIMITS.roleTitle),
      organization: clampText(updates.organization, FIELD_LIMITS.organization),
      themePreference: updates.themePreference,
      defaultCriteria: sanitizeBuiltinCriteria(updates.defaultCriteria),
      strictness: updates.strictness,
      autoSave: Boolean(updates.autoSave),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------- Evaluation Templates ----------
export async function listUserTemplates(uid: string): Promise<EvaluationTemplate[]> {
  const path = 'templates';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    const items: EvaluationTemplate[] = snap.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: String(data.ownerId),
        name: String(data.name || 'Untitled Template'),
        description: String(data.description || ''),
        strictness: (data.strictness as StrictnessLevel) || 'balanced',
        criteria: Array.isArray(data.criteria)
          ? (data.criteria as CriterionConfig[]).map((c) => ({
              key: String(c.key),
              label: String(c.label),
              description: String(c.description || ''),
              weight: Number(c.weight ?? 0),
            }))
          : [],
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
    return items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveTemplate(
  uid: string,
  payload: {
    id?: string;
    name: string;
    description: string;
    strictness: StrictnessLevel;
    criteria: CriterionConfig[];
  }
): Promise<EvaluationTemplate> {
  const isUpdate = Boolean(payload.id);
  const id = payload.id || generateDocId('tpl');
  const path = `templates/${id}`;
  const cleanCriteria = sanitizeTemplateCriteria(payload.criteria);

  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'templates', id), {
        name: clampText(payload.name, FIELD_LIMITS.templateName),
        description: clampText(payload.description, FIELD_LIMITS.templateDescription),
        strictness: payload.strictness,
        criteria: cleanCriteria,
        updatedAt: serverTimestamp(),
      });
      return {
        id,
        ownerId: uid,
        name: clampText(payload.name, FIELD_LIMITS.templateName),
        description: clampText(payload.description, FIELD_LIMITS.templateDescription),
        strictness: payload.strictness,
        criteria: cleanCriteria,
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };
    }

    const docData = {
      ownerId: uid,
      name: clampText(payload.name, FIELD_LIMITS.templateName),
      description: clampText(payload.description, FIELD_LIMITS.templateDescription),
      strictness: payload.strictness,
      criteria: cleanCriteria,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'templates', id), docData);
    return {
      id,
      ownerId: uid,
      name: docData.name,
      description: docData.description,
      strictness: docData.strictness,
      criteria: cleanCriteria,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteTemplate(id: string): Promise<void> {
  const path = `templates/${id}`;
  try {
    await deleteDoc(doc(db, 'templates', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Evaluations ----------
export async function listUserEvaluations(uid: string): Promise<EvaluationRecord[]> {
  const path = 'evaluations';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    const items: EvaluationRecord[] = snap.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: String(data.ownerId),
        title: String(data.title || 'Evaluation'),
        prompt: String(data.prompt || ''),
        responseText: String(data.responseText || ''),
        modelLabel: String(data.modelLabel || ''),
        selectedCriteria: sanitizeCriteriaKeys((data.selectedCriteria as string[]) || [...CRITERION_KEYS]),
        accuracyScore: Number(data.accuracyScore ?? -1),
        relevanceScore: Number(data.relevanceScore ?? -1),
        clarityScore: Number(data.clarityScore ?? -1),
        completenessScore: Number(data.completenessScore ?? -1),
        helpfulnessScore: Number(data.helpfulnessScore ?? -1),
        accuracyReason: String(data.accuracyReason || ''),
        relevanceReason: String(data.relevanceReason || ''),
        clarityReason: String(data.clarityReason || ''),
        completenessReason: String(data.completenessReason || ''),
        helpfulnessReason: String(data.helpfulnessReason || ''),
        overallScore: Number(data.overallScore ?? 0),
        verdict: (data.verdict as EvaluationRecord['verdict']) || 'adequate',
        summary: String(data.summary || ''),
        weaknesses: Array.isArray(data.weaknesses) ? data.weaknesses.map(String) : [],
        suggestions: Array.isArray(data.suggestions) ? data.suggestions.map(String) : [],
        disclaimer: String(data.disclaimer || AUTOMATED_DISCLAIMER),
        strictness: (data.strictness as StrictnessLevel) || 'balanced',
        templateName: typeof data.templateName === 'string' ? data.templateName : '',
        criterionResults: Array.isArray(data.criterionResults)
          ? (data.criterionResults as CriterionResult[])
          : undefined,
        flaggedExcerpts: Array.isArray(data.flaggedExcerpts)
          ? (data.flaggedExcerpts as FlaggedExcerpt[])
          : undefined,
        reviewStatus: (data.reviewStatus as ReviewStatus) || 'pending',
        humanOverallScore:
          typeof data.humanOverallScore === 'number' ? data.humanOverallScore : -1,
        humanCriterionScores:
          data.humanCriterionScores && typeof data.humanCriterionScores === 'object'
            ? (data.humanCriterionScores as Record<string, number>)
            : undefined,
        humanComment: typeof data.humanComment === 'string' ? data.humanComment : '',
        reviewedAtMs: data.reviewedAt ? toMillis(data.reviewedAt) : undefined,
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: data.updatedAt ? toMillis(data.updatedAt) : undefined,
      };
    });
    return items.sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveEvaluation(
  uid: string,
  payload: {
    prompt: string;
    responseText: string;
    modelLabel: string;
    templateName?: string;
    selectedCriteria: string[];
    strictness: StrictnessLevel;
    result: ApiEvaluateResult;
  }
): Promise<EvaluationRecord> {
  const id = generateDocId('eval');
  const path = `evaluations/${id}`;
  const selectedCriteria = sanitizeCriteriaKeys(payload.selectedCriteria);
  const { result } = payload;

  const criterionResults = sanitizeCriterionResults(result.criterionResults);
  const flaggedExcerpts = sanitizeFlaggedExcerpts(result.flaggedExcerpts);

  const docData = {
    ownerId: uid,
    title: clampText(result.title || 'Response Evaluation', FIELD_LIMITS.title),
    prompt: clampText(payload.prompt, FIELD_LIMITS.prompt),
    responseText: clampText(payload.responseText, FIELD_LIMITS.response),
    modelLabel: clampText(payload.modelLabel, FIELD_LIMITS.label),
    templateName: clampText(payload.templateName || '', FIELD_LIMITS.templateName),
    selectedCriteria,
    accuracyScore: clampScore(result.scores.accuracy),
    relevanceScore: clampScore(result.scores.relevance),
    clarityScore: clampScore(result.scores.clarity),
    completenessScore: clampScore(result.scores.completeness),
    helpfulnessScore: clampScore(result.scores.helpfulness),
    accuracyReason: clampText(result.reasons.accuracy || '', FIELD_LIMITS.reason),
    relevanceReason: clampText(result.reasons.relevance || '', FIELD_LIMITS.reason),
    clarityReason: clampText(result.reasons.clarity || '', FIELD_LIMITS.reason),
    completenessReason: clampText(result.reasons.completeness || '', FIELD_LIMITS.reason),
    helpfulnessReason: clampText(result.reasons.helpfulness || '', FIELD_LIMITS.reason),
    criterionResults,
    flaggedExcerpts,
    overallScore: clampOverall(result.overallScore),
    verdict: result.verdict,
    summary: clampText(result.summary || 'Evaluation completed.', FIELD_LIMITS.summary),
    weaknesses: sanitizeStringArray(result.weaknesses, FIELD_LIMITS.weaknesses),
    suggestions: sanitizeStringArray(result.suggestions, FIELD_LIMITS.suggestions),
    disclaimer: clampText(result.disclaimer || AUTOMATED_DISCLAIMER, FIELD_LIMITS.disclaimer),
    strictness: payload.strictness,
    reviewStatus: 'pending' as ReviewStatus,
    humanOverallScore: -1,
    humanCriterionScores: {},
    humanComment: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'evaluations', id), docData);
    return {
      ...docData,
      id,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveHumanReview(
  id: string,
  review: {
    reviewStatus: ReviewStatus;
    humanOverallScore: number;
    humanCriterionScores: Record<string, number>;
    humanComment: string;
  }
): Promise<void> {
  const path = `evaluations/${id}`;
  const cleanScores: Record<string, number> = {};
  for (const [key, value] of Object.entries(review.humanCriterionScores).slice(0, 10)) {
    cleanScores[clampText(key, 64)] = Math.max(0, Math.min(10, Math.round(Number(value) * 10) / 10));
  }

  try {
    await updateDoc(doc(db, 'evaluations', id), {
      reviewStatus: review.reviewStatus,
      humanOverallScore: clampOverall(review.humanOverallScore),
      humanCriterionScores: cleanScores,
      humanComment: clampText(review.humanComment, FIELD_LIMITS.humanComment),
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEvaluation(id: string): Promise<void> {
  const path = `evaluations/${id}`;
  try {
    await deleteDoc(doc(db, 'evaluations', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Comparisons ----------
export async function listUserComparisons(uid: string): Promise<ComparisonRecord[]> {
  const path = 'comparisons';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    const items: ComparisonRecord[] = snap.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: String(data.ownerId),
        title: String(data.title || 'Comparison'),
        prompt: String(data.prompt || ''),
        labelA: String(data.labelA || 'Response A'),
        labelB: String(data.labelB || 'Response B'),
        responseA: String(data.responseA || ''),
        responseB: String(data.responseB || ''),
        selectedCriteria: sanitizeCriteriaKeys((data.selectedCriteria as string[]) || [...CRITERION_KEYS]),
        overallScoreA: Number(data.overallScoreA ?? 0),
        overallScoreB: Number(data.overallScoreB ?? 0),
        accuracyScoreA: Number(data.accuracyScoreA ?? -1),
        relevanceScoreA: Number(data.relevanceScoreA ?? -1),
        clarityScoreA: Number(data.clarityScoreA ?? -1),
        completenessScoreA: Number(data.completenessScoreA ?? -1),
        helpfulnessScoreA: Number(data.helpfulnessScoreA ?? -1),
        accuracyScoreB: Number(data.accuracyScoreB ?? -1),
        relevanceScoreB: Number(data.relevanceScoreB ?? -1),
        clarityScoreB: Number(data.clarityScoreB ?? -1),
        completenessScoreB: Number(data.completenessScoreB ?? -1),
        helpfulnessScoreB: Number(data.helpfulnessScoreB ?? -1),
        strengthsA: Array.isArray(data.strengthsA) ? data.strengthsA.map(String) : [],
        weaknessesA: Array.isArray(data.weaknessesA) ? data.weaknessesA.map(String) : [],
        strengthsB: Array.isArray(data.strengthsB) ? data.strengthsB.map(String) : [],
        weaknessesB: Array.isArray(data.weaknessesB) ? data.weaknessesB.map(String) : [],
        winner: data.winner === 'A' || data.winner === 'B' ? data.winner : 'tie',
        winnerReason: String(data.winnerReason || ''),
        summary: String(data.summary || ''),
        disclaimer: String(data.disclaimer || AUTOMATED_DISCLAIMER),
        strictness: (data.strictness as StrictnessLevel) || 'balanced',
        templateName: typeof data.templateName === 'string' ? data.templateName : '',
        criterionResults: Array.isArray(data.criterionResults)
          ? (data.criterionResults as ComparisonCriterionResult[])
          : undefined,
        blindMode: Boolean(data.blindMode),
        humanPick:
          data.humanPick === 'A' || data.humanPick === 'B' || data.humanPick === 'tie'
            ? data.humanPick
            : '',
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: data.updatedAt ? toMillis(data.updatedAt) : undefined,
      };
    });
    return items.sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveComparison(
  uid: string,
  payload: {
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
  }
): Promise<ComparisonRecord> {
  const id = generateDocId('cmp');
  const path = `comparisons/${id}`;
  const selectedCriteria = sanitizeCriteriaKeys(payload.selectedCriteria);
  const { result } = payload;

  const criterionResults = sanitizeComparisonCriterionResults(result.criterionResults);

  const docData = {
    ownerId: uid,
    title: clampText(result.title || 'Response Comparison', FIELD_LIMITS.title),
    prompt: clampText(payload.prompt, FIELD_LIMITS.prompt),
    labelA: clampText(payload.labelA || 'Response A', FIELD_LIMITS.label),
    labelB: clampText(payload.labelB || 'Response B', FIELD_LIMITS.label),
    responseA: clampText(payload.responseA, FIELD_LIMITS.response),
    responseB: clampText(payload.responseB, FIELD_LIMITS.response),
    templateName: clampText(payload.templateName || '', FIELD_LIMITS.templateName),
    blindMode: Boolean(payload.blindMode),
    humanPick: '' as '' | 'A' | 'B' | 'tie',
    selectedCriteria,
    criterionResults,
    overallScoreA: clampOverall(result.overallScoreA),
    overallScoreB: clampOverall(result.overallScoreB),
    accuracyScoreA: clampScore(result.scoresA.accuracy),
    relevanceScoreA: clampScore(result.scoresA.relevance),
    clarityScoreA: clampScore(result.scoresA.clarity),
    completenessScoreA: clampScore(result.scoresA.completeness),
    helpfulnessScoreA: clampScore(result.scoresA.helpfulness),
    accuracyScoreB: clampScore(result.scoresB.accuracy),
    relevanceScoreB: clampScore(result.scoresB.relevance),
    clarityScoreB: clampScore(result.scoresB.clarity),
    completenessScoreB: clampScore(result.scoresB.completeness),
    helpfulnessScoreB: clampScore(result.scoresB.helpfulness),
    strengthsA: sanitizeStringArray(result.strengthsA, FIELD_LIMITS.comparePoints),
    weaknessesA: sanitizeStringArray(result.weaknessesA, FIELD_LIMITS.comparePoints),
    strengthsB: sanitizeStringArray(result.strengthsB, FIELD_LIMITS.comparePoints),
    weaknessesB: sanitizeStringArray(result.weaknessesB, FIELD_LIMITS.comparePoints),
    winner: result.winner,
    winnerReason: clampText(result.winnerReason || 'Comparison complete.', FIELD_LIMITS.winnerReason),
    summary: clampText(result.summary || 'Comparison complete.', FIELD_LIMITS.summary),
    disclaimer: clampText(result.disclaimer || AUTOMATED_DISCLAIMER, FIELD_LIMITS.disclaimer),
    strictness: payload.strictness,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'comparisons', id), docData);
    return {
      ...docData,
      id,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateComparisonHumanPick(
  id: string,
  humanPick: 'A' | 'B' | 'tie'
): Promise<void> {
  const path = `comparisons/${id}`;
  try {
    await updateDoc(doc(db, 'comparisons', id), {
      humanPick,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteComparison(id: string): Promise<void> {
  const path = `comparisons/${id}`;
  try {
    await deleteDoc(doc(db, 'comparisons', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Bulk Data Management ----------
export async function clearAllUserHistory(
  evaluationIds: string[],
  comparisonIds: string[]
): Promise<void> {
  const allRefs = [
    ...evaluationIds.map((id) => doc(db, 'evaluations', id)),
    ...comparisonIds.map((id) => doc(db, 'comparisons', id)),
  ];
  try {
    for (let i = 0; i < allRefs.length; i += 400) {
      const batch = writeBatch(db);
      for (const ref of allRefs.slice(i, i + 400)) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'evaluations/comparisons');
  }
}
