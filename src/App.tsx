import { useCallback, useEffect, useState } from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from './lib/firebase.ts';
import {
  clearAllUserHistory,
  deleteComparison,
  deleteEvaluation,
  deleteTemplate,
  getOrCreateUserProfile,
  listUserComparisons,
  listUserEvaluations,
  listUserTemplates,
  saveComparison,
  saveEvaluation,
  saveHumanReview,
  saveTemplate,
  updateComparisonHumanPick,
  updateUserProfile,
} from './lib/dataService.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AuthGate } from './components/AuthGate.tsx';
import { ToastContainer, type ToastItem } from './components/Common.tsx';
import { SidebarLayout } from './components/SidebarLayout.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { NewEvaluationView } from './components/NewEvaluationView.tsx';
import { EvaluationDetailView } from './components/EvaluationDetailView.tsx';
import { ComparisonDetailView, ComparisonView } from './components/ComparisonView.tsx';
import { HistoryView } from './components/HistoryView.tsx';
import { TemplatesView } from './components/TemplatesView.tsx';
import { AnalyticsView } from './components/AnalyticsView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import type {
  ApiCompareResult,
  ApiEvaluateResult,
  ComparisonRecord,
  CriterionConfig,
  CriterionKey,
  EvaluationRecord,
  EvaluationTemplate,
  NavView,
  ReviewStatus,
  StrictnessLevel,
  ThemePreference,
  UserProfile,
} from './types.ts';

function applyTheme(preference: ThemePreference): void {
  const root = document.documentElement;
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = preference === 'dark' || (preference === 'system' && prefersDark);
  root.classList.toggle('dark', isDark);
}

function mapAuthErrorMessage(err: unknown, context: 'google' | 'login' | 'signup' | 'reset' | 'verify'): string | null {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return null;
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in popup. Please allow popups and try again.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return context === 'reset'
        ? ''
        : 'Incorrect email or password. Please check your details and try again.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Please choose a stronger password (at least 6 characters).';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/operation-not-allowed':
      return context === 'google'
        ? 'Google sign-in is not enabled for this project yet. Please use email and password.'
        : 'Email/password sign-in is not enabled in Firebase Authentication yet. Please enable it or use Google sign-in.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact your workspace administrator.';
    default:
      if (context === 'reset') return 'Unable to send reset email right now. Please try again.';
      if (context === 'verify') return 'Unable to send verification email right now. Please try again.';
      return 'Authentication failed. Please try again.';
  }
}

function EvaloraWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [evaluations, setEvaluations] = useState<EvaluationRecord[]>([]);
  const [comparisons, setComparisons] = useState<ComparisonRecord[]>([]);
  const [templates, setTemplates] = useState<EvaluationTemplate[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<NavView>('dashboard');
  const [selectedEvaluation, setSelectedEvaluation] = useState<EvaluationRecord | null>(null);
  const [selectedComparison, setSelectedComparison] = useState<ComparisonRecord | null>(null);
  const [pendingTemplate, setPendingTemplate] = useState<EvaluationTemplate | null>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((type: ToastItem['type'], message: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setIsEmailVerified(Boolean(nextUser?.emailVerified));
      setAuthReady(true);
      if (!nextUser) {
        setProfile(null);
        setEvaluations([]);
        setComparisons([]);
        setTemplates([]);
        setSelectedEvaluation(null);
        setSelectedComparison(null);
        applyTheme('light');
      }
    });
    return unsubscribe;
  }, []);

  // Load workspace records once authenticated and email is verified (required by firestore.rules)
  useEffect(() => {
    if (!authReady || !user || !isEmailVerified) return;
    let cancelled = false;
    setDataLoading(true);
    setWorkspaceError(null);

    Promise.all([
      getOrCreateUserProfile(user),
      listUserEvaluations(user.uid),
      listUserComparisons(user.uid),
      listUserTemplates(user.uid),
    ])
      .then(([loadedProfile, loadedEvaluations, loadedComparisons, loadedTemplates]) => {
        if (cancelled) return;
        setProfile(loadedProfile);
        setEvaluations(loadedEvaluations);
        setComparisons(loadedComparisons);
        setTemplates(loadedTemplates);
        applyTheme(loadedProfile.themePreference);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to load workspace data:', err);
        setWorkspaceError('Unable to load your saved evaluations. Please refresh and try again.');
      })
      .finally(() => {
        if (!cancelled) setDataLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user, isEmailVerified]);

  // React to system theme preference changes
  useEffect(() => {
    if (profile?.themePreference !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [profile?.themePreference]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const handleGoogleSignIn = useCallback(async (rememberMe: boolean) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
      await signInWithPopup(auth, googleProvider);
      if (window.location.hash) {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
      }
    } catch (err) {
      const msg = mapAuthErrorMessage(err, 'google');
      if (msg) setAuthError(msg);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleEmailSignIn = useCallback(async (email: string, password: string, rememberMe: boolean) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
      await signInWithEmailAndPassword(auth, email, password);
      if (window.location.hash) {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
      }
    } catch (err) {
      const msg = mapAuthErrorMessage(err, 'login');
      if (msg) setAuthError(msg);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleEmailSignUp = useCallback(async (fullName: string, email: string, password: string) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await setPersistence(auth, browserLocalPersistence);
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: fullName });
      await sendEmailVerification(cred.user);
      setUser(cred.user);
    } catch (err) {
      const msg = mapAuthErrorMessage(err, 'signup');
      if (msg) setAuthError(msg);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handlePasswordReset = useCallback(async (email: string) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      // Avoid enumerating whether an email exists in the system
      if (code === 'auth/user-not-found') {
        return;
      }
      const msg = mapAuthErrorMessage(err, 'reset');
      if (msg) setAuthError(msg);
      throw err;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleResendVerification = useCallback(async () => {
    if (!auth.currentUser) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err) {
      const msg = mapAuthErrorMessage(err, 'verify');
      if (msg) setAuthError(msg);
      throw err;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleCheckVerification = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    setAuthBusy(true);
    setAuthError(null);
    try {
      await auth.currentUser.reload();
      if (auth.currentUser.emailVerified) {
        await auth.currentUser.getIdToken(true);
        setUser(auth.currentUser);
        setIsEmailVerified(true);
        if (window.location.hash) {
          window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
        }
        return true;
      }
      return false;
    } catch (err) {
      const msg = mapAuthErrorMessage(err, 'verify');
      if (msg) setAuthError(msg);
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOut(auth);
    setAuthError(null);
    setActiveView('dashboard');
  }, []);

  const handleNavigate = useCallback((view: NavView) => {
    setActiveView(view);
    setSelectedEvaluation(null);
    setSelectedComparison(null);
  }, []);

  // Evaluation handlers
  const handleSaveEvaluation = useCallback(
    async (payload: {
      prompt: string;
      responseText: string;
      modelLabel: string;
      templateName?: string;
      selectedCriteria: string[];
      strictness: StrictnessLevel;
      result: ApiEvaluateResult;
    }) => {
      if (!user) throw new Error('Please sign in to save evaluations.');
      const saved = await saveEvaluation(user.uid, payload);
      setEvaluations((prev) => [saved, ...prev]);
      pushToast('success', 'Evaluation saved to history.');
      return saved;
    },
    [user, pushToast]
  );

  const handleSaveHumanReview = useCallback(
    async (
      id: string,
      review: {
        reviewStatus: ReviewStatus;
        humanOverallScore: number;
        humanCriterionScores: Record<string, number>;
        humanComment: string;
      }
    ) => {
      await saveHumanReview(id, review);
      setEvaluations((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                reviewStatus: review.reviewStatus,
                humanOverallScore: review.humanOverallScore,
                humanCriterionScores: review.humanCriterionScores,
                humanComment: review.humanComment,
                reviewedAtMs: Date.now(),
              }
            : item
        )
      );
      setSelectedEvaluation((prev) =>
        prev && prev.id === id
          ? {
              ...prev,
              reviewStatus: review.reviewStatus,
              humanOverallScore: review.humanOverallScore,
              humanCriterionScores: review.humanCriterionScores,
              humanComment: review.humanComment,
              reviewedAtMs: Date.now(),
            }
          : prev
      );
      pushToast('success', 'Human review saved.');
    },
    [pushToast]
  );

  const handleDeleteEvaluation = useCallback(
    async (id: string) => {
      await deleteEvaluation(id);
      setEvaluations((prev) => prev.filter((item) => item.id !== id));
      setSelectedEvaluation((prev) => (prev?.id === id ? null : prev));
      pushToast('info', 'Evaluation deleted.');
    },
    [pushToast]
  );

  // Comparison handlers
  const handleSaveComparison = useCallback(
    async (payload: {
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
    }) => {
      if (!user) throw new Error('Please sign in to save comparisons.');
      const saved = await saveComparison(user.uid, payload);
      setComparisons((prev) => [saved, ...prev]);
      pushToast('success', 'Comparison saved to history.');
      return saved;
    },
    [user, pushToast]
  );

  const handleSaveHumanPick = useCallback(
    async (id: string, pick: 'A' | 'B' | 'tie') => {
      await updateComparisonHumanPick(id, pick);
      setComparisons((prev) =>
        prev.map((item) => (item.id === id ? { ...item, humanPick: pick } : item))
      );
      setSelectedComparison((prev) =>
        prev && prev.id === id ? { ...prev, humanPick: pick } : prev
      );
      pushToast('success', 'Blind preference recorded.');
    },
    [pushToast]
  );

  const handleDeleteComparison = useCallback(
    async (id: string) => {
      await deleteComparison(id);
      setComparisons((prev) => prev.filter((item) => item.id !== id));
      setSelectedComparison((prev) => (prev?.id === id ? null : prev));
      pushToast('info', 'Comparison deleted.');
    },
    [pushToast]
  );

  // Template handlers
  const handleSaveTemplate = useCallback(
    async (payload: {
      id?: string;
      name: string;
      description: string;
      strictness: StrictnessLevel;
      criteria: CriterionConfig[];
    }) => {
      if (!user) throw new Error('Please sign in to save templates.');
      const saved = await saveTemplate(user.uid, payload);
      setTemplates((prev) => {
        const idx = prev.findIndex((t) => t.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        }
        return [saved, ...prev];
      });
      pushToast('success', payload.id ? 'Template updated.' : 'Template created.');
      return saved;
    },
    [user, pushToast]
  );

  const handleDeleteTemplate = useCallback(
    async (id: string) => {
      await deleteTemplate(id);
      setTemplates((prev) => prev.filter((t) => t.id !== id));
      pushToast('info', 'Template deleted.');
    },
    [pushToast]
  );

  const handleUseTemplate = useCallback(
    (template: EvaluationTemplate, destination: 'evaluate' | 'compare') => {
      setPendingTemplate(template);
      setSelectedEvaluation(null);
      setSelectedComparison(null);
      setActiveView(destination);
      pushToast('info', `Loaded "${template.name}" rubric.`);
    },
    [pushToast]
  );

  // Profile & Data Management handlers
  const handleSaveProfile = useCallback(
    async (updates: {
      displayName: string;
      photoURL: string;
      roleTitle: string;
      organization: string;
      themePreference: ThemePreference;
      defaultCriteria: CriterionKey[];
      strictness: StrictnessLevel;
      autoSave: boolean;
    }) => {
      if (!user) throw new Error('Not signed in.');
      await updateUserProfile(user.uid, updates);
      applyTheme(updates.themePreference);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              ...updates,
              updatedAtMs: Date.now(),
            }
          : prev
      );
      pushToast('success', 'Settings saved.');
    },
    [user, pushToast]
  );

  const handleClearHistory = useCallback(async () => {
    await clearAllUserHistory(
      evaluations.map((e) => e.id),
      comparisons.map((c) => c.id)
    );
    setEvaluations([]);
    setComparisons([]);
    setSelectedEvaluation(null);
    setSelectedComparison(null);
    pushToast('info', 'All saved evaluations and comparisons were cleared.');
  }, [evaluations, comparisons, pushToast]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] dark:bg-[#0B0F17]">
        <div className="text-sm font-medium text-slate-500 dark:text-slate-400">
          Loading Evalora AI...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        onGoogleSignIn={handleGoogleSignIn}
        onEmailSignIn={handleEmailSignIn}
        onEmailSignUp={handleEmailSignUp}
        onPasswordReset={handlePasswordReset}
        error={authError}
        onClearError={clearAuthError}
        busy={authBusy}
      />
    );
  }

  if (!isEmailVerified) {
    return (
      <AuthGate
        onGoogleSignIn={handleGoogleSignIn}
        onEmailSignIn={handleEmailSignIn}
        onEmailSignUp={handleEmailSignUp}
        onPasswordReset={handlePasswordReset}
        onResendVerification={handleResendVerification}
        onCheckVerification={handleCheckVerification}
        onSignOutUnverified={handleSignOut}
        pendingVerificationEmail={user.email || 'your email address'}
        error={authError}
        onClearError={clearAuthError}
        busy={authBusy}
      />
    );
  }

  return (
    <>
      <SidebarLayout
        activeView={activeView}
        onNavigate={handleNavigate}
        profile={profile}
        onSignOut={() => void handleSignOut()}
      >
        {workspaceError && (
          <div
            role="alert"
            className="mb-6 text-sm text-[#B91C1C] dark:text-red-400 bg-[#FEF2F2] dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-xl px-4 py-3"
          >
            {workspaceError}
          </div>
        )}

        {selectedEvaluation ? (
          <EvaluationDetailView
            record={selectedEvaluation}
            onBack={() => setSelectedEvaluation(null)}
            onSaveHumanReview={handleSaveHumanReview}
            onDelete={handleDeleteEvaluation}
          />
        ) : selectedComparison ? (
          <ComparisonDetailView
            record={selectedComparison}
            onBack={() => setSelectedComparison(null)}
            onSaveHumanPick={handleSaveHumanPick}
            onDelete={handleDeleteComparison}
          />
        ) : activeView === 'dashboard' ? (
          <DashboardView
            evaluations={evaluations}
            comparisons={comparisons}
            templates={templates}
            loading={dataLoading}
            onNavigate={handleNavigate}
            onOpenEvaluation={(record) => setSelectedEvaluation(record)}
            onOpenComparison={(record) => setSelectedComparison(record)}
          />
        ) : activeView === 'evaluate' ? (
          <NewEvaluationView
            uid={user.uid}
            profile={profile}
            templates={templates}
            initialTemplate={pendingTemplate}
            onClearInitialTemplate={() => setPendingTemplate(null)}
            onSaveEvaluation={handleSaveEvaluation}
            onSaveHumanReview={handleSaveHumanReview}
            onDeleteEvaluation={handleDeleteEvaluation}
          />
        ) : activeView === 'compare' ? (
          <ComparisonView
            uid={user.uid}
            profile={profile}
            templates={templates}
            initialTemplate={pendingTemplate}
            onClearInitialTemplate={() => setPendingTemplate(null)}
            onSaveComparison={handleSaveComparison}
            onSaveHumanPick={handleSaveHumanPick}
            onDeleteComparison={handleDeleteComparison}
          />
        ) : activeView === 'history' ? (
          <HistoryView
            evaluations={evaluations}
            comparisons={comparisons}
            onOpenEvaluation={(record) => setSelectedEvaluation(record)}
            onOpenComparison={(record) => setSelectedComparison(record)}
            onDeleteEvaluation={handleDeleteEvaluation}
            onDeleteComparison={handleDeleteComparison}
            onNavigate={handleNavigate}
          />
        ) : activeView === 'templates' ? (
          <TemplatesView
            templates={templates}
            onSaveTemplate={handleSaveTemplate}
            onDeleteTemplate={handleDeleteTemplate}
            onUseTemplate={handleUseTemplate}
          />
        ) : activeView === 'analytics' ? (
          <AnalyticsView
            evaluations={evaluations}
            comparisons={comparisons}
            onNavigate={handleNavigate}
          />
        ) : activeView === 'reports' ? (
          <ReportsView
            evaluations={evaluations}
            comparisons={comparisons}
            onOpenEvaluation={(record) => setSelectedEvaluation(record)}
            onOpenComparison={(record) => setSelectedComparison(record)}
            onNavigate={handleNavigate}
          />
        ) : profile ? (
          <SettingsView
            profile={profile}
            evaluations={evaluations}
            comparisons={comparisons}
            templates={templates}
            onSaveProfile={handleSaveProfile}
            onClearHistory={handleClearHistory}
            onThemePreview={applyTheme}
          />
        ) : (
          <div className="text-sm text-slate-500 dark:text-slate-400 py-10">
            Loading preferences...
          </div>
        )}
      </SidebarLayout>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <EvaloraWorkspace />
    </ErrorBoundary>
  );
}
