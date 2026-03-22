import { describe, it, expect } from 'vitest';
import { useI18nStore } from './i18nStore';

describe('i18nStore', () => {
  it('should have default language as zh-CN', () => {
    // Get initial state
    const { language } = useI18nStore.getState();
    expect(language).toBe('zh-CN');
  });

  it('should store language in state', () => {
    // Directly set state to test state management
    useI18nStore.setState({ language: 'en-US' });
    const { language } = useI18nStore.getState();
    expect(language).toBe('en-US');

    // Reset
    useI18nStore.setState({ language: 'zh-CN' });
  });
});
