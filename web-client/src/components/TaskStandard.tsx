import React, { useState, useRef, useEffect } from 'react';
import { Button, Input, Card, Space, Tooltip, Upload, message, Avatar } from 'antd';
import {
  SendOutlined,
  UploadOutlined,
  LoadingOutlined,
  RobotOutlined,
  UserOutlined,
  ClearOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import ReactMarkdown from 'react-markdown';
import styles from './TaskStandard.module.css';

interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system' | 'agent';
  content: string;
  timestamp: Date;
  isStreaming?: boolean;
}

interface TaskStandardProps {
  taskId: string;
  agentId?: string;
  executionMode?: string;
  onSendMessage?: (message: string) => void;
  onClear?: () => void;
  onWsMessage?: React.MutableRefObject<((data: unknown) => void) | null>;
}

interface WsIncomingMessage {
  type: string;
  content?: string;
  text?: string;
  message?: string;
  task_id?: number;
  agent_id?: number;
  execution_mode?: string;
  from_user_id?: number;
  time?: string;
  payload?: Record<string, unknown>;
}

const TaskStandard: React.FC<TaskStandardProps> = ({
  taskId,
  agentId,
  executionMode,
  onSendMessage,
  onClear,
  onWsMessage,
}) => {
  const { t } = useTranslation();
  const [inputValue, setInputValue] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'system',
      content: `Task ${taskId} initialized. ${agentId ? `Connected to agent ${agentId} (${executionMode || 'default'} mode).` : 'No agent assigned yet.'}`,
      timestamp: new Date(),
    },
  ]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const streamingIdRef = useRef<string | null>(null);
  const streamIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Handle incoming WebSocket messages from agent
  useEffect(() => {
    if (!onWsMessage) return;

    const handler = (data: unknown) => {
      const msg = data as WsIncomingMessage;
      if (!msg) return;

      // Stop streaming on any agent response
      if (streamingIdRef.current) {
        clearInterval(streamIntervalRef.current!);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === streamingIdRef.current ? { ...m, isStreaming: false } : m
          )
        );
        streamingIdRef.current = null;
        streamIntervalRef.current = null;
        setIsStreaming(false);
      }

      // Extract content — agent sends in payload.content; hub may also include from_user_id/time
      const content = (msg.payload as Record<string, unknown>)?.content
        || (msg.payload as Record<string, unknown>)?.message
        || (msg as Record<string, unknown>)?.content
        || (msg as Record<string, unknown>)?.text
        || (msg as Record<string, unknown>)?.message
        || '';

      // Handle agent offline — show system warning
      if (msg.type === 'agent_offline') {
        message.error(content || 'Agent is not connected. Please ensure the agent-link service is running.');
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now().toString(),
            role: 'system',
            content: `⚠️ ${content || 'Agent is not connected. Please ensure the agent-link service is running.'}`,
            timestamp: new Date(),
          },
        ]);
        return;
      }

      // Handle error messages from agent/executor (e.g., init timeout)
      if (msg.type === 'error') {
        const errorMsg = content || 'An error occurred while processing your request.';
        message.error(errorMsg);
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now().toString(),
            role: 'system',
            content: `❌ ${errorMsg}`,
            timestamp: new Date(),
          },
        ]);
        setIsStreaming(false);
        return;
      }

      // Handle task accepted acknowledgment
      if (msg.type === 'task_accepted') {
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now().toString(),
            role: 'system',
            content: `✓ Task accepted. Agent is processing your request...`,
            timestamp: new Date(),
          },
        ]);
        return;
      }

      // Handle agent reply — task_execute (from hub→agent flow) and send_to_task (agent→hub→frontend)
      if ((msg.type === 'task_execute' || msg.type === 'send_to_task') && content) {
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now().toString(),
            role: 'agent',
            content: content as string,
            timestamp: new Date(),
          },
        ]);
        return;
      }

      // Handle generic chat/agent responses (sent_to_agent, agent_response, task_executing)
      if ((msg.type === 'sent_to_agent' || msg.type === 'agent_response' || msg.type === 'task_executing') && content) {
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now().toString(),
            role: 'agent',
            content: content as string,
            timestamp: new Date(),
          },
        ]);
      }
    };

    onWsMessage.current = handler;
    return () => {
      if (onWsMessage) onWsMessage.current = null;
    };
  }, [onWsMessage, agentId, executionMode]);

  const handleSend = async () => {
    if (!inputValue.trim() || isStreaming) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: inputValue,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);

    if (onSendMessage) {
      onSendMessage(inputValue);
    }

    setInputValue('');

    // If no agent is connected, show a message
    if (!agentId) {
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: 'system',
          content: t('tasks.noAgentConnected'),
          timestamp: new Date(),
        },
      ]);
      return;
    }

    // Show pending message while waiting for agent
    setIsStreaming(true);
    const pendingId = (Date.now() + 2).toString();
    streamingIdRef.current = pendingId;

    setMessages((prev) => [
      ...prev,
      {
        id: pendingId,
        role: 'assistant',
        content: '',
        timestamp: new Date(),
        isStreaming: true,
      },
    ]);

    // Timeout fallback: if no response in 30s, stop streaming
    setTimeout(() => {
      if (streamingIdRef.current === pendingId) {
        clearInterval(streamIntervalRef.current!);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === pendingId
              ? { ...m, content: m.content || t('tasks.noResponseFromAgent'), isStreaming: false }
              : m
          )
        );
        streamingIdRef.current = null;
        streamIntervalRef.current = null;
        setIsStreaming(false);
      }
    }, 30000);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleClear = () => {
    setMessages([
      {
        id: Date.now().toString(),
        role: 'system',
        content: `Task ${taskId} initialized. ${agentId ? `Connected to agent ${agentId} (${executionMode || 'default'} mode).` : 'No agent assigned yet.'}`,
        timestamp: new Date(),
      },
    ]);
    if (onClear) {
      onClear();
    }
    message.success(t('common.success'));
  };

  const renderMessage = (msg: Message) => {
    const isUser = msg.role === 'user';
    const isSystem = msg.role === 'system';
    const isAgent = msg.role === 'agent';

    return (
      <div
        key={msg.id}
        className={`${styles.message} ${isUser ? styles.userMessage : styles.assistantMessage} ${isSystem ? styles.systemMessage : ''}`}
      >
        <div className={styles.avatarWrapper}>
          {isUser ? (
            <Avatar icon={<UserOutlined />} className={styles.userAvatar} />
          ) : (
            <Avatar icon={<RobotOutlined />} className={isAgent ? styles.assistantAvatar : styles.userAvatar} />
          )}
        </div>
        <div className={styles.messageContent}>
          {isSystem ? (
            <div className={styles.systemContent}>{msg.content}</div>
          ) : (
            <div className={`markdown-content ${styles.markdownWrapper}`}>
              <ReactMarkdown>{msg.content}</ReactMarkdown>
              {msg.isStreaming && (
                <span className={styles.cursor}>|</span>
              )}
            </div>
          )}
          <div className={styles.timestamp}>
            {new Date(msg.timestamp).toLocaleTimeString()}
          </div>
        </div>
      </div>
    );
  };

  return (
    <Card
      className={styles.standardCard}
      bodyStyle={{ padding: 0, display: 'flex', flexDirection: 'column', height: '100%' }}
    >
      <div className={styles.toolbar}>
        <Space>
          <span className={styles.taskId}>Task: {taskId}</span>
          {agentId && (
            <span className={styles.taskId}>Agent: {agentId} | {executionMode || 'default'}</span>
          )}
        </Space>
        <Space>
          <Tooltip title={t('tasks.clearChat')}>
            <Button icon={<ClearOutlined />} onClick={handleClear} size="small" />
          </Tooltip>
        </Space>
      </div>

      <div className={styles.messagesContainer}>
        {messages.map(renderMessage)}
        <div ref={messagesEndRef} />
      </div>

      <div className={styles.inputArea}>
        <Space direction="vertical" style={{ width: '100%' }}>
          <div className={styles.inputRow}>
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
              <Button icon={<UploadOutlined />} size="small">
                {t('tasks.uploadImage')}
              </Button>
            </Upload>
            <Input.TextArea
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder={t('tasks.enterMessage')}
              autoSize={{ minRows: 1, maxRows: 4 }}
              className={styles.textInput}
              disabled={isStreaming}
            />
            <Button
              type="primary"
              icon={isStreaming ? <LoadingOutlined spin /> : <SendOutlined />}
              onClick={handleSend}
              disabled={!inputValue.trim() || isStreaming}
              className={styles.sendButton}
            >
              {t('tasks.send')}
            </Button>
          </div>
        </Space>
      </div>
    </Card>
  );
};

export default TaskStandard;
