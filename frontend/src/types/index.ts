// ── Common types ──

export type ActionType = 'CLICK' | 'INPUT' | 'SELECT_CHANGE' | 'KEY_PRESS' | 'NAVIGATION' | 'SCROLL';

export type ModerationStatus = 'PENDING' | 'APPROVED' | 'DECLINED' | 'DISABLED';

export interface SemanticInfo {
  labelText?: string;
  textContent?: string;
  placeholder?: string;
  title?: string;
  ariaLabel?: string;
  name?: string;
  id?: string;
  type?: string;
  parentText?: string;
}

export interface SelectOption {
  text: string;
  value: string;
}

export interface RecordedEvent {
  type: ActionType;
  timestamp: number;
  url: string;
  targetText?: string;
  containerHint?: string;
  cssSelector?: string;
  xpath?: string;
  elementTag?: string;
  value?: string;
  key?: string;
  semanticInfo?: SemanticInfo;
  selectOptions?: SelectOption[];
}

// ── Replay types ──

export interface ReplayActionCommand {
  sessionId: string;
  stepIndex: number;
  actionType: ActionType;
  url?: string;
  targetText?: string;
  containerHint?: string;
  cssSelector?: string;
  xpath?: string;
  elementTag?: string;
  value?: string;
  key?: string;
  selectOptions?: SelectOption[];
}

export interface PageElement {
  tag: string;
  text?: string;
  ariaLabel?: string;
  placeholder?: string;
  name?: string;
  id?: string;
  type?: string;
  role?: string;
  cssSelector?: string;
  xpath?: string;
  containerText?: string;
  visible: boolean;
  options?: SelectOption[];
}

export interface StepResult {
  sessionId: string;
  stepIndex: number;
  success: boolean;
  error?: string;
  currentUrl?: string;
  /** Sent when step fails — all interactive elements on the page for AI recovery */
  pageElements?: PageElement[];
}

export interface InterruptQuestion {
  sessionId: string;
  stepIndex: number;
  fieldLabel: string;
  fieldType: string;
  question: string;
  options?: SelectOption[];
  placeholder?: string;
}

export interface InterruptAnswer {
  sessionId: string;
  stepIndex: number;
  value: string;
}

// ── Synthetic Workflow types ──

export interface SyntheticWorkflowDto {
  id: string;
  productKey: string;
  name: string;
  description?: string;
  sampleCount: number;
  isActive: boolean;
  isModerated: boolean;
  nodeCount: number;
  createdAt: string;
}

export interface SyntheticNodeDto {
  id: string;
  parentNodeIds: string[];
  actionType: ActionType;
  targetText?: string;
  containerHint?: string;
  url?: string;
  cssSelector?: string;
  elementTag?: string;
  value?: string;
  isVariable: boolean;
  variableName?: string;
  isBranchPoint: boolean;
  branchCondition?: string;
  hitCount: number;
  moderationStatus: ModerationStatus;
  selectOptions?: SelectOption[];
  semanticInfo?: Record<string, any>;
  children: SyntheticNodeDto[];
}

// ── Chat mode types ──

export interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  options?: { label: string; value: string }[];
  inputType?: string;
  waitingForInput?: boolean;
}

export interface ChatQuestion {
  nodeId: string;
  variableName: string;
  label: string;
  fieldType: string;
  options?: SelectOption[];
  placeholder?: string;
  isBranch?: boolean;
  branchChildren?: SyntheticNodeDto[];
}

// ── App state ──

export type AppMode = 'idle' | 'recording' | 'replaying' | 'waiting_input';
