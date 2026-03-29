import React, { useCallback, useEffect, useRef, useState } from 'react';
import { WorkflowList } from './WorkflowList';
import { AssistantPanel } from './AssistantPanel';
import { AdminPanel } from './AdminPanel';
import { ChatPanel } from './ChatPanel';
import { useActionExecutor } from '../hooks/useActionExecutor';
import { wsService } from '../services/websocket';
import { startReplay, stopReplay } from '../services/api';
import { AppMode, InterruptQuestion, ReplayActionCommand } from '../types';

/**
 * Main AutoNavigator component.
 *
 * This is the panel that gets embedded into the bank's React shell.
 * It provides replay and assistant functionality, plus admin access.
 */
export const AutoNavigator: React.FC = () => {
  const [mode, setMode] = useState<AppMode>('idle');
  const [question, setQuestion] = useState<InterruptQuestion | null>(null);
  const [stepInfo, setStepInfo] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [minimized, setMinimized] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [showChat, setShowChat] = useState(false);

  const { executeStep } = useActionExecutor();
  const unsubscribeRef = useRef<(() => void) | null>(null);

  // Connect WebSocket on mount
  useEffect(() => {
    wsService.connect().catch(err => console.error('[AutoNavigator] WS connect error:', err));
    return () => wsService.disconnect();
  }, []);

  // Handle replay command from backend
  const handleReplayCommand = useCallback(async (command: ReplayActionCommand) => {
    setStepInfo(`Шаг ${command.stepIndex + 1}: ${command.actionType} "${command.targetText || command.url || ''}"`);

    const result = await executeStep(command);

    // Send result back to backend
    wsService.sendStepResult(result);

    if (!result.success) {
      setStepInfo(`Ошибка на шаге ${command.stepIndex + 1}: ${result.error}`);
    }
  }, [executeStep]);

  // Handle interrupt question from backend
  const handleQuestion = useCallback((q: InterruptQuestion) => {
    setMode('waiting_input');
    setQuestion(q);
  }, []);

  // Cleanup replay state
  const cleanupReplay = useCallback(() => {
    setMode('idle');
    setSessionId(null);
    setQuestion(null);
    if (unsubscribeRef.current) {
      unsubscribeRef.current();
      unsubscribeRef.current = null;
    }
  }, []);

  // Handle replay completion
  const handleCompletion = useCallback((data: { type: string; error?: string }) => {
    if (data.type === 'COMPLETED') {
      setStepInfo('Сценарий выполнен успешно');
    } else if (data.type === 'STOPPED') {
      setStepInfo('Воспроизведение остановлено');
    } else {
      setStepInfo(`Ошибка: ${data.error}`);
    }
    cleanupReplay();
  }, [cleanupReplay]);

  // Stop replay
  const handleStopReplay = useCallback(async () => {
    if (!sessionId) return;
    try {
      await stopReplay(sessionId);
    } catch (err) {
      console.error('[AutoNavigator] Failed to stop replay:', err);
    }
    cleanupReplay();
    setStepInfo('Воспроизведение остановлено');
  }, [sessionId, cleanupReplay]);

  // Start replay
  const handleStartReplay = useCallback(async (workflowId: string) => {
    try {
      const { sessionId: sid } = await startReplay(workflowId);
      setSessionId(sid);
      setMode('replaying');

      // Subscribe to WebSocket topics for this session
      const unsub = wsService.subscribeToSession(
        sid,
        handleReplayCommand,
        handleQuestion,
        handleCompletion
      );
      unsubscribeRef.current = unsub;
    } catch (err) {
      console.error('[AutoNavigator] Failed to start replay:', err);
    }
  }, [handleReplayCommand, handleQuestion, handleCompletion]);

  // Answer interrupt question
  const handleAnswer = useCallback((value: string) => {
    if (!sessionId || !question) return;

    wsService.sendAnswer({
      sessionId,
      stepIndex: question.stepIndex,
      value,
    });

    setQuestion(null);
    setMode('replaying');
  }, [sessionId, question]);

  // Manual step done
  const handleManualDone = useCallback(() => {
    if (!sessionId) return;
    wsService.sendManualDone(sessionId);
    setQuestion(null);
    setMode('replaying');
    setStepInfo('Ручное действие принято, продолжаем...');
  }, [sessionId]);

  return (
    <>
      <div style={styles.panel} data-auto-navigator>
        {/* Header */}
        <div style={styles.header}>
          <span style={styles.logo} onClick={() => setMinimized(!minimized)}>
            AutoNavigator
          </span>
          <div style={styles.headerActions}>
            <button onClick={() => setShowChat(true)} style={styles.secretBtn}>
              Секретная фича
            </button>
            <button onClick={() => setShowAdmin(true)} style={styles.adminBtn}>
              Админ
            </button>
            <span style={styles.toggle} onClick={() => setMinimized(!minimized)}>
              {minimized ? '+' : '-'}
            </span>
          </div>
        </div>

        {!minimized && (
          <div style={styles.body}>
            {/* Workflow list */}
            <WorkflowList mode={mode} onStartReplay={handleStartReplay} />

            {/* Stop replay button */}
            {(mode === 'replaying' || mode === 'waiting_input') && (
              <div style={styles.stopSection}>
                <button onClick={handleStopReplay} style={styles.stopBtn}>
                  Остановить воспроизведение
                </button>
              </div>
            )}

            {/* Assistant panel (visible during replay / questions) */}
            <AssistantPanel
              mode={mode}
              question={question}
              replayStepInfo={stepInfo}
              onAnswer={handleAnswer}
              onManualDone={handleManualDone}
            />
          </div>
        )}
      </div>

      {/* Admin panel overlay */}
      {showAdmin && <AdminPanel onClose={() => setShowAdmin(false)} />}

      {/* Chat panel overlay */}
      {showChat && <ChatPanel onClose={() => setShowChat(false)} />}
    </>
  );
};

const styles: Record<string, React.CSSProperties> = {
  panel: {
    position: 'fixed',
    top: 16,
    right: 16,
    width: 360,
    maxHeight: '90vh',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
    zIndex: 999999,
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '12px 16px',
    backgroundColor: '#1565c0',
    color: '#fff',
    cursor: 'pointer',
    userSelect: 'none',
  },
  logo: {
    fontSize: 15,
    fontWeight: 700,
  },
  headerActions: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  secretBtn: {
    padding: '3px 10px',
    fontSize: 11,
    fontWeight: 600,
    border: '1px solid rgba(255,255,255,0.7)',
    borderRadius: 4,
    background: 'linear-gradient(135deg, rgba(102,126,234,0.4) 0%, rgba(118,75,162,0.4) 100%)',
    color: '#fff',
    cursor: 'pointer',
  },
  adminBtn: {
    padding: '3px 10px',
    fontSize: 11,
    fontWeight: 600,
    border: '1px solid rgba(255,255,255,0.5)',
    borderRadius: 4,
    background: 'rgba(255,255,255,0.15)',
    color: '#fff',
    cursor: 'pointer',
  },
  toggle: {
    fontSize: 18,
    fontWeight: 700,
  },
  body: {
    overflowY: 'auto',
    maxHeight: 'calc(90vh - 48px)',
  },
  stopSection: {
    padding: '8px 16px',
    borderBottom: '1px solid #e0e0e0',
  },
  stopBtn: {
    display: 'block',
    width: '100%',
    padding: '10px 16px',
    border: 'none',
    borderRadius: 6,
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
    color: '#fff',
    backgroundColor: '#f44336',
  },
};
