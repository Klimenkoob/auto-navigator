import React, { useState } from 'react';
import { InterruptQuestion, AppMode } from '../types';

interface Props {
  mode: AppMode;
  question: InterruptQuestion | null;
  replayStepInfo: string | null;
  onAnswer: (value: string) => void;
  onManualDone?: () => void;
}

/**
 * Assistant panel — shows replay progress and handles interrupt questions.
 *
 * When the system encounters a field it doesn't know how to fill,
 * it pauses and shows a question here. The user (employee or voice assistant)
 * provides the answer and replay continues.
 */
export const AssistantPanel: React.FC<Props> = ({ mode, question, replayStepInfo, onAnswer, onManualDone }) => {
  const [inputValue, setInputValue] = useState('');

  const handleSubmit = () => {
    if (!inputValue.trim()) return;
    onAnswer(inputValue.trim());
    setInputValue('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSubmit();
  };

  const handleSelectOption = (value: string) => {
    onAnswer(value);
  };

  if (mode === 'idle') return null;

  return (
    <div style={styles.container}>
      <h3 style={styles.title}>Ассистент</h3>

      {/* Replay progress */}
      {mode === 'replaying' && (
        <div style={styles.progress}>
          <span style={styles.spinner} />
          {replayStepInfo || 'Выполнение...'}
        </div>
      )}

      {/* Interrupt question */}
      {mode === 'waiting_input' && question && (
        <div style={styles.questionBlock}>
          <p style={styles.question}>{question.question}</p>

          {/* Manual action — user does the step themselves */}
          {question.fieldType === 'manual_action' ? (
            <div style={styles.manualBlock}>
              <p style={styles.manualHint}>
                Выполните действие вручную на странице, затем нажмите кнопку ниже.
              </p>
              <button
                onClick={() => onManualDone?.()}
                style={styles.manualDoneBtn}
              >
                Готово — действие выполнено
              </button>
            </div>
          ) : question.options && question.options.length > 0 ? (
            /* Select options */
            <div style={styles.options}>
              {question.options.map((opt, i) => (
                <button
                  key={i}
                  onClick={() => handleSelectOption(opt.value)}
                  style={styles.optionBtn}
                >
                  {opt.text}
                </button>
              ))}
            </div>
          ) : (
            /* Text input */
            <div style={styles.inputRow}>
              <input
                type={
                  question.fieldType === 'tel' ? 'tel'
                    : question.fieldType === 'email' ? 'email'
                    : question.fieldType === 'date' ? 'date'
                    : question.fieldType === 'number' ? 'number'
                    : 'text'
                }
                placeholder={question.placeholder || `Введите ${question.fieldLabel}`}
                value={inputValue}
                onChange={e => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                style={styles.input}
                autoFocus
              />
              <button onClick={handleSubmit} style={styles.sendBtn}>
                Ответить
              </button>
            </div>
          )}
        </div>
      )}

      {/* Completion message shown via replayStepInfo */}
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  container: {
    padding: 16,
    borderBottom: '1px solid #e0e0e0',
  },
  title: {
    margin: '0 0 12px 0',
    fontSize: 16,
    fontWeight: 600,
  },
  progress: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontSize: 14,
    color: '#1976d2',
  },
  spinner: {
    width: 14,
    height: 14,
    border: '2px solid #e3f2fd',
    borderTop: '2px solid #1976d2',
    borderRadius: '50%',
    animation: 'spin 1s linear infinite',
  },
  questionBlock: {
    padding: 12,
    backgroundColor: '#fff3e0',
    borderRadius: 8,
    border: '1px solid #ffe0b2',
  },
  question: {
    margin: '0 0 12px 0',
    fontSize: 15,
    fontWeight: 500,
    color: '#e65100',
  },
  options: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  optionBtn: {
    padding: '8px 14px',
    fontSize: 14,
    border: '1px solid #ffe0b2',
    borderRadius: 6,
    background: '#fff',
    cursor: 'pointer',
    textAlign: 'left',
  },
  inputRow: {
    display: 'flex',
    gap: 8,
  },
  input: {
    flex: 1,
    padding: '8px 12px',
    border: '1px solid #ccc',
    borderRadius: 6,
    fontSize: 14,
  },
  sendBtn: {
    padding: '8px 16px',
    border: 'none',
    borderRadius: 6,
    backgroundColor: '#ef6c00',
    color: '#fff',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
  },
  manualBlock: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 10,
  },
  manualHint: {
    margin: 0,
    fontSize: 13,
    color: '#666',
    fontStyle: 'italic',
  },
  manualDoneBtn: {
    padding: '10px 20px',
    border: 'none',
    borderRadius: 6,
    backgroundColor: '#4CAF50',
    color: '#fff',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
  },
  complete: {
    fontSize: 14,
    color: '#4CAF50',
    fontWeight: 500,
  },
};
