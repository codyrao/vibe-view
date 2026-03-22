import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Form, Input, Button, Checkbox, message, Card, Divider } from 'antd';
import { UserOutlined, LockOutlined, DingtalkOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/stores';
import { authApi } from '@/api/auth';
import styles from './Login.module.css';

const LoginPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { login } = useAuthStore();
  const [loading, setLoading] = useState(false);

  const onFinish = async (values: { username: string; password: string; remember?: boolean }) => {
    setLoading(true);
    try {
      const response = await authApi.login({ username: values.username, password: values.password });
      // request() wraps the raw response as {code, data}. For login, data = {user, token}
      const token = (response.data as any)?.token;
      const user = (response.data as any)?.user;
      if (token) {
        login({ username: values.username, password: values.password });
        localStorage.setItem(
          'auth-storage',
          JSON.stringify({ state: { user, token, isAuthenticated: true }, version: 0 })
        );
      }
      message.success(t('login.loginSuccess'));
      setTimeout(() => {
        navigate('/dashboard');
      }, 800);
    } catch (error) {
      message.error(t('login.loginFailed'));
      setLoading(false);
    }
  };

  const handleDingTalkLogin = () => {
    // Mock DingTalk login - redirect to DingTalk OAuth
    message.info(t('login.dingtalkRedirecting'));
    // In production, redirect to DingTalk OAuth URL
    // window.location.href = 'https://login.dingtalk.com/oauth2/authorize?...';
  };

  return (
    <div className={styles.loginContainer}>
      <Card className={styles.loginCard}>
        <div className={styles.loginHeader}>
          <h1>{t('login.title')}</h1>
        </div>
        <Form
          name="login"
          initialValues={{ remember: true }}
          onFinish={onFinish}
          size="large"
        >
          <Form.Item
            name="username"
            rules={[{ required: true, message: 'Please input your username!' }]}
          >
            <Input
              prefix={<UserOutlined />}
              placeholder={t('login.username')}
            />
          </Form.Item>

          <Form.Item
            name="password"
            rules={[{ required: true, message: 'Please input your password!' }]}
          >
            <Input.Password
              prefix={<LockOutlined />}
              placeholder={t('login.password')}
            />
          </Form.Item>

          <Form.Item>
            <div className={styles.loginOptions}>
              <Form.Item name="remember" valuePropName="checked" noStyle>
                <Checkbox>{t('login.rememberMe')}</Checkbox>
              </Form.Item>
              <a id="forgot-password">{t('login.forgotPassword')}</a>
            </div>
          </Form.Item>

          <Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              loading={loading}
              block
            >
              {t('login.login')}
            </Button>
          </Form.Item>

          <Divider plain>{t('login.orContinueWith')}</Divider>

          <Form.Item>
            <Button
              block
              icon={<DingtalkOutlined />}
              onClick={handleDingTalkLogin}
              style={{
                backgroundColor: '#1677ff',
                borderColor: '#1677ff',
                color: '#fff',
              }}
            >
              {t('login.dingtalkLogin')}
            </Button>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
};

export default LoginPage;
