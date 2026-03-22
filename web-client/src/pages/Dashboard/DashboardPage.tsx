import React, { useEffect, useState } from 'react';
import { Row, Col, Card, Statistic, Table, Tag, Typography, Avatar, List, Badge, Tooltip, Empty } from 'antd';
import {
  TeamOutlined,
  RobotOutlined,
  PlayCircleOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ClockCircleOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { Task, Agent } from '@/types';
import { taskApi } from '@/api/tasks';
import { agentApi } from '@/api/agents';
import { groupApi } from '@/api/groups';
import { statsApi } from '@/api/stats';
import styles from './DashboardPage.module.css';

const { Title, Text } = Typography;

interface DashboardStats {
  totalGroups: number;
  totalAgents: number;
  activeAgents: number;
  totalTasks: number;
  completedTasks: number;
  failedTasks: number;
}

const DashboardPage: React.FC = () => {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<DashboardStats>({
    totalGroups: 0,
    totalAgents: 0,
    activeAgents: 0,
    totalTasks: 0,
    completedTasks: 0,
    failedTasks: 0,
  });
  const [recentTasks, setRecentTasks] = useState<Task[]>([]);
  const [onlineAgents, setOnlineAgents] = useState<Agent[]>([]);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      // Fetch stats overview from dedicated API
      let totalGroups = 0;
      let totalAgents = 0;
      let activeAgents = 0;
      let totalTasks = 0;
      let completedTasks = 0;
      let failedTasks = 0;

      try {
        const statsRes = await statsApi.getStats();
        if (statsRes.data) {
          totalGroups = statsRes.data.totalGroups ?? 0;
          totalAgents = statsRes.data.totalAgents ?? 0;
          activeAgents = statsRes.data.activeAgents ?? 0;
          totalTasks = statsRes.data.totalTasks ?? 0;
          completedTasks = statsRes.data.completedTasks ?? 0;
          failedTasks = statsRes.data.failedTasks ?? 0;
        }
      } catch {
        // Fallback: derive stats from individual APIs
        const groupsRes = await groupApi.getGroups();
        totalGroups = groupsRes.data?.list?.length || 0;

        const agentsRes = await agentApi.getAgents();
        const allAgents = agentsRes.data?.list || [];
        totalAgents = allAgents.length;
        activeAgents = allAgents.filter((a: Agent) => a.status === 'active').length;

        const tasksRes = await taskApi.getTasks();
        const allTasks = tasksRes.data?.list || [];
        totalTasks = allTasks.length;
        completedTasks = allTasks.filter((t: Task) => t.status === 'completed').length;
        failedTasks = allTasks.filter((t: Task) => t.status === 'failed').length;
      }

      // Fetch recent tasks and online agents for lists
      const [tasksRes, agentsRes] = await Promise.all([
        taskApi.getTasks(),
        agentApi.getAgents(),
      ]);

      const allTasks = tasksRes.data?.list || [];
      const allAgents = agentsRes.data?.list || [];

      setStats({
        totalGroups,
        totalAgents,
        activeAgents,
        totalTasks,
        completedTasks,
        failedTasks,
      });

      setRecentTasks(allTasks.slice(0, 5));
      setOnlineAgents(allAgents.filter((a: Agent) => a.status === 'active').slice(0, 5));
    } catch (error) {
      console.error('Failed to fetch dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const taskColumns = [
    {
      title: t('tasks.taskTitle'),
      dataIndex: 'title',
      key: 'title',
      width: '40%',
    },
    {
      title: t('tasks.status'),
      dataIndex: 'status',
      key: 'status',
      width: '30%',
      render: (status: string) => {
        const colorMap: Record<string, string> = {
          pending: 'default',
          todo: 'default',
          in_progress: 'processing',
          running: 'processing',
          completed: 'success',
          failed: 'error',
          blocked: 'warning',
        };
        const statusText: Record<string, string> = {
          pending: t('tasks.pending'),
          todo: t('tasks.todo'),
          in_progress: t('tasks.inProgress'),
          running: t('tasks.running'),
          completed: t('tasks.completed'),
          failed: t('tasks.failed'),
          blocked: t('tasks.blocked'),
        };
        return <Tag color={colorMap[status] || 'default'}>{statusText[status] || status}</Tag>;
      },
    },
    {
      title: t('tasks.priority'),
      dataIndex: 'priority',
      key: 'priority',
      width: '30%',
      render: (priority: string) => {
        const colorMap: Record<string, string> = {
          low: 'default',
          medium: 'blue',
          high: 'orange',
          urgent: 'red',
        };
        return <Tag color={colorMap[priority] || 'default'}>{t(`tasks.${priority}`)}</Tag>;
      },
    },
  ];

  const getAgentStatus = (agent: Agent) => {
    if (agent.status === 'active') {
      return <Badge status="success" text={t('agents.running')} />;
    }
    if (agent.status === 'error') {
      return <Badge status="error" text={t('agents.error')} />;
    }
    return <Badge status="default" text={t('agents.stopped')} />;
  };

  const getTimeAgo = (dateStr: string) => {
    const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (seconds < 60) return `${seconds}s ago`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    return `${hours}h ago`;
  };

  return (
    <div className={`fade-in ${styles.dashboard}`}>
      <Title level={2}>{t('dashboard.title')}</Title>

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={12} lg={6}>
          <Card className="stat-card">
            <Statistic
              title={t('dashboard.totalGroups')}
              value={stats.totalGroups}
              prefix={<TeamOutlined />}
              valueStyle={{ color: '#3f8600' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="stat-card">
            <Statistic
              title={t('dashboard.totalAgents')}
              value={stats.totalAgents}
              prefix={<RobotOutlined />}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="stat-card">
            <Statistic
              title={t('dashboard.activeAgents')}
              value={stats.activeAgents}
              prefix={<PlayCircleOutlined />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="stat-card">
            <Statistic
              title={t('dashboard.totalTasks')}
              value={stats.totalTasks}
              prefix={<CheckCircleOutlined />}
              valueStyle={{ color: '#722ed1' }}
            />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} md={12}>
          <Card title={t('dashboard.completedTasks')}>
            <Statistic
              value={stats.completedTasks}
              prefix={<CheckCircleOutlined />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col xs={24} md={12}>
          <Card title={t('dashboard.failedTasks')}>
            <Statistic
              value={stats.failedTasks}
              prefix={<CloseCircleOutlined />}
              valueStyle={{ color: '#ff4d4f' }}
            />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>
          <Card title={t('dashboard.recentTasks')}>
            {recentTasks.length > 0 ? (
              <Table
                dataSource={recentTasks}
                columns={taskColumns}
                rowKey="id"
                pagination={false}
                loading={loading}
                size="small"
                locale={{ emptyText: <Empty description={t('common.noData')} /> }}
              />
            ) : (
              <Empty description={t('common.noData')} />
            )}
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card
            title={t('dashboard.onlineAgents')}
            extra={
              <Tag color="green">
                {onlineAgents.filter(a => a.status === 'active').length} {t('agents.running')}
              </Tag>
            }
          >
            <List
              dataSource={onlineAgents}
              loading={loading}
              size="small"
              locale={{ emptyText: <Empty description={t('common.noData')} /> }}
              renderItem={(agent) => (
                <List.Item
                  actions={[
                    <Tooltip title={t('agents.lastHeartbeat')} key="heartbeat">
                      <ClockCircleOutlined /> {agent.lastHeartbeat ? getTimeAgo(agent.lastHeartbeat) : '-'}
                    </Tooltip>,
                  ]}
                >
                  <List.Item.Meta
                    avatar={
                      <Avatar
                        icon={<RobotOutlined />}
                        style={{
                          backgroundColor: agent.status === 'active' ? '#52c41a' : '#8c8c8c',
                        }}
                      />
                    }
                    title={
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Text strong>{agent.name}</Text>
                        <Tag>{agent.type.toUpperCase()}</Tag>
                      </div>
                    }
                    description={getAgentStatus(agent)}
                  />
                </List.Item>
              )}
            />
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default DashboardPage;
