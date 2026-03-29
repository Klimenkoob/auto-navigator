import { RecordedEvent, SyntheticWorkflowDto, SyntheticNodeDto, ModerationStatus } from '../types';

const API_BASE = process.env.REACT_APP_API_URL || 'http://localhost:8080/api';

// ── Auto-recording (always-on event stream) ──

export async function sendRawEvents(userId: string, events: RecordedEvent[]): Promise<{ accepted: number }> {
  const res = await fetch(`${API_BASE}/events/batch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId,
      events: events.map(e => ({
        userId,
        timestamp: e.timestamp,
        actionType: e.type,
        url: e.url,
        targetText: e.targetText,
        containerHint: e.containerHint,
        cssSelector: e.cssSelector,
        xpath: e.xpath,
        elementTag: e.elementTag,
        value: e.value,
        key: e.key,
        semanticInfo: e.semanticInfo,
        selectOptions: e.selectOptions,
      })),
    }),
  });
  return res.json();
}

// ── Public Workflows API (moderated + active only) ──

export async function listWorkflows(): Promise<SyntheticWorkflowDto[]> {
  const res = await fetch(`${API_BASE}/workflows`);
  return res.json();
}

// ── Replay API ──

export async function startReplay(
  syntheticWorkflowId: string,
  variables: Record<string, string> = {}
): Promise<{ sessionId: string }> {
  const res = await fetch(`${API_BASE}/replay/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ syntheticWorkflowId, variables }),
  });
  return res.json();
}

export async function stopReplay(sessionId: string): Promise<void> {
  await fetch(`${API_BASE}/replay/stop/${sessionId}`, { method: 'POST' });
}

// ── Admin API ──

export async function adminListWorkflows(): Promise<SyntheticWorkflowDto[]> {
  const res = await fetch(`${API_BASE}/admin/workflows`);
  return res.json();
}

export async function adminGetWorkflowTree(workflowId: string): Promise<SyntheticNodeDto[]> {
  const res = await fetch(`${API_BASE}/admin/workflows/${workflowId}/tree`);
  return res.json();
}

export async function adminToggleActive(
  workflowId: string,
  isActive: boolean
): Promise<SyntheticWorkflowDto> {
  const res = await fetch(`${API_BASE}/admin/workflows/${workflowId}/active`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ isActive }),
  });
  return res.json();
}

export async function adminUpdateNodeModeration(
  nodeId: string,
  moderationStatus: ModerationStatus
): Promise<void> {
  await fetch(`${API_BASE}/admin/nodes/${nodeId}/moderation`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ moderationStatus }),
  });
}

export async function adminApproveAll(workflowId: string): Promise<{ approved: number }> {
  const res = await fetch(`${API_BASE}/admin/workflows/${workflowId}/approve-all`, {
    method: 'POST',
  });
  return res.json();
}

// ── Chat Mode API ──

/** Fake submit stub — called after each step transition (Продолжить / Завершить) */
export async function chatSubmit(step: string, values: Record<string, string>): Promise<{ status: string }> {
  const res = await fetch(`${API_BASE}/chat/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ step, values }),
  });
  return res.json();
}

/** Get workflow tree for chat mode (APPROVED nodes only) */
export async function getChatWorkflowTree(workflowId: string): Promise<SyntheticNodeDto[]> {
  const res = await fetch(`${API_BASE}/chat/workflow/${workflowId}/tree`);
  return res.json();
}
