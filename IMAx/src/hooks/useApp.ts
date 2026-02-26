import { useEffect, useState } from "react";
import { getShortcutsConfig } from "@/lib/storage";

export const useAppOverlay = () => {
  const [isHidden, setIsHidden] = useState(false);

  // Initialize shortcuts from localStorage on app startup
  useEffect(() => {
    const initializeShortcuts = async () => {
      try {
        const config = getShortcutsConfig();
        const { invoke } = await import("@tauri-apps/api/core");
        // Transform to the flat key_combo → action_name map that Rust expects
        const rustConfig: Record<string, string> = {};
        for (const [, binding] of Object.entries(config.bindings)) {
          if (binding.enabled) {
            rustConfig[binding.action] = binding.key;
          }
        }
        await invoke("update_shortcuts", { config: rustConfig });
      } catch (error) {
        console.error("Failed to initialize shortcuts:", error);
      }
    };

    initializeShortcuts();
  }, []);

  // WINDOWS HIDE/SHOW TOGGLE WINDOW WORKAROUND FOR SHORTCUTS
  useEffect(() => {
    let unlisten: (() => void) | undefined;

    const setup = async () => {
      try {
        const { listen } = await import("@tauri-apps/api/event");
        unlisten = await listen<boolean>(
          "toggle-window-visibility",
          (event) => {
            const platform = navigator.platform.toLowerCase();
            if (
              typeof event.payload === "boolean" &&
              platform.includes("win")
            ) {
              setIsHidden(!event.payload);
              // Close any open popovers
              const popover = document.getElementById("popover-content");
              if (popover) {
                popover.style.setProperty("display", "none", "important");
                popover.setAttribute("data-state", "closed");
                const popoverTriggers = document.querySelectorAll(
                  '[data-slot="popover-trigger"]'
                );
                popoverTriggers.forEach((trigger) => {
                  trigger.setAttribute("data-state", "closed");
                });
              }
            }
          }
        );
      } catch (error) {
        console.error("Failed to set up window visibility listener:", error);
      }
    };

    setup();

    return () => {
      unlisten?.();
    };
  }, []);

  // Listen for shortcut registration errors
  useEffect(() => {
    const handleShortcutRegistrationError = (
      event: Event | CustomEvent<Array<[string, string, string]>>
    ) => {
      const detail =
        (event as CustomEvent<Array<[string, string, string]>>)?.detail ?? [];

      if (!detail.length) return;

      const formatted = detail
        .map(([action, key, error]) => ({ action, key, error }))
        .filter(({ action, key }) => action && key);

      if (!formatted.length) return;

      console.warn(
        "Some shortcuts could not be registered:",
        formatted.map(({ action, key, error }) => ({
          action,
          key,
          error,
        }))
      );
    };

    window.addEventListener(
      "shortcutRegistrationError",
      handleShortcutRegistrationError as EventListener
    );

    return () => {
      window.removeEventListener(
        "shortcutRegistrationError",
        handleShortcutRegistrationError as EventListener
      );
    };
  }, []);

  const handleSelectConversation = (conversation: { id: string }) => {
    window.dispatchEvent(
      new CustomEvent("conversationSelected", {
        detail: { id: conversation.id },
      })
    );
  };

  const handleNewConversation = () => {
    window.dispatchEvent(new CustomEvent("newConversation"));
  };

  return {
    isHidden,
    setIsHidden,
    handleSelectConversation,
    handleNewConversation,
  };
};
