import React, { useState, useEffect } from 'react';
import { Table, Button, Tag, Space, Modal, Form, Input, Select, message, Empty, Switch, Alert } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, PlayCircleOutlined, StopOutlined, StarOutlined, StarFilled } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { agentApi } from '@/api/agents';
import type { Agent } from '@/types';
import styles from './AgentsPage.module.css';

const AgentsPage: React.FC = () => {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null);
  const [form] = Form.useForm();

  useEffect(() => {
    fetchAgents();
  }, []);

  const fetchAgents = async () => {
    setLoading(true);
    try {
      const response = await agentApi.getAgents();
      if (response.data && response.data.list) {
        setAgents(response.data.list);
      }
    } catch (error) {
      console.error('Failed to fetch agents:', error);
      message.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const getDefaultAgent = (): Agent | undefined =>
    agents.find((a) => a.isDefault);

  const handleSetDefault = async (agent: Agent) => {
    try {
      await agentApi.updateAgent(agent.id, { isDefault: true });
      message.success(t('common.success'));
      fetchAgents();
    } catch (error) {
      console.error('Failed to set default agent:', error);
      message.error(t('common.error'));
    }
  };

  const handleEdit = (record: Agent) => {
    setEditingAgent(record);
    form.setFieldsValue({
      name: record.name,
      type: record.type,
      groupId: record.groupId,
      workspace: record.workspace,
      isDefault: record.isDefault,
    });
    setModalVisible(true);
  };

  const handleDelete = (id: string) => {
    const agent = agents.find((a) => a.id === id);
    const isDefault = agent?.isDefault;
    Modal.confirm({
      title: t('agents.confirmDelete'),
      content: isDefault ? t('agents.deleteDefaultWarning') : undefined,
      okText: t('common.confirm'),
      cancelText: t('common.cancel'),
      onOk: async () => {
        try {
          await agentApi.deleteAgent(id);
          message.success(t('common.success'));
          fetchAgents();
        } catch (error) {
          console.error('Failed to delete agent:', error);
          message.error(t('common.error'));
        }
      },
    });
  };

  const handleAdd = () => {
    setEditingAgent(null);
    // resetFields clears isDefault to undefined; instead pass isDefault via initialValues
    form.resetFields();
    setModalVisible(true);
  };

  const handleSubmit = async () => {
    try {
      await form.validateFields();
      const values = form.getFieldsValue();

      // Validation: if agents > 0, a default agent must exist
      // Creating new non-default agent when no default exists
      if (!editingAgent && !values.isDefault && agents.length > 0 && !getDefaultAgent()) {
        message.error(t('agents.defaultAgentRequired'));
        return;
      }
      // Editing: unchecking default on the sole default agent
      if (
        editingAgent &&
        editingAgent.isDefault &&
        !values.isDefault &&
        agents.filter((a) => a.id !== editingAgent.id && a.isDefault).length === 0
      ) {
        message.error(t('agents.defaultAgentRequired'));
        return;
      }

      if (editingAgent) {
        // Update existing agent
        await agentApi.updateAgent(editingAgent.id, {
          name: values.name,
          type: values.type,
          groupId: values.groupId,
          workspace: values.workspace,
          isDefault: values.isDefault,
        });
        message.success(t('common.success'));
      } else {
        // Create new agent
        await agentApi.createAgent({
          name: values.name,
          type: values.type,
          groupId: values.groupId,
          workspace: values.workspace,
          isDefault: values.isDefault,
        });
        message.success(t('common.success'));
      }
      setModalVisible(false);
      setEditingAgent(null);
      fetchAgents();
    } catch (error) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const err = error as { errorFields?: Array<{ name: string[] }> };
      if (!err.errorFields) {
        message.error(t('common.error'));
        setModalVisible(false);
        setEditingAgent(null);
      }
    }
  };

  const columns = [
    {
      title: t('agents.name'),
      dataIndex: 'name',
      key: 'name',
      render: (name: string, record: Agent) => (
        <Space>
          {name}
          {record.isDefault && (
            <Tag color="gold" icon={<StarFilled />}>
              {t('agents.default')}
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: t('agents.type'),
      dataIndex: 'type',
      key: 'type',
      render: (type: string) => <Tag>{type.toUpperCase()}</Tag>,
    },
    {
      title: t('agents.status'),
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => {
        const colorMap: Record<string, string> = {
          running: 'success',
          stopped: 'default',
          error: 'error',
          active: 'success',
          inactive: 'default',
        };
        return <Tag color={colorMap[status] || 'default'}>{t(`agents.${status}`)}</Tag>;
      },
    },
    {
      title: t('agents.lastHeartbeat'),
      dataIndex: 'lastHeartbeat',
      key: 'lastHeartbeat',
      render: (date?: string) => (date ? new Date(date).toLocaleString() : '-'),
    },
    {
      title: t('agents.createdAt'),
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (date: string) => new Date(date).toLocaleDateString(),
    },
    {
      title: t('common.edit'),
      key: 'action',
      width: 280,
      render: (_: unknown, record: Agent) => (
        <Space>
          {record.status === 'stopped' || record.status === 'inactive' || record.status === 'error' ? (
            <Button type="link" icon={<PlayCircleOutlined />} onClick={() => agentApi.startAgent(record.id).then(() => { message.success(t('common.success')); fetchAgents(); }).catch(() => message.error(t('common.error')))}>
              {t('agents.startAgent')}
            </Button>
          ) : (
            <Button type="link" icon={<StopOutlined />} onClick={() => agentApi.stopAgent(record.id).then(() => { message.success(t('common.success')); fetchAgents(); }).catch(() => message.error(t('common.error')))}>
              {t('agents.stopAgent')}
            </Button>
          )}
          {!record.isDefault && (
            <Button type="link" icon={<StarOutlined />} onClick={() => handleSetDefault(record)} title={t('agents.setAsDefault')}>
              {t('agents.setAsDefault')}
            </Button>
          )}
          <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)}>
            {t('common.edit')}
          </Button>
          <Button type="link" danger icon={<DeleteOutlined />} onClick={() => handleDelete(record.id)}>
            {t('common.delete')}
          </Button>
        </Space>
      ),
    },
  ];

  const defaultAgent = getDefaultAgent();

  return (
    <div className={`fade-in ${styles.agentsPage}`}>
      <div className={styles.header}>
        <h2>{t('agents.title')}</h2>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
          {t('agents.addAgent')}
        </Button>
      </div>

      {agents.length > 0 && !defaultAgent && (
        <Alert
          message={t('agents.noDefaultAgent')}
          description={t('agents.noDefaultAgentDesc')}
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
        />
      )}

      {agents.length > 0 ? (
        <Table
          dataSource={agents}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={false}
          locale={{ emptyText: <Empty description={t('common.noData')} /> }}
        />
      ) : (
        <Empty description={t('common.noData')} />
      )}

      <Modal
        title={editingAgent ? t('agents.editAgent') : t('agents.addAgent')}
        open={modalVisible}
        onOk={handleSubmit}
        onCancel={() => { setModalVisible(false); setEditingAgent(null); }}
        width={520}
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={agents.length === 0 ? { isDefault: true } : undefined}
        >
          <Form.Item
            name="name"
            label={t('agents.name')}
            rules={[{ required: true, message: t('agents.nameRequired') }]}
          >
            <Input placeholder={t('agents.namePlaceholder')} />
          </Form.Item>
          <Form.Item
            name="type"
            label={t('agents.type')}
            rules={[{ required: true, message: t('agents.typeRequired') }]}
          >
            <Select placeholder={t('agents.typePlaceholder')}>
              <Select.Option value="claude_code">Claude Code</Select.Option>
              <Select.Option value="codex">Codex</Select.Option>
              <Select.Option value="websocket">WebSocket</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item name="groupId" label={t('agents.group')}>
            <Select placeholder={t('agents.groupPlaceholder')}>
              <Select.Option value="1">AI Agents</Select.Option>
              <Select.Option value="2">Data Processing</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item
            name="isDefault"
            valuePropName="checked"
            extra={t('agents.isDefaultExtra')}
          >
            <Switch checkedChildren={t('agents.default')} unCheckedChildren={t('agents.notDefault')} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default AgentsPage;
