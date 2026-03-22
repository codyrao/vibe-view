import React from 'react';
import { Layout, Dropdown, Avatar, Space, Button, theme } from 'antd';
import {
  UserOutlined,
  BellOutlined,
  SettingOutlined,
  LogoutOutlined,
  MoonOutlined,
  SunOutlined,
  MenuOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useAuthStore, useThemeStore, useI18nStore } from '@/stores';

const { Header } = Layout;

interface MainHeaderProps {
  onMobileMenuToggle?: () => void;
  isMobile?: boolean;
}

const MainHeader: React.FC<MainHeaderProps> = ({ onMobileMenuToggle, isMobile }) => {
  const { t } = useTranslation();
  const { user, logout } = useAuthStore();
  const { mode, toggleMode } = useThemeStore();
  const { language, setLanguage } = useI18nStore();
  const { token } = theme.useToken();

  const handleLogout = () => {
    logout();
  };

  const userMenuItems = [
    {
      key: 'profile',
      icon: <UserOutlined />,
      label: t('layout.welcome'),
    },
    {
      key: 'settings',
      icon: <SettingOutlined />,
      label: t('layout.settings'),
    },
    {
      type: 'divider' as const,
    },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: t('layout.logout'),
      onClick: handleLogout,
    },
  ];

  const languageItems = [
    {
      key: 'zh-CN',
      label: '中文',
      onClick: () => setLanguage('zh-CN'),
    },
    {
      key: 'en-US',
      label: 'English',
      onClick: () => setLanguage('en-US'),
    },
  ];

  return (
    <Header
      style={{
        padding: isMobile ? '0 16px' : '0 24px',
        background: token.colorBgContainer,
        display: 'flex',
        justifyContent: 'flex-end',
        alignItems: 'center',
        gap: '16px',
        borderBottom: `1px solid ${token.colorBorder}`,
      }}
    >
      {isMobile && onMobileMenuToggle && (
        <Button
          type="text"
          icon={<MenuOutlined />}
          onClick={onMobileMenuToggle}
          style={{ marginRight: 'auto' }}
        />
      )}

      <Space size="middle">
        <Dropdown
          menu={{
            items: languageItems,
            selectedKeys: [language],
          }}
          placement="bottomRight"
        >
          <span style={{ cursor: 'pointer' }}>
            {language === 'zh-CN' ? '中文' : 'English'}
          </span>
        </Dropdown>

        <span
          style={{ cursor: 'pointer', fontSize: '18px' }}
          onClick={toggleMode}
        >
          {mode === 'dark' ? <MoonOutlined /> : <SunOutlined />}
        </span>

        <BellOutlined style={{ fontSize: '18px', cursor: 'pointer' }} />

        <Dropdown
          menu={{
            items: userMenuItems,
          }}
          placement="bottomRight"
        >
          <Space style={{ cursor: 'pointer' }}>
            <Avatar
              size="small"
              icon={<UserOutlined />}
              src={user?.avatar}
            />
            {!isMobile && <span>{user?.username || 'Admin'}</span>}
          </Space>
        </Dropdown>
      </Space>
    </Header>
  );
};

export default MainHeader;
