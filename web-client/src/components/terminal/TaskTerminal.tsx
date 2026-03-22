import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Terminal } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import { Button, Input, Card, Space, Tooltip, Select, Upload, message } from 'antd';
import {
  SendOutlined,
  UploadOutlined,
  ClearOutlined,
  FullscreenOutlined,
  MinusSquareOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import 'xterm/css/xterm.css';
import styles from './TaskTerminal.module.css';

interface TaskTerminalProps {
  taskId: string;
  agentId?: string;
  onSendCommand?: (command: string) => void;
  onClear?: () => void;
  onWsMessage?: React.MutableRefObject<((data: unknown) => void) | null>;
}

interface WsIncomingMessage {
  type: string;
  content?: string;
  text?: string;
  message?: string;
}

const TaskTerminal: React.FC<TaskTerminalProps> = ({
  taskId,
  agentId,
  onSendCommand,
  onClear,
  onWsMessage,
}) => {
  const { t } = useTranslation();
  const terminalRef = useRef<HTMLDivElement>(null);
  const xtermRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const [inputValue, setInputValue] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const initTerminal = useCallback(() => {
    if (!terminalRef.current || xtermRef.current) return;

    const terminal = new Terminal({
      theme: {
        background: '#1e1e1e',
        foreground: '#d4d4d4',
        cursor: '#ffffff',
        cursorAccent: '#1e1e1e',
        selectionBackground: '#264f78',
        black: '#000000',
        red: '#cd3131',
        green: '#0dbc79',
        yellow: '#e5e510',
        blue: '#2472c8',
        magenta: '#bc3fbc',
        cyan: '#11a8cd',
        white: '#e5e5e5',
        brightBlack: '#666666',
        brightRed: '#f14c4c',
        brightGreen: '#23d18b',
        brightYellow: '#f5f543',
        brightBlue: '#3b8eea',
        brightMagenta: '#d670d6',
        brightCyan: '#29b8db',
        brightWhite: '#e5e5e5',
      },
      fontFamily: "'Cascadia Code', 'Fira Code', Consolas, monospace",
      fontSize: 14,
      lineHeight: 1.2,
      cursorBlink: true,
      cursorStyle: 'block',
      scrollback: 5000,
    });

    const fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);
    terminal.open(terminalRef.current);
    fitAddon.fit();

    xtermRef.current = terminal;
    fitAddonRef.current = fitAddon;

    terminal.writeln('\x1b[1;36m=== Task Terminal ===\x1b[0m');
    terminal.writeln(`\x1b[32mTask ID: ${taskId}\x1b[0m`);
    if (agentId) {
      terminal.writeln(`\x1b[32mAgent: ${agentId}\x1b[0m`);
    } else {
      terminal.writeln('\x1b[33mNo agent connected. Please assign an agent to use terminal mode.\x1b[0m');
    }
    terminal.writeln('\x1b[33mReady for input...\x1b[0m');
    terminal.writeln('');

    terminal.onData((data) => {
      if (data === '\r') {
        terminal.writeln('');
      } else if (data === '\u007f') {
        if (inputValue.length > 0) {
          setInputValue((prev) => prev.slice(0, -1));
          terminal.write('\b \b');
        }
      } else {
        setInputValue((prev) => prev + data);
        terminal.write(data);
      }
    });
  }, [taskId, inputValue]);

  useEffect(() => {
    initTerminal();

    const handleResize = () => {
      if (fitAddonRef.current) {
        fitAddonRef.current.fit();
      }
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (xtermRef.current) {
        xtermRef.current.dispose();
        xtermRef.current = null;
      }
    };
  }, [initTerminal]);

  // Handle incoming WebSocket messages from agent
  useEffect(() => {
    if (!onWsMessage) return;

    const handler = (data: unknown) => {
      const msg = data as WsIncomingMessage;
      if (!msg || !xtermRef.current) return;

      const content = msg.content || msg.text || msg.message || '';

      if (msg.type === 'task_execute' && content) {
        xtermRef.current.writeln('');
        xtermRef.current.writeln('\x1b[1;36m[Agent Response]\x1b[0m');
        xtermRef.current.writeln(content);
        xtermRef.current.writeln('');
        return;
      }

      if ((msg.type === 'sent_to_agent' || msg.type === 'task_executing' || msg.type === 'agent_response') && content) {
        xtermRef.current.writeln('');
        xtermRef.current.writeln('\x1b[1;36m[Agent Response]\x1b[0m');
        xtermRef.current.writeln(content);
        xtermRef.current.writeln('');
      }
    };

    onWsMessage.current = handler;
    return () => {
      if (onWsMessage) onWsMessage.current = null;
    };
  }, [onWsMessage]);

  const handleSend = () => {
    if (!inputValue.trim()) return;

    xtermRef.current?.writeln(`\x1b[36m> ${inputValue}\x1b[0m`);

    if (onSendCommand) {
      onSendCommand(inputValue);
    }

    if (!agentId) {
      xtermRef.current?.writeln('\x1b[31mNo agent connected. Please assign an agent first.\x1b[0m');
    }

    setInputValue('');
  };

  const handleClear = () => {
    xtermRef.current?.clear();
    xtermRef.current?.writeln('\x1b[2J\x1b[H');
    if (onClear) {
      onClear();
    }
    message.success(t('common.success'));
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <Card
      className={`${styles.terminalCard} ${isFullscreen ? styles.fullscreen : ''}`}
      bodyStyle={{ padding: 0, height: '100%', display: 'flex', flexDirection: 'column' }}
    >
      <div className={styles.toolbar}>
        <Space>
          <Select
            defaultValue="bash"
            style={{ width: 120 }}
            options={[
              { value: 'bash', label: 'Bash' },
              { value: 'powershell', label: 'PowerShell' },
              { value: 'cmd', label: 'CMD' },
            ]}
          />
          <Tooltip title={t('tasks.clearTerminal')}>
            <Button icon={<ClearOutlined />} onClick={handleClear} size="small" />
          </Tooltip>
        </Space>
        <Space>
          <Tooltip title={t('tasks.uploadImage')}>
            <Upload
              showUploadList={false}
              beforeUpload={(file) => {
                const isImage = file.type.startsWith('image/');
                if (!isImage) {
                  message.error(t('tasks.onlyImageAllowed'));
                }
                return isImage;
              }}
            >
              <Button icon={<UploadOutlined />} size="small" />
            </Upload>
          </Tooltip>
          <Tooltip title={t('tasks.toggleFullscreen')}>
            <Button
              icon={isFullscreen ? <MinusSquareOutlined /> : <FullscreenOutlined />}
              onClick={() => setIsFullscreen(!isFullscreen)}
              size="small"
            />
          </Tooltip>
        </Space>
      </div>

      <div ref={terminalRef} className={styles.terminalContainer} />

      <div className={styles.inputArea}>
        <Input
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyPress={handleKeyPress}
          placeholder={t('tasks.enterCommand')}
          prefix={<span className={styles.prompt}>$</span>}
          suffix={
            <Button
              type="primary"
              icon={<SendOutlined />}
              onClick={handleSend}
              disabled={!inputValue.trim()}
              size="small"
            >
              {t('tasks.send')}
            </Button>
          }
        />
      </div>
    </Card>
  );
};

export default TaskTerminal;
