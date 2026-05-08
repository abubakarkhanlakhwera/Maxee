import { createContext, useContext, useEffect, useState } from "react";
import { STORAGE_KEYS } from "@/config/";
import { scheduleSyncToBackend } from "@/lib/storage/settings-sync";

type Theme = "dark" | "light" | "system";

type ThemeProviderProps = {
  children: React.ReactNode;
  defaultTheme?: Theme;
  forcedTheme?: Exclude<Theme, "system">;
  persistForcedTheme?: boolean;
  storageKey?: string;
};

type ThemeProviderState = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  transparency: number;
  onSetTransparency: (transparency: number) => void;
};

const initialState: ThemeProviderState = {
  theme: "light",
  setTheme: () => null,
  transparency: 10,
  onSetTransparency: () => null,
};

const ThemeProviderContext = createContext<ThemeProviderState>(initialState);

export function ThemeProvider({
  children,
  defaultTheme = "light",
  forcedTheme,
  persistForcedTheme = false,
  storageKey = STORAGE_KEYS.THEME,
  ...props
}: ThemeProviderProps) {
  const [theme, setTheme] = useState<Theme>(() => {
    if (forcedTheme) return forcedTheme;
    const storedTheme = localStorage.getItem(storageKey) as Theme | null;
    return storedTheme && storedTheme !== "system" ? storedTheme : defaultTheme;
  });
  const [transparency, setTransparency] = useState<number>(() => {
    const stored = localStorage.getItem(STORAGE_KEYS.TRANSPARENCY);
    return stored ? parseInt(stored, 10) : 10;
  });

  const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
  const isSystemThemeDark = mediaQuery.matches;

  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.TRANSPARENCY && e.newValue) {
        setTransparency(parseInt(e.newValue, 10));
      }
      if (forcedTheme) return;
      if (e.key === storageKey && e.newValue) {
        setTheme(e.newValue as Theme);
      }
    };

    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, [forcedTheme, storageKey]);

  useEffect(() => {
    const root = window.document.documentElement;
    const activeTheme = forcedTheme ?? theme;

    const applyTheme = (currentTheme: Theme) => {
      root.classList.remove("light", "dark");

      if (currentTheme === "system") {
        const systemTheme = mediaQuery.matches ? "dark" : "light";
        root.classList.add(systemTheme);
      } else {
        root.classList.add(currentTheme);
      }
    };

    const updateTheme = () => {
      if (activeTheme === "system") {
        applyTheme("system");
      }
    };

    applyTheme(activeTheme);

    if (activeTheme === "system") {
      mediaQuery.addEventListener("change", updateTheme);
    }

    return () => {
      if (activeTheme === "system") {
        mediaQuery.removeEventListener("change", updateTheme);
      }
    };
  }, [forcedTheme, theme]);

  useEffect(() => {
    if (!forcedTheme) return;
    setTheme(forcedTheme);
    if (persistForcedTheme) {
      localStorage.setItem(storageKey, forcedTheme);
    }
  }, [forcedTheme, persistForcedTheme, storageKey]);

  useEffect(() => {
    const root = window.document.documentElement;
    const opacity = (100 - transparency) / 100;
    root.style.setProperty("--opacity", opacity.toString());
    if (transparency > 0) {
      root.style.setProperty("--backdrop-blur", "blur(12px)");
    } else {
      root.style.setProperty("--backdrop-blur", "none");
    }
  }, [transparency]);

  const onSetTransparency = (transparency: number) => {
    localStorage.setItem(STORAGE_KEYS.TRANSPARENCY, transparency.toString());
    setTransparency(transparency);
    scheduleSyncToBackend();
  };

  const value = {
    theme: forcedTheme ?? theme,
    setTheme: (newTheme: Theme) => {
      if (forcedTheme) {
        if (persistForcedTheme) {
          localStorage.setItem(storageKey, forcedTheme);
          scheduleSyncToBackend();
        }
        setTheme(forcedTheme);
        return;
      }
      localStorage.setItem(storageKey, newTheme);
      setTheme(newTheme);
      scheduleSyncToBackend();
    },
    isSystemThemeDark,
    transparency,
    onSetTransparency,
  };

  return (
    <ThemeProviderContext.Provider {...props} value={value}>
      {children}
    </ThemeProviderContext.Provider>
  );
}

export const useTheme = () => {
  const context = useContext(ThemeProviderContext);
  if (context === undefined)
    throw new Error("useTheme must be used within a ThemeProvider");
  return context;
};
