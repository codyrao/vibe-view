import React, { useState, useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { Layout, Drawer, Button } from 'antd';
import { MenuOutlined } from '@ant-design/icons';
import MainHeader from './Header';
import MainSider from './Sider';

const { Content } = Layout;

interface MainLayoutProps {
  collapsed?: boolean;
  onCollapse?: (collapsed: boolean) => void;
}

const MainLayout: React.FC<MainLayoutProps> = ({ collapsed, onCollapse }) => {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };

    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const handleMobileMenuToggle = () => {
    setMobileDrawerOpen(!mobileDrawerOpen);
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {/* Desktop Sider */}
      {!isMobile && (
        <MainSider collapsed={collapsed} onCollapse={onCollapse} />
      )}

      {/* Mobile Sider as Drawer */}
      {isMobile && (
        <>
          <Button
            type="text"
            icon={<MenuOutlined />}
            onClick={handleMobileMenuToggle}
            style={{
              position: 'fixed',
              top: 64,
              left: 8,
              zIndex: 1000,
            }}
          />
          <Drawer
            placement="left"
            open={mobileDrawerOpen}
            onClose={() => setMobileDrawerOpen(false)}
            width={250}
            styles={{ body: { padding: 0 } }}
          >
            <MainSider collapsed={false} onCollapse={() => {}} />
          </Drawer>
        </>
      )}

      <Layout style={{ marginLeft: isMobile ? 0 : (collapsed ? 80 : 220) }}>
        <MainHeader onMobileMenuToggle={handleMobileMenuToggle} isMobile={isMobile} />
        <Content className="page-container">
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
};

export default MainLayout;
