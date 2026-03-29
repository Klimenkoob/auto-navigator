import React, { useEffect, useState, useCallback } from 'react';
import {
  adminListWorkflows,
  adminGetWorkflowTree,
  adminToggleActive,
  adminUpdateNodeModeration,
  adminApproveAll,
} from '../services/api';
import { SyntheticWorkflowDto, SyntheticNodeDto, ModerationStatus } from '../types';

interface Props {
  onClose: () => void;
}

/**
 * Admin panel for managing synthetic workflows:
 * - List all workflows with active/inactive toggle
 * - View workflow tree with moderation controls per node
 * - Bulk approve all pending nodes
 */
export const AdminPanel: React.FC<Props> = ({ onClose }) => {
  const [workflows, setWorkflows] = useState<SyntheticWorkflowDto[]>([]);
  const [selectedWf, setSelectedWf] = useState<SyntheticWorkflowDto | null>(null);
  const [tree, setTree] = useState<SyntheticNodeDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [treeLoading, setTreeLoading] = useState(false);

  const loadWorkflows = useCallback(async () => {
    setLoading(true);
    try {
      const list = await adminListWorkflows();
      setWorkflows(list);
    } catch (err) {
      console.error('Failed to load admin workflows:', err);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadWorkflows();
  }, [loadWorkflows]);

  const handleSelectWorkflow = async (wf: SyntheticWorkflowDto) => {
    setSelectedWf(wf);
    setTreeLoading(true);
    try {
      const nodes = await adminGetWorkflowTree(wf.id);
      setTree(nodes);
    } catch (err) {
      console.error('Failed to load tree:', err);
    }
    setTreeLoading(false);
  };

  const handleToggleActive = async (wf: SyntheticWorkflowDto) => {
    try {
      const updated = await adminToggleActive(wf.id, !wf.isActive);
      setWorkflows(prev => prev.map(w => w.id === wf.id ? updated : w));
      if (selectedWf?.id === wf.id) {
        setSelectedWf(updated);
      }
    } catch (err) {
      console.error('Failed to toggle active:', err);
    }
  };

  const handleNodeModeration = async (nodeId: string, status: ModerationStatus) => {
    try {
      await adminUpdateNodeModeration(nodeId, status);
      // Reload tree
      if (selectedWf) {
        const nodes = await adminGetWorkflowTree(selectedWf.id);
        setTree(nodes);
      }
      // Reload workflows to update isModerated
      loadWorkflows();
    } catch (err) {
      console.error('Failed to update moderation:', err);
    }
  };

  const handleApproveAll = async () => {
    if (!selectedWf) return;
    try {
      const result = await adminApproveAll(selectedWf.id);
      alert(`Одобрено узлов: ${result.approved}`);
      // Reload
      const nodes = await adminGetWorkflowTree(selectedWf.id);
      setTree(nodes);
      loadWorkflows();
    } catch (err) {
      console.error('Failed to approve all:', err);
    }
  };

  return (
    <div style={styles.overlay}>
      <div style={styles.panel}>
        {/* Header */}
        <div style={styles.header}>
          <h2 style={styles.headerTitle}>Админ-панель: Синтетические сценарии</h2>
          <button onClick={onClose} style={styles.closeBtn}>Закрыть</button>
        </div>

        <div style={styles.content}>
          {/* Left: Workflow list */}
          <div style={styles.sidebar}>
            <h3 style={styles.sidebarTitle}>Все сценарии</h3>
            {loading && <p style={styles.muted}>Загрузка...</p>}
            {workflows.map(wf => (
              <div
                key={wf.id}
                style={{
                  ...styles.wfCard,
                  ...(selectedWf?.id === wf.id ? styles.wfCardSelected : {}),
                }}
                onClick={() => handleSelectWorkflow(wf)}
              >
                <div style={styles.wfCardHeader}>
                  <strong style={{ fontSize: 14 }}>{wf.name}</strong>
                  <span style={{
                    ...styles.statusBadge,
                    backgroundColor: wf.isActive ? '#e8f5e9' : '#fce4ec',
                    color: wf.isActive ? '#2e7d32' : '#c62828',
                  }}>
                    {wf.isActive ? 'ACTIVE' : 'INACTIVE'}
                  </span>
                </div>
                <div style={styles.wfMeta}>
                  <span>Узлов: {wf.nodeCount}</span>
                  <span>Выборка: {wf.sampleCount}</span>
                  <span style={{
                    color: wf.isModerated ? '#2e7d32' : '#f57c00',
                    fontWeight: 600,
                  }}>
                    {wf.isModerated ? 'Отмодерирован' : 'Не отмодерирован'}
                  </span>
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); handleToggleActive(wf); }}
                  style={styles.toggleBtn}
                >
                  {wf.isActive ? 'Деактивировать' : 'Активировать'}
                </button>
              </div>
            ))}
          </div>

          {/* Right: Tree view */}
          <div style={styles.treePanel}>
            {!selectedWf && (
              <p style={styles.muted}>Выберите сценарий для просмотра дерева</p>
            )}
            {selectedWf && (
              <>
                <div style={styles.treePanelHeader}>
                  <h3 style={{ margin: 0 }}>Дерево: {selectedWf.name}</h3>
                  <button onClick={handleApproveAll} style={styles.approveAllBtn}>
                    Одобрить все PENDING
                  </button>
                </div>

                {treeLoading && <p style={styles.muted}>Загрузка дерева...</p>}

                <div style={styles.treeContainer}>
                  {tree.map(node => (
                    <TreeNode
                      key={node.id}
                      node={node}
                      depth={0}
                      onModeration={handleNodeModeration}
                    />
                  ))}
                  {tree.length === 0 && !treeLoading && (
                    <p style={styles.muted}>Дерево пустое</p>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// ── Tree Node Component ──

interface TreeNodeProps {
  node: SyntheticNodeDto;
  depth: number;
  onModeration: (nodeId: string, status: ModerationStatus) => void;
}

const moderationColors: Record<ModerationStatus, { bg: string; color: string }> = {
  PENDING: { bg: '#fff3e0', color: '#e65100' },
  APPROVED: { bg: '#e8f5e9', color: '#2e7d32' },
  DECLINED: { bg: '#fce4ec', color: '#c62828' },
  DISABLED: { bg: '#f5f5f5', color: '#757575' },
};

const TreeNode: React.FC<TreeNodeProps> = ({ node, depth, onModeration }) => {
  const [expanded, setExpanded] = useState(true);
  const hasChildren = node.children.length > 0;
  const colors = moderationColors[node.moderationStatus];

  return (
    <div style={{ marginLeft: depth * 20 }}>
      <div style={styles.treeNodeRow}>
        {/* Expand/collapse */}
        <span
          style={styles.expandBtn}
          onClick={() => hasChildren && setExpanded(!expanded)}
        >
          {hasChildren ? (expanded ? '\u25BC' : '\u25B6') : '\u2022'}
        </span>

        {/* Node info */}
        <span style={styles.nodeAction}>{node.actionType}</span>
        <span style={styles.nodeTarget}>
          {node.targetText || node.cssSelector || node.url || '...'}
        </span>

        {node.isBranchPoint && (
          <span style={styles.branchBadge}>BRANCH</span>
        )}
        {node.parentNodeIds.length > 1 && (
          <span style={styles.dagBadge}>DAG x{node.parentNodeIds.length}</span>
        )}
        {node.branchCondition && (
          <span style={styles.conditionBadge}>= {node.branchCondition}</span>
        )}
        {node.isVariable && (
          <span style={styles.varBadge}>{'{' + node.variableName + '}'}</span>
        )}

        <span style={styles.hitCount}>x{node.hitCount}</span>

        {/* Moderation status */}
        <span style={{
          ...styles.modBadge,
          backgroundColor: colors.bg,
          color: colors.color,
        }}>
          {node.moderationStatus}
        </span>

        {/* Moderation actions */}
        <span style={styles.modActions}>
          {node.moderationStatus !== 'APPROVED' && (
            <button
              onClick={() => onModeration(node.id, 'APPROVED')}
              style={styles.modBtnApprove}
              title="Одобрить"
            >
              +
            </button>
          )}
          {node.moderationStatus !== 'DECLINED' && (
            <button
              onClick={() => onModeration(node.id, 'DECLINED')}
              style={styles.modBtnDecline}
              title="Отклонить"
            >
              -
            </button>
          )}
          {node.moderationStatus !== 'DISABLED' && (
            <button
              onClick={() => onModeration(node.id, 'DISABLED')}
              style={styles.modBtnDisable}
              title="Отключить"
            >
              x
            </button>
          )}
        </span>
      </div>

      {/* Children */}
      {expanded && hasChildren && (
        <div>
          {node.children.map(child => (
            <TreeNode
              key={child.id}
              node={child}
              depth={depth + 1}
              onModeration={onModeration}
            />
          ))}
        </div>
      )}
    </div>
  );
};

// ── Styles ──

const styles: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    zIndex: 1000000,
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'flex-start',
    paddingTop: 40,
  },
  panel: {
    width: '90vw',
    maxWidth: 1200,
    maxHeight: '85vh',
    backgroundColor: '#fff',
    borderRadius: 12,
    boxShadow: '0 8px 32px rgba(0,0,0,0.2)',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '16px 24px',
    backgroundColor: '#1565c0',
    color: '#fff',
  },
  headerTitle: {
    margin: 0,
    fontSize: 18,
    fontWeight: 700,
  },
  closeBtn: {
    padding: '6px 16px',
    border: '1px solid rgba(255,255,255,0.5)',
    borderRadius: 6,
    background: 'transparent',
    color: '#fff',
    cursor: 'pointer',
    fontSize: 14,
    fontWeight: 600,
  },
  content: {
    display: 'flex',
    flex: 1,
    overflow: 'hidden',
  },
  sidebar: {
    width: 320,
    borderRight: '1px solid #e0e0e0',
    overflowY: 'auto',
    padding: 16,
  },
  sidebarTitle: {
    margin: '0 0 12px 0',
    fontSize: 16,
    fontWeight: 600,
  },
  muted: {
    fontSize: 13,
    color: '#999',
    fontStyle: 'italic',
  },
  wfCard: {
    padding: 12,
    marginBottom: 8,
    border: '1px solid #e0e0e0',
    borderRadius: 8,
    background: '#fafafa',
    cursor: 'pointer',
  },
  wfCardSelected: {
    border: '2px solid #1565c0',
    background: '#e3f2fd',
  },
  wfCardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  statusBadge: {
    fontSize: 10,
    fontWeight: 700,
    padding: '2px 6px',
    borderRadius: 4,
  },
  wfMeta: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 2,
    fontSize: 12,
    color: '#666',
    marginBottom: 8,
  },
  toggleBtn: {
    padding: '4px 10px',
    fontSize: 12,
    border: '1px solid #ccc',
    borderRadius: 4,
    background: '#fff',
    cursor: 'pointer',
  },
  treePanel: {
    flex: 1,
    overflowY: 'auto',
    padding: 16,
  },
  treePanelHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  approveAllBtn: {
    padding: '6px 14px',
    fontSize: 13,
    border: 'none',
    borderRadius: 4,
    backgroundColor: '#4CAF50',
    color: '#fff',
    cursor: 'pointer',
    fontWeight: 600,
  },
  treeContainer: {
    fontFamily: 'monospace',
    fontSize: 13,
  },
  treeNodeRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '4px 0',
    borderBottom: '1px solid #f5f5f5',
    flexWrap: 'wrap' as const,
  },
  expandBtn: {
    width: 16,
    cursor: 'pointer',
    userSelect: 'none' as const,
    textAlign: 'center' as const,
    fontSize: 10,
    color: '#666',
  },
  nodeAction: {
    fontSize: 11,
    fontWeight: 700,
    color: '#1565c0',
    minWidth: 80,
  },
  nodeTarget: {
    fontSize: 12,
    color: '#333',
    maxWidth: 250,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap' as const,
  },
  branchBadge: {
    fontSize: 9,
    fontWeight: 700,
    padding: '1px 4px',
    borderRadius: 3,
    backgroundColor: '#e8eaf6',
    color: '#283593',
  },
  dagBadge: {
    fontSize: 9,
    fontWeight: 700,
    padding: '1px 4px',
    borderRadius: 3,
    backgroundColor: '#e0f7fa',
    color: '#00695c',
  },
  conditionBadge: {
    fontSize: 10,
    padding: '1px 4px',
    borderRadius: 3,
    backgroundColor: '#f3e5f5',
    color: '#6a1b9a',
  },
  varBadge: {
    fontSize: 10,
    padding: '1px 4px',
    borderRadius: 3,
    backgroundColor: '#fff8e1',
    color: '#f57f17',
  },
  hitCount: {
    fontSize: 10,
    color: '#999',
  },
  modBadge: {
    fontSize: 10,
    fontWeight: 700,
    padding: '1px 6px',
    borderRadius: 4,
  },
  modActions: {
    display: 'flex',
    gap: 2,
    marginLeft: 'auto',
  },
  modBtnApprove: {
    width: 20,
    height: 20,
    border: 'none',
    borderRadius: 4,
    backgroundColor: '#e8f5e9',
    color: '#2e7d32',
    cursor: 'pointer',
    fontWeight: 700,
    fontSize: 14,
    lineHeight: '20px',
    padding: 0,
  },
  modBtnDecline: {
    width: 20,
    height: 20,
    border: 'none',
    borderRadius: 4,
    backgroundColor: '#fce4ec',
    color: '#c62828',
    cursor: 'pointer',
    fontWeight: 700,
    fontSize: 14,
    lineHeight: '20px',
    padding: 0,
  },
  modBtnDisable: {
    width: 20,
    height: 20,
    border: 'none',
    borderRadius: 4,
    backgroundColor: '#f5f5f5',
    color: '#757575',
    cursor: 'pointer',
    fontWeight: 700,
    fontSize: 12,
    lineHeight: '20px',
    padding: 0,
  },
};
