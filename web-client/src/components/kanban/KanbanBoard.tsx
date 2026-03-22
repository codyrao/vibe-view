import React, { useState, useCallback, useEffect } from 'react';
import { Card, Button, Tag, Empty, Modal, Form, Input, Select, Typography, message, Popconfirm } from 'antd';
import { PlusOutlined, DragOutlined, DeleteOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { Task, Agent } from '@/types';
import styles from './KanbanBoard.module.css';

const { Title } = Typography;

interface KanbanBoardProps {
  tasks: Task[];
  agents: Agent[];
  defaultAgent?: Agent;
  onTaskMove: (taskId: string, newStatus: Task['status'], agentId?: string, executionMode?: string) => void;
  onTaskClick: (task: Task) => void;
  onTaskCreate: (task: Partial<Task>) => void;
  onTaskDelete: (taskId: string) => void;
}

type KanbanColumn = 'todo' | 'in_progress' | 'blocked' | 'completed';

const COLUMN_KEYS: KanbanColumn[] = ['todo', 'in_progress', 'blocked', 'completed'];

// Claude Code execution modes
const CLAUDE_CODE_MODES = [
  { value: 'read', label: 'Read (read-only access)' },
  { value: 'write', label: 'Write (read + write files)' },
  { value: 'edit', label: 'Edit (read + write + execute)' },
  { value: 'execute', label: 'Execute (full execution)' },
  { value: 'browser', label: 'Browser (web access)' },
  { value: 'mcp', label: 'MCP (Model Context Protocol)' },
  { value: 'full-access', label: 'Full Access' },
];

// Codex execution modes
const CODEX_MODES = [
  { value: 'auto', label: 'Auto (full automation)' },
  { value: 'plan', label: 'Plan (planning only)' },
  { value: 'use-agent', label: 'Use Agent (agent mode)' },
];

const KanbanBoard: React.FC<KanbanBoardProps> = ({
  tasks,
  agents,
  defaultAgent,
  onTaskMove,
  onTaskClick,
  onTaskCreate,
  onTaskDelete,
}) => {
  const { t } = useTranslation();
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [completeConfirmVisible, setCompleteConfirmVisible] = useState(false);
  const [startConfirmVisible, setStartConfirmVisible] = useState(false);
  const [revertConfirmVisible, setRevertConfirmVisible] = useState(false);
  const [pendingTask, setPendingTask] = useState<Task | null>(null);
  const [_pendingTarget, setPendingTarget] = useState<KanbanColumn | null>(null);
  const [createForm] = Form.useForm();
  const [completeForm] = Form.useForm();
  const [startForm] = Form.useForm();
  const [revertForm] = Form.useForm();
  const [draggedTask, setDraggedTask] = useState<Task | null>(null);

  // Controlled state for agent selection to avoid timing issues with Form.setFieldsValue
  const [completeAgentId, setCompleteAgentId] = useState<string | undefined>(undefined);
  const [startAgentId, setStartAgentId] = useState<string | undefined>(undefined);

  // Initialize agent controlled state when modals open.
  // Prefer the task's existing agent_id; fall back to global default.
  useEffect(() => {
    if (completeConfirmVisible && pendingTask) {
      const defaultId = pendingTask.agentId || defaultAgent?.id || agents[0]?.id || undefined;
      setCompleteAgentId(defaultId);
      completeForm.setFieldsValue({
        agentId: defaultId,
        executionMode: pendingTask.executionMode || defaultAgent?.executionMode || 'read',
      });
    }
  }, [completeConfirmVisible, agents, defaultAgent, completeForm, pendingTask]);

  useEffect(() => {
    if (startConfirmVisible && pendingTask) {
      const defaultId = pendingTask.agentId || defaultAgent?.id || agents[0]?.id || undefined;
      setStartAgentId(defaultId);
      startForm.setFieldsValue({
        agentId: defaultId,
        executionMode: pendingTask.executionMode || defaultAgent?.executionMode || 'read',
      });
    }
  }, [startConfirmVisible, agents, defaultAgent, startForm, pendingTask]);

  const getTasksByStatus = useCallback(
    (status: string) => tasks.filter((task) => task.status === status),
    [tasks]
  );

  const handleDragStart = (task: Task) => {
    setDraggedTask(task);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (columnStatus: KanbanColumn) => {
    if (!draggedTask || draggedTask.status === columnStatus) {
      setDraggedTask(null);
      return;
    }

    const from = draggedTask.status as KanbanColumn;
    const to = columnStatus;

    // Rule 1: Cannot drag from todo/in_progress to blocked (only agent can trigger blocked)
    if (
      (from === 'todo' || from === 'in_progress') &&
      to === 'blocked'
    ) {
      message.warning(t('tasks.cannotManualBlocked'));
      setDraggedTask(null);
      return;
    }

    // Rule 2: Dragging todo → in_progress needs confirmation with agent + mode
    if (from === 'todo' && to === 'in_progress') {
      setPendingTask(draggedTask);
      setPendingTarget(columnStatus);
      setStartConfirmVisible(true);
      setDraggedTask(null);
      return;
    }

    // Rule 3: Dragging todo → completed needs confirmation with agent + mode
    if (from === 'todo' && to === 'completed') {
      setPendingTask(draggedTask);
      setPendingTarget(columnStatus);
      setCompleteConfirmVisible(true);
      setDraggedTask(null);
      return;
    }

    // Rule 4: Dragging in_progress → todo needs confirmation
    if (from === 'in_progress' && to === 'todo') {
      setPendingTask(draggedTask);
      setPendingTarget(columnStatus);
      setRevertConfirmVisible(true);
      setDraggedTask(null);
      return;
    }

    // Other transitions (in_progress → completed, etc.) go directly
    onTaskMove(draggedTask.id, columnStatus);
    message.success(t('common.success'));
    setDraggedTask(null);
  };

  const handleCompleteConfirm = async () => {
    try {
      const values = await completeForm.validateFields();
      if (pendingTask) {
        onTaskMove(pendingTask.id, 'completed', values.agentId, values.executionMode);
        message.success(t('common.success'));
      }
    } catch {
      // validation failed
    } finally {
      setCompleteConfirmVisible(false);
      setPendingTask(null);
      setPendingTarget(null);
    }
  };

  const handleStartConfirm = async () => {
    try {
      const values = await startForm.validateFields();
      if (pendingTask) {
        onTaskMove(pendingTask.id, 'in_progress', values.agentId, values.executionMode);
        message.success(t('common.success'));
      }
    } catch {
      // validation failed
    } finally {
      setStartConfirmVisible(false);
      setPendingTask(null);
      setPendingTarget(null);
    }
  };

  const handleRevertConfirm = async () => {
    try {
      await revertForm.validateFields();
      if (pendingTask) {
        onTaskMove(pendingTask.id, 'todo');
        message.warning(t('tasks.taskReverted'));
      }
    } catch {
      // validation failed
    } finally {
      setRevertConfirmVisible(false);
      setPendingTask(null);
      setPendingTarget(null);
    }
  };

  const handleCreateTask = async () => {
    try {
      const values = await createForm.validateFields();
      onTaskCreate({
        ...values,
        status: 'todo' as const,
        priority: values.priority || 'medium',
      });
      setCreateModalVisible(false);
      createForm.resetFields();
      message.success(t('common.success'));
    } catch (error) {
      console.error(error);
    }
  };

  const getPriorityColor = (priority: string): string => {
    const colorMap: Record<string, string> = {
      low: 'default',
      medium: 'blue',
      high: 'orange',
      urgent: 'red',
    };
    return colorMap[priority] || 'default';
  };

  const getColumnTitle = (column: KanbanColumn): string => {
    const titleMap: Record<string, string> = {
      todo: t('tasks.todo'),
      in_progress: t('tasks.inProgress'),
      blocked: t('tasks.blocked'),
      completed: t('tasks.completed'),
    };
    return titleMap[column];
  };

  const renderTaskCard = (task: Task) => (
    <Card
      key={task.id}
      className={styles.taskCard}
      draggable
      onDragStart={() => handleDragStart(task)}
      onClick={() => onTaskClick(task)}
      hoverable
      size="small"
    >
      <div className={styles.taskHeader}>
        <Tag color={getPriorityColor(task.priority)} className={styles.priorityTag}>
          {t(`tasks.${task.priority}`)}
        </Tag>
        <div className={styles.cardActions}>
          <Popconfirm
            title={t('tasks.confirmDelete')}
            description={t('tasks.deleteWarning')}
            onConfirm={(e) => {
              e?.stopPropagation();
              onTaskDelete(task.id);
            }}
            onCancel={(e) => e?.stopPropagation()}
            okText={t('common.confirm')}
            cancelText={t('common.cancel')}
          >
            <Button
              type="text"
              size="small"
              danger
              icon={<DeleteOutlined />}
              onClick={(e) => e.stopPropagation()}
            />
          </Popconfirm>
          <DragOutlined className={styles.dragIcon} />
        </div>
      </div>
      <Title level={5} className={styles.taskTitle}>{task.title}</Title>
      {task.description && (
        <p className={styles.taskDescription}>
          {task.description.length > 60
            ? `${task.description.substring(0, 60)}...`
            : task.description}
        </p>
      )}
      <div className={styles.taskFooter}>
        <span className={styles.taskDate}>
          {new Date(task.createdAt).toLocaleDateString()}
        </span>
      </div>
    </Card>
  );

  return (
    <div className={styles.kanbanBoard}>
      <div className={styles.boardHeader}>
        <Title level={4}>{t('tasks.title')}</Title>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setCreateModalVisible(true)}
        >
          {t('tasks.addTask')}
        </Button>
      </div>

      <div className={styles.columnsContainer}>
        {COLUMN_KEYS.map((column) => (
          <div
            key={column}
            className={styles.column}
            onDragOver={handleDragOver}
            onDrop={() => handleDrop(column)}
          >
            <div className={styles.columnHeader}>
              <Title level={5}>{getColumnTitle(column)}</Title>
              <Tag color="blue">{getTasksByStatus(column).length}</Tag>
            </div>
            <div className={styles.columnContent}>
              {getTasksByStatus(column).length > 0 ? (
                getTasksByStatus(column).map(renderTaskCard)
              ) : (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={t('common.noData')}
                  className={styles.emptyState}
                />
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Create Task Modal */}
      <Modal
        title={t('tasks.addTask')}
        open={createModalVisible}
        onOk={handleCreateTask}
        onCancel={() => {
          setCreateModalVisible(false);
          createForm.resetFields();
        }}
        width={600}
      >
        <Form form={createForm} layout="vertical">
          <Form.Item
            name="title"
            label={t('tasks.taskTitle')}
            rules={[{ required: true, message: t('tasks.taskTitleRequired') }]}
          >
            <Input placeholder={t('tasks.taskTitlePlaceholder')} />
          </Form.Item>
          <Form.Item name="description" label={t('tasks.description')}>
            <Input.TextArea rows={3} placeholder={t('tasks.descriptionPlaceholder')} />
          </Form.Item>
          <Form.Item name="priority" label={t('tasks.priority')} initialValue="medium">
            <Select>
              <Select.Option value="low">{t('tasks.low')}</Select.Option>
              <Select.Option value="medium">{t('tasks.medium')}</Select.Option>
              <Select.Option value="high">{t('tasks.high')}</Select.Option>
              <Select.Option value="urgent">{t('tasks.urgent')}</Select.Option>
            </Select>
          </Form.Item>
        </Form>
      </Modal>

      {/* Complete Task Confirmation Modal */}
      <Modal
        title={t('tasks.confirmComplete')}
        open={completeConfirmVisible}
        onOk={handleCompleteConfirm}
        onCancel={() => {
          setCompleteConfirmVisible(false);
          setPendingTask(null);
          setPendingTarget(null);
        }}
        okText={t('common.confirm')}
        cancelText={t('common.cancel')}
        width={480}
      >
        <p style={{ marginBottom: 16 }}>
          {t('tasks.confirmCompleteDesc', { title: pendingTask?.title })}
        </p>
        <Form form={completeForm} layout="vertical">
          <Form.Item
            name="agentId"
            label={t('tasks.selectAgent')}
            rules={[{ required: true, message: t('tasks.agentRequired') }]}
          >
            <Select
              placeholder={t('tasks.selectAgentPlaceholder')}
              options={agents.map((a) => ({
                value: a.id,
                label: `${a.name}${a.isDefault ? ` (${t('agents.default')})` : ''}`,
              }))}
              value={completeAgentId}
              onChange={(val) => {
                setCompleteAgentId(val);
                const agent = agents.find(a => a.id === val);
                completeForm.setFieldValue('executionMode', agent?.executionMode || 'read');
              }}
            />
          </Form.Item>
          <Form.Item
            name="executionMode"
            label={t('tasks.executionMode')}
            rules={[{ required: true, message: t('tasks.executionModeRequired') }]}
          >
            <Select
              placeholder={t('tasks.selectExecutionMode')}
              options={(agents.find(a => a.id === completeAgentId)?.type === 'codex' ? CODEX_MODES : CLAUDE_CODE_MODES).map((m) => ({
                value: m.value,
                label: t(`agents.mode_${m.value}`) || m.label,
              }))}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* Revert Task Confirmation Modal */}
      <Modal
        title={t('tasks.confirmRevert')}
        open={revertConfirmVisible}
        onOk={handleRevertConfirm}
        onCancel={() => {
          setRevertConfirmVisible(false);
          setPendingTask(null);
          setPendingTarget(null);
        }}
        okText={t('common.confirm')}
        cancelText={t('common.cancel')}
        width={480}
      >
        <p style={{ marginBottom: 16 }}>
          {t('tasks.confirmRevertDesc', { title: pendingTask?.title })}
        </p>
        <Form form={revertForm} layout="vertical">
          <Form.Item
            name="reason"
            label={t('tasks.revertReason')}
          >
            <Input.TextArea rows={3} placeholder={t('tasks.revertReasonPlaceholder')} />
          </Form.Item>
        </Form>
      </Modal>

      {/* Start Task Confirmation Modal */}
      <Modal
        title={t('tasks.confirmStart')}
        open={startConfirmVisible}
        onOk={handleStartConfirm}
        onCancel={() => {
          setStartConfirmVisible(false);
          setPendingTask(null);
          setPendingTarget(null);
        }}
        okText={t('common.confirm')}
        cancelText={t('common.cancel')}
        width={480}
      >
        <p style={{ marginBottom: 16 }}>
          {t('tasks.confirmStartDesc', { title: pendingTask?.title })}
        </p>
        <Form form={startForm} layout="vertical">
          <Form.Item
            name="agentId"
            label={t('tasks.selectAgent')}
            rules={[{ required: true, message: t('tasks.agentRequired') }]}
          >
            <Select
              placeholder={t('tasks.selectAgentPlaceholder')}
              options={agents.map((a) => ({
                value: a.id,
                label: `${a.name}${a.isDefault ? ` (${t('agents.default')})` : ''}`,
              }))}
              value={startAgentId}
              onChange={(val) => {
                setStartAgentId(val);
                const agent = agents.find(a => a.id === val);
                startForm.setFieldValue('executionMode', agent?.executionMode || 'read');
              }}
            />
          </Form.Item>
          <Form.Item
            name="executionMode"
            label={t('tasks.executionMode')}
            rules={[{ required: true, message: t('tasks.executionModeRequired') }]}
          >
            <Select
              placeholder={t('tasks.selectExecutionMode')}
              options={(agents.find(a => a.id === startAgentId)?.type === 'codex' ? CODEX_MODES : CLAUDE_CODE_MODES).map((m) => ({
                value: m.value,
                label: t(`agents.mode_${m.value}`) || m.label,
              }))}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default KanbanBoard;
