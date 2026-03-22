import React, { useState, useEffect } from 'react';
import { Row, Col, Card, Statistic, Typography, Select, Spin } from 'antd';
import { useTranslation } from 'react-i18next';
import { statsApi } from '@/api/stats';
import { agentApi } from '@/api/agents';
import type { StatsData } from '@/types';
import styles from './StatsPage.module.css';

const { Title } = Typography;

const StatsPage: React.FC = () => {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<StatsData>({
    totalGroups: 0,
    totalAgents: 0,
    activeAgents: 0,
    totalTasks: 0,
    completedTasks: 0,
    failedTasks: 0,
    taskTrend: [],
    agentDistribution: [],
  });
  const [chartType, setChartType] = useState<'person' | 'namespace' | 'group'>('person');

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    setLoading(true);
    try {
      const response = await statsApi.getStats();
      if (response.data) {
        setStats(response.data);
        // Don't return early — finally must always run to clear loading state
      }
    } catch (error) {
      console.error('Failed to fetch stats:', error);
    }
    // Fallback: derive stats from individual APIs
    try {
      const agentsRes = await agentApi.getAgents();
      const allAgents = agentsRes.data?.list || [];
      setStats((prev) => ({
        ...prev,
        totalAgents: allAgents.length,
        activeAgents: allAgents.filter((a: any) => a.status === 'active').length,
      }));
    } catch {
      // ignore fallback errors
    } finally {
      setLoading(false);
    }
  };

  const successRate = stats.totalTasks > 0
    ? ((stats.completedTasks / stats.totalTasks) * 100).toFixed(1)
    : '0';

  // Use real task trend data from API
  const barData = chartType === 'person'
    ? stats.taskTrend.slice(0, 5).map(item => ({
        name: item.date,
        tasks: item.completed + item.failed,
      }))
    : chartType === 'namespace'
    ? [
        { name: 'namespace-1', tasks: 56 },
        { name: 'namespace-2', tasks: 42 },
        { name: 'namespace-3', tasks: 35 },
        { name: 'namespace-4', tasks: 23 },
      ]
    : [
        { name: 'AI Agents', tasks: 65 },
        { name: 'Data Processing', tasks: 45 },
        { name: 'ML Training', tasks: 32 },
        { name: 'DevOps', tasks: 14 },
      ];

  const maxTasks = Math.max(...barData.map(d => d.tasks), 1);

  // Simple pie chart using CSS conic-gradient
  const statusData = [
    { label: t('tasks.completed'), value: stats.completedTasks, color: '#52c41a' },
    { label: t('tasks.failed'), value: stats.failedTasks, color: '#ff4d4f' },
    { label: t('tasks.running'), value: stats.totalTasks - stats.completedTasks - stats.failedTasks, color: '#1890ff' },
    { label: t('tasks.pending'), value: 0, color: '#d9d9d9' },
  ].filter(d => d.value > 0);

  const totalStatus = statusData.reduce((sum, d) => sum + d.value, 0) || 1;

  // Generate conic-gradient for pie chart
  const getPieGradient = () => {
    let currentAngle = 0;
    return statusData.map((item) => {
      const percentage = (item.value / totalStatus) * 100;
      const startAngle = currentAngle;
      const endAngle = currentAngle + percentage;
      currentAngle = endAngle;
      return `${item.color} ${startAngle}% ${endAngle}%`;
    }).join(', ');
  };

  // Note: Removed early return that showed spinner when no tasks exist.
  // Now stats cards always render, showing 0 values when no data.

  return (
    <div className={`fade-in ${styles.statsPage}`}>
      <Title level={2}>{t('stats.title')}</Title>

      {loading ? (
        <div className={styles.loadingContainer}>
          <Spin size="large" />
        </div>
      ) : (
        <>
          {/* Top Stats Cards */}
          <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
            <Col xs={24} sm={12} md={6}>
              <Card>
                <Statistic
                  title={t('dashboard.totalGroups')}
                  value={stats.totalGroups}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} md={6}>
              <Card>
                <Statistic
                  title={t('dashboard.totalAgents')}
                  value={stats.totalAgents}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} md={6}>
              <Card>
                <Statistic
                  title={t('stats.successRate')}
                  value={successRate}
                  suffix="%"
                  valueStyle={{ color: '#52c41a' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} md={6}>
              <Card>
                <Statistic
                  title={t('dashboard.activeAgents')}
                  value={stats.activeAgents}
                  valueStyle={{ color: '#1890ff' }}
                />
              </Card>
            </Col>
          </Row>

          {/* Task Distribution Pie Chart */}
          <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
            <Col xs={24} lg={12}>
              <Card title={t('stats.taskDistribution')}>
                <div className={styles.simplePieContainer}>
                  <div className={styles.pieItem}>
                    <div
                      className={styles.pieChart}
                      style={{
                        background: `conic-gradient(${getPieGradient()})`,
                      }}
                    >
                      <div className={styles.pieCenter}>{totalStatus}</div>
                    </div>
                    <div className={styles.pieLegend}>
                      {statusData.map((item, index) => {
                        const percentage = totalStatus > 0 ? (item.value / totalStatus * 100).toFixed(1) : 0;
                        return (
                          <div key={index} className={styles.legendItem}>
                            <span className={styles.legendColor} style={{ backgroundColor: item.color }} />
                            <span className={styles.legendText}>{item.label}</span>
                            <span className={styles.legendValue}>{item.value} ({percentage}%)</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </Card>
            </Col>
            <Col xs={24} lg={12}>
              <Card
                title={t('stats.taskTrend')}
                extra={
                  <Select
                    value={chartType}
                    onChange={setChartType}
                    style={{ width: 120 }}
                    options={[
                      { value: 'person', label: t('stats.byPerson') },
                      { value: 'namespace', label: t('stats.byNamespace') },
                      { value: 'group', label: t('stats.byGroup') },
                    ]}
                  />
                }
              >
                <div className={styles.barChartContainer}>
                  {barData.map((item, index) => (
                    <div key={index} className={styles.barItem}>
                      <span className={styles.barLabel}>{item.name}</span>
                      <div className={styles.barWrapper}>
                        <div
                          className={styles.bar}
                          style={{ width: `${(item.tasks / maxTasks) * 100}%` }}
                        />
                        <span className={styles.barValue}>{item.tasks}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </Col>
          </Row>

          {/* Agent Distribution */}
          <Row gutter={[16, 16]}>
            <Col xs={24}>
              <Card title={t('stats.agentDistribution')}>
                <div className={styles.simplePieContainer}>
                  <div className={styles.pieItem}>
                    <div
                      className={styles.pieChart}
                      style={{
                        background: `conic-gradient(${stats.agentDistribution.map((item, index) => {
                          const total = stats.agentDistribution.reduce((s, d) => s + d.count, 0);
                          const startPercentage = stats.agentDistribution.slice(0, index).reduce((s, d) => s + d.count, 0) / total * 100;
                          const endPercentage = startPercentage + (item.count / total * 100);
                          const colors = ['#1677ff', '#52c41a', '#722ed1', '#faad14'];
                          return `${colors[index % colors.length]} ${startPercentage}% ${endPercentage}%`;
                        }).join(', ')})`,
                      }}
                    >
                      <div className={styles.pieCenter}>
                        {stats.agentDistribution.reduce((s, d) => s + d.count, 0)}
                      </div>
                    </div>
                    <div className={styles.pieLegend}>
                      {stats.agentDistribution.map((item, index) => {
                        const total = stats.agentDistribution.reduce((s, d) => s + d.count, 0);
                        const percentage = total > 0 ? (item.count / total * 100).toFixed(1) : 0;
                        const colors = ['#1677ff', '#52c41a', '#722ed1', '#faad14'];
                        return (
                          <div key={index} className={styles.legendItem}>
                            <span className={styles.legendColor} style={{ backgroundColor: colors[index % colors.length] }} />
                            <span className={styles.legendText}>{item.type}</span>
                            <span className={styles.legendValue}>{item.count} ({percentage}%)</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </Card>
            </Col>
          </Row>
        </>
      )}
    </div>
  );
};

export default StatsPage;
