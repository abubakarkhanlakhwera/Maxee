# Tauri + React + Typescript

This template should help get you started developing with Tauri, React and Typescript in Vite.

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)

## Backend URL / Vercel Setup

1. Deploy the backend folder as a Vercel project using [backend/vercel.json](backend/vercel.json).
2. In the frontend app, set `VITE_BACKEND_URL` (see [.env.example](.env.example)) to your deployed backend URL.
3. In backend env vars, set `CORS_ORIGINS` (and optionally `CORS_ORIGIN_REGEX`) to include your frontend domain(s).

Example backend URL:

`https://your-backend.vercel.app`
