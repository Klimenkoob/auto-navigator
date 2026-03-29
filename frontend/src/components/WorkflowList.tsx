import React, { useEffect, useState } from 'react';
import { listWorkflows } from '../services/api';
import { SyntheticWorkflowDto, AppMode } from '../types';

interface Props {
  mode: AppMode;
  onStartReplay: (workflowId: string) => void;
}

/**
 * Public workflow list — shows only active + moderated synthetic workflows.
 */
export const WorkflowList: React.FC<Props> = ({ mode, onStartReplay }) => {
  const [workflows, setWorkflows] = useState<SyntheticWorkflowDto[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const list = await listWorkflows();
      setWorkflows(list);
    } catch (err) {
      console.error('Failed to load workflows:', err);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [mode]);

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <h3 style={styles.title}>Доступные сценарии</h3>
        <button onClick={load} style={styles.refreshBtn}>
          Обновить
        </button>
      </div>

      {loading && <p style={styles.loading}>Загрузка...</p>}

      {workflows.length === 0 && !loading && (
        <p style={styles.empty}>Нет доступных сценариев</p>
      )}

      {workflows.map(wf => (
        <div key={wf.id} style={styles.card}>
          <div style={styles.cardHeader}>
            <strong>{wf.name}</strong>
            <span style={styles.badge}>{wf.nodeCount} шагов</span>
          </div>
          {wf.description && <p style={styles.description}>{wf.description}</p>}
          <div style={styles.meta}>
            <span style={styles.metaItem}>Выборка: {wf.sampleCount}</span>
          </div>
          <div style={styles.cardActions}>
            <button
              onClick={() => onStartReplay(wf.id)}
              disabled={mode !== 'idle'}
              style={styles.replayBtn}
            >
              Воспроизвести
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  container: {
    padding: 16,
    borderBottom: '1px solid #e0e0e0',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    margin: 0,
    fontSize: 16,
    fontWeight: 600,
  },
  refreshBtn: {
    padding: '4px 10px',
    fontSize: 12,
    border: '1px solid #ccc',
    borderRadius: 4,
    background: '#fff',
    cursor: 'pointer',
  },
  loading: { fontSize: 13, color: '#999' },
  empty: { fontSize: 13, color: '#999', fontStyle: 'italic' },
  card: {
    padding: 12,
    marginBottom: 8,
    border: '1px solid #e0e0e0',
    borderRadius: 8,
    background: '#fafafa',
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badge: {
    fontSize: 11,
    padding: '2px 8px',
    borderRadius: 10,
    backgroundColor: '#e3f2fd',
    color: '#1565c0',
  },
  description: {
    margin: '4px 0 0',
    fontSize: 13,
    color: '#666',
  },
  meta: {
    marginTop: 4,
    display: 'flex',
    gap: 12,
  },
  metaItem: {
    fontSize: 11,
    color: '#999',
  },
  cardActions: {
    display: 'flex',
    gap: 8,
    marginTop: 8,
  },
  replayBtn: {
    padding: '6px 14px',
    fontSize: 13,
    border: 'none',
    borderRadius: 4,
    backgroundColor: '#1976d2',
    color: '#fff',
    cursor: 'pointer',
  },
};
