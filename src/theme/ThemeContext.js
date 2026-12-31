import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Platform } from 'react-native';
import {
  DEFAULT_THEME_ID,
  THEME_LIST,
  getThemeById,
} from './colors';
import { getThemeId, saveThemeId } from '../services/storage';

const MONO_FONT = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

const defaultTheme = getThemeById(DEFAULT_THEME_ID);

const ThemeContext = createContext({
  themeId: DEFAULT_THEME_ID,
  theme: defaultTheme,
  colors: defaultTheme.colors,
  isTerminal: Boolean(defaultTheme.isTerminal),
  monoFont: defaultTheme.isTerminal ? MONO_FONT : undefined,
  cardRadius: defaultTheme.cardRadius ?? 20,
  terminal: defaultTheme.terminal || null,
  setThemeId: () => {},
  themes: THEME_LIST,
});

export function ThemeProvider({ children }) {
  const [themeId, setThemeIdState] = useState(DEFAULT_THEME_ID);

  useEffect(() => {
    let active = true;
    getThemeId().then((storedId) => {
      if (active && storedId) {
        setThemeIdState(storedId);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const setThemeId = useCallback((nextId) => {
    const resolved = getThemeById(nextId).id;
    setThemeIdState(resolved);
    saveThemeId(resolved);
  }, []);

  const value = useMemo(() => {
    const theme = getThemeById(themeId);
    const isTerminal = Boolean(theme.isTerminal);
    return {
      themeId: theme.id,
      theme,
      colors: theme.colors,
      isTerminal,
      monoFont: isTerminal ? MONO_FONT : undefined,
      cardRadius: theme.cardRadius ?? 20,
      terminal: theme.terminal || null,
      setThemeId,
      themes: THEME_LIST,
    };
  }, [themeId, setThemeId]);

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
