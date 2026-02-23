import { useState, useEffect } from "react";

export const useVersion = () => {
  const [version, setVersion] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchVersion = async () => {
      try {
        setIsLoading(true);
        // Try Tauri getVersion, fallback to package.json version
        try {
          const { getVersion } = await import("@tauri-apps/api/app");
          const appVersion = await getVersion();
          setVersion(appVersion);
        } catch {
          // Fallback: hardcoded or from env
          setVersion("1.0.0");
        }
        setError(null);
      } catch (err) {
        console.error("Failed to fetch version:", err);
        setError("Failed to load version");
        setVersion("1.0.0");
      } finally {
        setIsLoading(false);
      }
    };

    fetchVersion();
  }, []);

  return { version, isLoading, error };
};
