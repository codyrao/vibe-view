import React from 'react';
import { Card, Form, Select, Switch, Typography, Divider, Space, Button, message } from 'antd';
import { useTranslation } from 'react-i18next';
import { useThemeStore, useI18nStore } from '@/stores';

const { Title, Text } = Typography;
const { Option } = Select;

const SettingsPage: React.FC = () => {
  const { t } = useTranslation();
  const { mode, setMode } = useThemeStore();
  const { language, setLanguage } = useI18nStore();

  const handleThemeChange = (value: string) => {
    setMode(value as 'light' | 'dark' | 'auto');
    message.success(t('common.success'));
  };

  const handleLanguageChange = (value: string) => {
    setLanguage(value as 'zh-CN' | 'en-US');
    message.success(t('common.success'));
  };

  return (
    <div className="fade-in">
      <Title level={2}>{t('settings.title')}</Title>

      <Card title={t('settings.appearance')} style={{ marginBottom: 16 }}>
        <Form layout="vertical">
          <Form.Item label={t('settings.theme')}>
            <Select
              value={mode}
              onChange={handleThemeChange}
              style={{ width: 200 }}
            >
              <Option value="light">{t('settings.light')}</Option>
              <Option value="dark">{t('settings.dark')}</Option>
              <Option value="auto">{t('settings.auto')}</Option>
            </Select>
          </Form.Item>

          <Form.Item label={t('settings.language')}>
            <Select
              value={language}
              onChange={handleLanguageChange}
              style={{ width: 200 }}
            >
              <Option value="zh-CN">中文</Option>
              <Option value="en-US">English</Option>
            </Select>
          </Form.Item>
        </Form>
      </Card>

      <Card title={t('settings.general')} style={{ marginBottom: 16 }}>
        <Space direction="vertical" style={{ width: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <Text strong>{t('settings.emailNotifications')}</Text>
              <br />
              <Text type="secondary">{t('settings.emailNotificationsDesc')}</Text>
            </div>
            <Switch defaultChecked />
          </div>
          <Divider />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <Text strong>{t('settings.autoRefresh')}</Text>
              <br />
              <Text type="secondary">{t('settings.autoRefreshDesc')}</Text>
            </div>
            <Switch defaultChecked />
          </div>
        </Space>
      </Card>

      <Card title={t('settings.about')}>
        <Space direction="vertical">
          <Text>
            <Text strong>{t('common.appName')}</Text>
          </Text>
          <Text type="secondary">{t('settings.version')}: 1.0.0</Text>
          <Text type="secondary">{t('settings.builtWith')}</Text>
          <Button type="link">{t('settings.checkUpdate')}</Button>
        </Space>
      </Card>
    </div>
  );
};

export default SettingsPage;
