import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Segmented, Drawer, message, Table, Tag, Button, Space, Spin, Popconfirm } from 'antd';
import { AppstoreOutlined, UnorderedListOutlined, EyeOutlined, DeleteOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { KanbanBoard } from '@/components/kanban';
import { TaskTerminal } from '@/components/terminal';
import TaskStandard from '@/components/TaskStandard';
import { taskApi } from '@/api/tasks';
import { agentApi } from '@/api/agents';
import type { Task, Agent } from '@/types';
import styles from './TasksPage.module.css';

type ViewMode = 'kanban' | 'list';

const getStoredToken = (): string | null => {
  try {
    const raw = localStorage.getItem('auth-storage');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.state?.token) return parsed.state.token;
    }
  } catch { /* ignore */ }
  return localStorage.getItem('auth-token');
};

const TasksPage: React.FC = () => {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('kanban');
  const [taskDetailVisible, setTaskDetailVisible] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [mode, setMode] = useState<'terminal' | 'standard'>('standard');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [defaultAgent, setDefaultAgent] = useState<Agent | undefined>(undefined);
  const [agentLoading, setAgentLoading] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Refs to avoid stale closures in onclose handler — always read latest values
  const taskDetailVisibleRef = useRef(false);
  const selectedTaskIdRef = useRef<string | undefined>(undefined);
  // Ref to always hold the latest handleCloseDrawer for E2E exposure
  const handleCloseDrawerRef = useRef<() => void>(() => {});

  // WebSocket message handler ref to pass to TaskStandard/Terminal
  const onWsMessageRef = useRef<((data: unknown) => void) | null>(null);

  // Keep refs in sync with state
  useEffect(() => {
    taskDetailVisibleRef.current = taskDetailVisible;
  }, [taskDetailVisible]);
  useEffect(() => {
    selectedTaskIdRef.current = selectedTask?.id;
  }, [selectedTask?.id]);

  const fetchAgents = useCallback(async () => {
    setAgentLoading(true);
    try {
      const response = await agentApi.getAgents();
      if (response.data && response.data.list) {
        setAgents(response.data.list);
        const def = response.data.list.find((a: Agent) => a.isDefault);
        setDefaultAgent(def);
      }
    } catch (error) {
      console.error('Failed to fetch agents:', error);
    } finally {
      setAgentLoading(false);
    }
  }, []);

  const fetchTasks = async () => {
    setLoading(true);
    try {
      const response = await taskApi.getTasks();
      if (response.data && response.data.list) {
        setTasks(response.data.list);
      }
    } catch (error) {
      console.error('Failed to fetch tasks:', error);
      message.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAgents();
    fetchTasks();
  }, [fetchAgents]);

  // Connect to task WebSocket when task detail is opened
  const connectTaskWebSocket = useCallback((taskId: string, taskAgentId?: string) => {
    // Clear any pending reconnect
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    const token = getStoredToken();
    // In development, Vite dev server runs on ports 3000/3001 (or other arbitrary ports).
    // Vite's HTTP proxy does NOT support WebSocket upgrade requests, so we must
    // connect WebSocket directly to the Go backend on port 8080.
    // Detect dev mode: localhost but NOT on the backend port (8080/8443).
    const loc = window.location;
    const isBackend = loc.port === '8080' || loc.port === '8443' || loc.port === '443';
    const isDev = loc.hostname === 'localhost' || loc.hostname === '127.0.0.1';
    const isWsProxy = isDev && !isBackend;
    const wsHost = isWsProxy ? 'localhost:8080' : loc.host;
    const wsProtocol = loc.protocol === 'https:' ? 'wss' : 'ws';
    const wsUrl = `${wsProtocol}://${wsHost}/api/v1/ws/task/${taskId}${token ? `?token=${token}` : ''}`;

    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('[WS] Connected for task', taskId);
        message.success(t('tasks.wsConnected'));
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          // Forward to TaskStandard/Terminal
          if (onWsMessageRef.current) {
            onWsMessageRef.current(data);
          }
        } catch (e) {
          console.error('[WS] Failed to parse message:', e);
        }
      };

      ws.onerror = (error) => {
        console.error('[WS] Error:', error);
        message.error(t('tasks.wsError'));
      };

      // Use refs (not closure state) so onclose always reads current values
      ws.onclose = () => {
        console.log('[WS] Closed for task', taskId);
        // Only auto-reconnect if drawer is still open AND same task
        if (taskDetailVisibleRef.current && selectedTaskIdRef.current === taskId) {
          reconnectTimeoutRef.current = setTimeout(() => {
            if (taskDetailVisibleRef.current && selectedTaskIdRef.current === taskId) {
              console.log('[WS] Reconnecting for task', taskId);
              connectTaskWebSocket(taskId, taskAgentId);
            }
          }, 3000);
        }
      };
    } catch (error) {
      console.error('[WS] Failed to connect:', error);
      message.error(t('tasks.wsConnectFailed'));
    }
  }, [t]);

  useEffect(() => {
    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, []);

  const handleTaskClick = (task: Task) => {
    setSelectedTask(task);
    setTaskDetailVisible(true);
    // WebSocket connection is handled by the useEffect watching [taskDetailVisible, selectedTask?.id]
  };

  useEffect(() => {
    if (taskDetailVisible && selectedTask) {
      connectTaskWebSocket(selectedTask.id, selectedTask.agentId);
    }
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [taskDetailVisible, selectedTask?.id]);

  const sendWsMessage = useCallback((msgType: string, payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: msgType, payload }));
    }
  }, []);

  const handleTaskMove = async (
    taskId: string,
    newStatus: Task['status'],
    agentId?: string,
    executionMode?: string
  ) => {
    try {
      // Get the current task from state to avoid stale closure issues
      const currentTask = tasks.find((t) => t.id === taskId);
      if (!currentTask) return;

      const updateData: Partial<Task> = { status: newStatus };

      // Update agent assignment when starting or completing.
      // This ensures the task is properly assigned to the selected agent.
      if ((newStatus === 'in_progress' || newStatus === 'completed') && agentId) {
        updateData.agentId = agentId;
      }
      // executionMode only meaningful when starting/completing
      if (executionMode) {
        updateData.executionMode = executionMode;
      }

      await taskApi.updateTask(taskId, updateData);

      // Send task_execute when starting or completing.
      // This triggers the agent to process the task with title+content.
      // Use the selected agentId (from form) or fallback to current assignment.
      const targetAgentId = agentId || currentTask.agentId;
      if ((newStatus === 'in_progress' || newStatus === 'completed') && targetAgentId) {
        sendWsMessage('task_execute', {
          task_id: parseInt(taskId),
          agent_id: parseInt(targetAgentId),
          content: currentTask.description || currentTask.title,
          execution_mode: executionMode || currentTask.executionMode || 'read',
        });
      }

      setTasks((prev) =>
        prev.map((task) =>
          task.id === taskId
            ? {
                ...task,
                status: newStatus,
                // Update agentId when starting or completing (preserve if not provided)
                ...((newStatus === 'in_progress' || newStatus === 'completed') ? { agentId: agentId || task.agentId } : {}),
                executionMode: executionMode || task.executionMode,
                ...(newStatus === 'completed' ? { completedAt: new Date().toISOString() } : {}),
                ...(newStatus === 'in_progress' && !task.startedAt ? { startedAt: new Date().toISOString() } : {}),
              }
            : task
        )
      );
    } catch (error) {
      console.error('Failed to update task:', error);
      message.error(t('common.error'));
    }
  };

  const handleTaskCreate = async (newTask: Partial<Task>) => {
    try {
      const response = await taskApi.createTask(newTask);
      if (response.data) {
        setTasks((prev) => [...prev, response.data]);
        message.success(t('common.success'));
        fetchTasks();
      }
    } catch (error) {
      console.error('Failed to create task:', error);
      message.error(t('common.error'));
    }
  };

  const handleTaskDelete = async (taskId: string) => {
    try {
      await taskApi.deleteTask(taskId);
      message.success(t('common.success'));
      fetchTasks();
      if (selectedTask?.id === taskId) {
        setTaskDetailVisible(false);
        setSelectedTask(null);
      }
    } catch (error) {
      console.error('Failed to delete task:', error);
      message.error(t('common.error'));
    }
  };

  // Table columns configuration
  const columns = [
    {
      title: t('tasks.title'),
      dataIndex: 'title',
      key: 'title',
      render: (text: string, record: Task) => (
        <a onClick={() => handleTaskClick(record)}>{text}</a>
      ),
    },
    {
      title: t('tasks.description'),
      dataIndex: 'description',
      key: 'description',
      ellipsis: true,
    },
    {
      title: t('tasks.status'),
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => {
        const statusColors: Record<string, string> = {
          todo: 'default',
          in_progress: 'processing',
          completed: 'success',
          blocked: 'error',
        };
        return <Tag color={statusColors[status]}>{t(`tasks.${status}`)}</Tag>;
      },
    },
    {
      title: t('tasks.priority'),
      dataIndex: 'priority',
      key: 'priority',
      render: (priority: string) => {
        const priorityColors: Record<string, string> = {
          urgent: 'red',
          high: 'orange',
          medium: 'blue',
          low: 'default',
        };
        return <Tag color={priorityColors[priority]}>{t(`tasks.${priority}`)}</Tag>;
      },
    },
    {
      title: t('tasks.createdAt'),
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (date: string) => new Date(date).toLocaleString(),
    },
    {
      title: t('tasks.actions'),
      key: 'actions',
      render: (_: unknown, record: Task) => (
        <Space>
          <Button type="text" icon={<EyeOutlined />} onClick={() => handleTaskClick(record)}>
            {t('tasks.view')}
          </Button>
          <Popconfirm
            title={t('tasks.confirmDelete')}
            description={t('tasks.deleteWarning')}
            onConfirm={() => handleTaskDelete(record.id)}
            okText={t('common.confirm')}
            cancelText={t('common.cancel')}
          >
            <Button type="text" danger icon={<DeleteOutlined />}>
              {t('common.delete')}
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const handleCloseDrawer = useCallback(() => {
    setTaskDetailVisible(false);
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  }, []);

  // Keep ref in sync and expose for E2E
  handleCloseDrawerRef.current = handleCloseDrawer;

  useEffect(() => {
    // Expose drawer close for E2E test automation
    (window as any).__e2eCloseDrawer = () => {
      console.log('[E2E] __e2eCloseDrawer CALLED, taskDetailVisible:', document.querySelector('.ant-drawer') ? 'drawer visible' : 'no drawer');
      handleCloseDrawerRef.current();
    };
  }, []);

  const handleDrawerAfterOpenChange = (open: boolean) => {
    if (!open) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setSelectedTask(null);
    }
  };

  return (
    <div className="fade-in">
      <div className={styles.header}>
        <h2>{t('tasks.title')}</h2>
        <div className={styles.headerActions}>
          <Segmented
            value={viewMode}
            onChange={(value) => setViewMode(value as ViewMode)}
            options={[
              {
                value: 'kanban',
                icon: <AppstoreOutlined />,
                label: t('tasks.kanban'),
              },
              {
                value: 'list',
                icon: <UnorderedListOutlined />,
                label: t('tasks.list'),
              },
            ]}
          />
        </div>
      </div>

      <div className={styles.content}>
        {loading || agentLoading ? (
          <div className={styles.loadingContainer}>
            <Spin size="large" />
          </div>
        ) : viewMode === 'kanban' ? (
          <KanbanBoard
            tasks={tasks}
            agents={agents}
            defaultAgent={defaultAgent}
            onTaskMove={handleTaskMove}
            onTaskClick={handleTaskClick}
            onTaskCreate={handleTaskCreate}
            onTaskDelete={handleTaskDelete}
          />
        ) : (
          <div className={styles.listView}>
            <Table
              dataSource={tasks}
              columns={columns}
              rowKey="id"
              pagination={{ pageSize: 10 }}
            />
          </div>
        )}
      </div>

      <Drawer
        title={selectedTask?.title || t('tasks.taskDetail')}
        placement="right"
        width={800}
        open={taskDetailVisible}
        onClose={handleCloseDrawer}
        afterOpenChange={handleDrawerAfterOpenChange}
        maskClosable={false}
        getContainer={false}
        forceRender
        extra={
          <Space>
            <Popconfirm
              title={t('tasks.confirmDelete')}
              description={t('tasks.deleteWarning')}
              onConfirm={() => selectedTask && handleTaskDelete(selectedTask.id)}
              okText={t('common.confirm')}
              cancelText={t('common.cancel')}
            >
              <Button danger icon={<DeleteOutlined />}>
                {t('common.delete')}
              </Button>
            </Popconfirm>
            <Segmented
              value={mode}
              onChange={(value) => setMode(value as 'terminal' | 'standard')}
              options={[
                { value: 'terminal', label: t('tasks.terminalMode') },
                { value: 'standard', label: t('tasks.standardMode') },
              ]}
            />
          </Space>
        }
      >
        {selectedTask && (
          <div className={styles.taskDetail}>
            <div className={styles.taskInfo}>
              <p><strong>{t('tasks.description')}:</strong> {selectedTask.description || '-'}</p>
              <p><strong>{t('tasks.status')}:</strong> {t(`tasks.${selectedTask.status}`)}</p>
              <p><strong>{t('tasks.priority')}:</strong> {t(`tasks.${selectedTask.priority}`)}</p>
              <p><strong>{t('tasks.createdAt')}:</strong> {new Date(selectedTask.createdAt).toLocaleString()}</p>
              {selectedTask.executionMode && (
                <p><strong>{t('tasks.executionMode')}:</strong> {selectedTask.executionMode}</p>
              )}
            </div>
            <div className={styles.taskInteraction}>
              {mode === 'terminal' ? (
                <TaskTerminal
                  taskId={selectedTask.id}
                  agentId={selectedTask.agentId}
                  onSendCommand={(cmd) => {
                    sendWsMessage('task_execute', {
                      task_id: parseInt(selectedTask.id),
                      agent_id: parseInt(selectedTask.agentId || '0'),
                      content: cmd,
                      execution_mode: selectedTask.executionMode || 'read',
                    });
                  }}
                  onWsMessage={onWsMessageRef}
                />
              ) : (
                <TaskStandard
                  taskId={selectedTask.id}
                  agentId={selectedTask.agentId}
                  executionMode={selectedTask.executionMode}
                  onSendMessage={(msg) => {
                    sendWsMessage('task_execute', {
                      task_id: parseInt(selectedTask.id),
                      agent_id: parseInt(selectedTask.agentId || '0'),
                      content: msg,
                      execution_mode: selectedTask.executionMode || 'read',
                    });
                  }}
                  onWsMessage={onWsMessageRef}
                />
              )}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};

export default TasksPage;
