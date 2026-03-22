import React, { useState, useEffect } from 'react';
import { Table, Button, Tag, Space, Modal, Form, Input, Select, message } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { groupApi } from '@/api/groups';
import type { Group } from '@/types';

const GroupsPage: React.FC = () => {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [groups, setGroups] = useState<Group[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [form] = Form.useForm();

  useEffect(() => {
    fetchGroups();
  }, []);

  const fetchGroups = async () => {
    setLoading(true);
    try {
      const response = await groupApi.getGroups();
      if (response.data && response.data.list) {
        setGroups(response.data.list);
      }
    } catch (error) {
      console.error('Failed to fetch groups:', error);
      message.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const columns = [
    {
      title: t('groups.name'),
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: t('groups.description'),
      dataIndex: 'description',
      key: 'description',
    },
    {
      title: t('groups.memberCount'),
      dataIndex: 'memberCount',
      key: 'memberCount',
    },
    {
      title: t('groups.status'),
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => (
        <Tag color={status === 'active' ? 'green' : 'default'}>
          {t(`groups.${status}`)}
        </Tag>
      ),
    },
    {
      title: t('groups.createdAt'),
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (date: string) => new Date(date).toLocaleDateString(),
    },
    {
      title: t('common.edit'),
      key: 'action',
      render: (_: unknown, record: Group) => (
        <Space>
          <Button
            type="link"
            icon={<EditOutlined />}
            onClick={() => handleEdit(record)}
          >
            {t('common.edit')}
          </Button>
          <Button
            type="link"
            danger
            icon={<DeleteOutlined />}
            onClick={() => handleDelete(record.id)}
          >
            {t('common.delete')}
          </Button>
        </Space>
      ),
    },
  ];

  const handleEdit = (record: Group) => {
    form.setFieldsValue(record);
    setModalVisible(true);
  };

  const handleDelete = (id: string) => {
    Modal.confirm({
      title: t('groups.confirmDelete'),
      onOk: async () => {
        try {
          await groupApi.deleteGroup(id);
          message.success(t('common.success'));
          fetchGroups();
        } catch (error) {
          console.error('Failed to delete group:', error);
          message.error(t('common.error'));
        }
      },
    });
  };

  const handleAdd = () => {
    form.resetFields();
    setModalVisible(true);
  };

  const handleSubmit = async () => {
    try {
      await form.validateFields();
      const values = form.getFieldsValue();
      await groupApi.createGroup(values);
      message.success(t('common.success'));
      setModalVisible(false);
      fetchGroups();
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <div className="fade-in">
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
        <h2>{t('groups.title')}</h2>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
          {t('groups.addGroup')}
        </Button>
      </div>
      <Table
        dataSource={groups}
        columns={columns}
        rowKey="id"
        loading={loading}
      />
      <Modal
        title={t('groups.addGroup')}
        open={modalVisible}
        onOk={handleSubmit}
        onCancel={() => setModalVisible(false)}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label={t('groups.name')} rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label={t('groups.description')}>
            <Input.TextArea />
          </Form.Item>
          <Form.Item name="status" label={t('groups.status')} initialValue="active">
            <Select>
              <Select.Option value="active">{t('groups.active')}</Select.Option>
              <Select.Option value="inactive">{t('groups.inactive')}</Select.Option>
            </Select>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default GroupsPage;
