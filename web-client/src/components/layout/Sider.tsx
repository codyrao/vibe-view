import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Layout, Menu } from 'antd';
import {
  DashboardOutlined,
  TeamOutlined,
  RobotOutlined,
  FileTextOutlined,
  BarChartOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';

const { Sider } = Layout;

interface MainSiderProps {
  collapsed?: boolean;
  onCollapse?: (collapsed: boolean) => void;
}

const MainSider: React.FC<MainSiderProps> = ({ collapsed, onCollapse }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  const menuItems = [
    {
      key: '/dashboard',
      icon: <DashboardOutlined />,
      label: t('layout.dashboard'),
    },
    {
      key: '/groups',
      icon: <TeamOutlined />,
      label: t('layout.groups'),
    },
    {
      key: '/agents',
      icon: <RobotOutlined />,
      label: t('layout.agents'),
    },
    {
      key: '/tasks',
      icon: <FileTextOutlined />,
      label: t('layout.tasks'),
    },
    {
      key: '/stats',
      icon: <BarChartOutlined />,
      label: t('layout.stats'),
    },
    {
      key: '/settings',
      icon: <SettingOutlined />,
      label: t('layout.settings'),
    },
  ];

  const handleMenuClick = (key: string) => {
    navigate(key);
  };

  return (
    <Sider
      collapsible
      collapsed={collapsed}
      onCollapse={onCollapse}
      width={220}
      style={{
        overflow: 'auto',
        height: '100vh',
        position: 'fixed',
        left: 0,
        top: 0,
        bottom: 0,
      }}
    >
      <div
        style={{
          height: '64px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#fff',
          fontSize: collapsed ? '16px' : '20px',
          fontWeight: 'bold',
          letterSpacing: '2px',
        }}
      >
        {collapsed ? 'VV' : 'Vibe View'}
      </div>
      <Menu
        theme="dark"
        mode="inline"
        selectedKeys={[location.pathname]}
        items={menuItems}
        onClick={({ key }) => handleMenuClick(key)}
        style={{ borderRight: 0 }}
      />
    </Sider>
  );
};

export default MainSider;
