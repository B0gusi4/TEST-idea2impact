// Shared API types — Single Source of Truth for frontend/ (Person A) and backend/ (Person B)
// Any changes here MUST be coordinated between both team members!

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
}

export interface LoginResponse {
  user: AuthUser;
}

// --- Organization (BYOK, no per-student limits, token optimization telemetry) ---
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

// --- Math Steps & Highlighted Errors ---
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
  confidencePercent: number; // 0..100
  errorType: ErrorType;
  isRecurringError: boolean;
  stuckLevel: number; // 0..3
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
  diagnosisConfidencePercent: number; // 0..100
  headline: string;
  reasoning: string;
  controlQuestions: string[]; // Non-empty when decision === 'INSUFFICIENT_DATA'
  recurringErrorAlerts: Array<{
    skillName: string;
    message: string;
    occurrences: number;
  }>;
  skillGraph: SkillStatus[];
  submissions: SubmissionReviewItem[];
  recommendedTasks: TaskItem[]; // Recommended from tutor bank; tutor approves before assigning
  confirmedByTutor: boolean;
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
  discussedSkillIds?: string[]; // Marks skills as discussed in class to trigger recurring-error detection later
}

// --- Student OCR, Verification & Stuck Flow ---
export interface OcrResponse {
  submissionId: string;
  stepsLatex: string[];
  lowReadabilityWarning: boolean;
  warningMessage?: string;
}

export interface VerifySubmissionRequest {
  verifiedStepsLatex: string[];
  editCount: number;
  confidencePercent: number; // 0..100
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
}

export interface StuckRequest {
  currentLevel: 0 | 1 | 2;
}

export interface StuckResponse {
  newLevel: 1 | 2 | 3;
  hintText: string;
  easierMicroStepTask?: TaskItem; // Provided on level 3
  tutorNotified: boolean;
}

// --- Gamification (100% Backend, 0 AI tokens) ---
export interface SessionQuestItem {
  id: string;
  title: string;
  current: number;
  target: number;
  completed: boolean;
  xpReward: number;
}

export interface MonthlyGoalProgress {
  monthLabel: string; // e.g. "Grudzień 2026"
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
    streakCycles: number; // Streak = all assigned tasks completed between tutoring sessions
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
