// Eager-loaded pages (used directly, not lazy-loaded)
export { default as App } from "./app";
export { default as AuthPage } from "./auth";
export { default as AuthCallback } from "./auth/callback";

// Re-exports kept for any non-route consumers
export { default as Dashboard } from "./dashboard";
export { default as Chats } from "./chats";
export { default as ViewChat } from "./chats/components/View";
export { default as Settings } from "./settings";
export { default as DevSpace } from "./dev";
export { default as Shortcuts } from "./shortcuts";
export { default as Responses } from "./responses";
export { default as ApiKeys } from "./api-keys";
export { default as Modes } from "./modes";
export { default as Traces } from "./traces";
export { default as Profile } from "./profile";
