# IMAx-001

> **maxee** - Free, open-source AI assistant with comprehensive cost tracking and logging

A modern AI assistant platform built with TypeScript, featuring real-time interactions, advanced cost tracking, and seamless integration with multiple AI providers.

## 🌐 Live Demo

Check out the live application at: [https://im-ax-001.vercel.app](https://im-ax-001.vercel.app)

## 🚀 Features

- **Cost Tracking**: Real-time monitoring and logging of API costs
- **Multiple AI Integrations**: Support for various AI providers
- **Open Source**: Fully transparent codebase under AGPL-3.0
- **TypeScript**: Fully typed for better developer experience
- **Modern UI**: Built with React and Radix UI components
- **Cross-Platform**: Desktop (Tauri) and Web (Next.js) versions

## 📊 Tech Stack

| Language | Percentage |
|----------|-----------|
| TypeScript | 67.4% |
| Python | 23.3% |
| Rust | 4.1% |
| PowerShell | 2.6% |
| CSS | 1.3% |
| PLpgSQL | 1.3% |

### Core Technologies

**Frontend:**
- **React** 19.x - UI library
- **Next.js** 16.x - Web framework
- **Vite** - Build tool
- **Tauri** - Desktop application framework
- **Tailwind CSS** 4.x - Styling
- **Radix UI** - Accessible component library

**Backend & Services:**
- **Supabase** - Backend as a Service
- **Node.js** - Runtime

**Development:**
- **TypeScript** 5.8 - Type safety
- **ESLint** - Code linting

## 📁 Project Structure

```
IMAx-001/
├── IMAx/                 # Desktop application (Tauri + React + Vite)
├── maxee/               # Web application (Next.js)
├── package.json
└── README.md
```

### IMAx (Desktop App)
- Built with **Tauri** for cross-platform desktop support
- **Vite** for fast development and building
- Features:
  - Global shortcuts plugin
  - Auto-start capabilities
  - App opener integration

### maxee (Web App)
- **Next.js** 16 for server-side rendering and static generation
- Full-stack TypeScript application
- Deployed on Vercel

## 🛠️ Installation

### Prerequisites
- Node.js 18+ 
- npm or yarn
- For desktop: Rust (for Tauri)

### Desktop (IMAx)

```bash
cd IMAx
npm install
npm run dev      # Development
npm run build    # Build for production
npm run tauri    # Tauri-specific commands
```

### Web (maxee)

```bash
cd maxee
npm install
npm run dev      # Development server
npm run build    # Production build
npm start        # Start production server
```

## 📝 Development

### Available Scripts

**IMAx (Desktop):**
```bash
npm run dev       # Start dev server with Vite
npm run build     # Build with TypeScript + Vite
npm run preview   # Preview production build
npm run tauri     # Tauri commands
```

**maxee (Web):**
```bash
npm run dev       # Start Next.js dev server
npm run build     # Build for production
npm run start     # Run production server
npm run lint      # Run ESLint
```

## 🔐 License

This project is licensed under the **AGPL-3.0-only** license. See LICENSE file for details.

## 📦 Dependencies Highlights

### UI Components
- `@radix-ui/*` - Accessible UI primitives
- `lucide-react` - Beautiful icon library
- `class-variance-authority` - Component variant management

### Data & State
- `zustand` - Lightweight state management
- `@supabase/supabase-js` - Backend services

### Utilities
- `recharts` - Charting library
- `moment` - Date handling
- `cmdk` - Command menu
- `shiki` - Syntax highlighting
- `remark-gfm` & `rehype-katex` - Markdown processing

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## 📧 Support

For issues, questions, or suggestions, please open an issue in the repository.

---

**Built with ❤️ by the maxee team**
