import { describe, it, expect, beforeEach } from 'vitest';
import { useThemeStore } from './themeStore';

describe('themeStore', () => {
  beforeEach(() => {
    // Reset store state before each test
    useThemeStore.setState({ mode: 'light' });
  });

  it('should have default mode as light', () => {
    const { mode } = useThemeStore.getState();
    expect(mode).toBe('light');
  });

  it('should toggle mode from light to dark', () => {
    const { toggleMode } = useThemeStore.getState();
    toggleMode();
    const { mode } = useThemeStore.getState();
    expect(mode).toBe('dark');
  });

  it('should toggle mode from dark to light', () => {
    useThemeStore.setState({ mode: 'dark' });
    const { toggleMode } = useThemeStore.getState();
    toggleMode();
    const { mode } = useThemeStore.getState();
    expect(mode).toBe('light');
  });

  it('should set mode to auto', () => {
    const { setMode } = useThemeStore.getState();
    setMode('auto');
    const { mode } = useThemeStore.getState();
    expect(mode).toBe('auto');
  });
});
