// Mirror of shared/types.ts (kept inside src/ due to tsconfig rootDir: ./src)
// Must remain 100% backwards-compatible with shared/types.ts

export type UserRole = 'ORG_ADMIN' | 'TUTOR' | 'STUDENT';

export type AssignmentType = 'DIAGNOSTIC' | 'HOMEWORK';
export type AssignmentStatus = 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED';

export type ErrorType = 'NONE' | 'ARITHMETIC' | 'CONCEPTUAL' | 'UNCLEAR';
export type DiagnosisDecision =
  | 'REMEDIATE_GAP'
  | 'PROCEED_CURRENT'
  | 'INSUFFICIENT_DATA';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  nickname?: string | null;
  leaderboardOptIn?: boolean;
  organizationId: string;
}

export interface LoginRequest {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface LoginResponse {
  user: AuthUser;
}

export interface OrgOverviewResponse {
  organizationName: string;
  aiKeyConfigured: boolean;
  mockModeEnabled: boolean;
  totalPromptTokens: number;
  totalCompletionTokens: number;
  tutors: Array<{
    id: string;
    name: string;
    email: string;
    studentCount: number;
  }>;
}

export interface HighlightedStep {
  lineIndex: number;
  latex: string;
  status: 'OK' | 'ARITHMETIC_ERROR' | 'CONCEPTUAL_ERROR' | 'UNCLEAR';
  comment?: string;
}

export interface SkillStatus {
  skillId: string;
  slug: string;
  name: string;
  order: number;
  mastery: 'MASTERED' | 'FRAGILE' | 'GAP' | 'UNKNOWN';
  avgConfidencePercent: number | null;
}

export interface TaskItem {
  id: string;
  title: string;
  promptText: string;
  promptLatex?: string | null;
  skillId: string;
  skillName: string;
  difficulty: 1 | 2 | 3;
  hints: [string, string, string];
}

export interface TutorStudentSummary {
  id: string;
  name: string;
  nickname: string;
  grade: string;
  decision: DiagnosisDecision;
  hasRecurringErrorAlert: boolean;
  completedAssignments: number;
  totalAssignments: number;
  streakCycles: number;
}

export interface SubmissionReviewItem {
  id: string;
  assignmentId: string;
  taskTitle: string;
  skillName: string;
  confidencePercent: number;
  errorType: ErrorType;
  isRecurringError: boolean;
  stuckLevel: number;
  highlightedSteps: HighlightedStep[];
  aiSummary: string;
  createdAt: string;
}

export interface TutorDiagnosisResponse {
  student: {
    id: string;
    name: string;
    nickname: string;
    grade: string;
  };
  decision: DiagnosisDecision;
  diagnosisConfidencePercent: number;
  headline: string;
  reasoning: string;
  controlQuestions: string[];
  recurringErrorAlerts: Array<{
    skillName: string;
    message: string;
    occurrences: number;
  }>;
  skillGraph: SkillStatus[];
  submissions: SubmissionReviewItem[];
  recommendedTasks: TaskItem[];
  confirmedByTutor: boolean;
  aiFallbackNotice?: string;
}

export interface AssignTasksRequest {
  taskIds: string[];
  type: AssignmentType;
}

export interface CreateTaskRequest {
  title: string;
  promptText: string;
  promptLatex?: string;
  skillId: string;
  difficulty: 1 | 2 | 3;
  hints: [string, string, string];
}

export interface ConfirmDiagnosisRequest {
  decision: DiagnosisDecision;
  tutorNote?: string;
  discussedSkillIds?: string[];
}

export interface OcrResponse {
  submissionId: string;
  stepsLatex: string[];
  lowReadabilityWarning: boolean;
  warningMessage?: string;
  aiFallbackNotice?: string;
}

export interface VerifySubmissionRequest {
  verifiedStepsLatex: string[];
  editCount: number;
  confidencePercent: number;
}

export interface VerifySubmissionResponse {
  submissionId: string;
  errorType: ErrorType;
  isRecurringError: boolean;
  highlightedSteps: HighlightedStep[];
  studentFeedback: string;
  xpAwarded: number;
  antiFarmingNotice?: string;
  streakCycles: number;
  aiFallbackNotice?: string;
}

export interface StuckRequest {
  currentLevel: 0 | 1 | 2;
  currentStepsLatex?: string[];
}

export interface StuckResponse {
  newLevel: 1 | 2 | 3;
  hintText: string;
  detectedStepsLatex?: string[];
  easierMicroStepTask?: TaskItem;
  tutorNotified: boolean;
  aiFallbackNotice?: string;
}

export interface SessionQuestItem {
  id: string;
  title: string;
  current: number;
  target: number;
  completed: boolean;
  xpReward: number;
}

export interface MonthlyGoalProgress {
  monthLabel: string;
  badgeName: string;
  questsCompleted: number;
  questsTarget: number;
  unlocked: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  nickname: string;
  weeklyXp: number;
  streakCycles: number;
  isCurrentUser: boolean;
}

export interface StudentAssignmentItem {
  assignmentId: string;
  task: TaskItem;
  type: AssignmentType;
  status: AssignmentStatus;
  lastErrorType?: ErrorType;
  lastConfidencePercent?: number;
}

export interface StudentDashboardResponse {
  student: {
    id: string;
    name: string;
    nickname: string;
    leaderboardOptIn: boolean;
    streakCycles: number;
    weeklyXp: number;
    totalXp: number;
  };
  assignments: StudentAssignmentItem[];
  sessionQuests: SessionQuestItem[];
  monthlyGoal: MonthlyGoalProgress;
  weeklyLeaderboard: LeaderboardEntry[];
  weekResetLabel: string;
}

export interface UpdateStudentPreferencesRequest {
  nickname?: string;
  leaderboardOptIn?: boolean;
}
