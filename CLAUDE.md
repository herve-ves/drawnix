# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Drawnix is an open-source whiteboard tool (SaaS) that includes mind mapping, flowcharts, and freehand drawing capabilities. It's built on the Plait drawing framework and supports multiple UI frameworks through its plugin architecture.

## Essential Commands

### Development
- `npm install` - Install dependencies
- `npm start` or `nx serve web --host=0.0.0.0` - Start development server on port 7200
- `nx serve web` - Start web app development server

### Build & Test
- `npm run build` or `nx run-many -t=build` - Build all projects
- `npm run build:web` or `nx build web` - Build web application only
- `npm test` or `nx run-many -t=test` - Run all tests
- `nx test web` - Run tests for web app
- `nx test drawnix` - Run tests for drawnix package

### Code Quality
- `nx lint web` - Run ESLint for web application
- `nx lint drawnix` - Run ESLint for drawnix package
- `nx typecheck web` - Run TypeScript type checking for web app
- `nx typecheck drawnix` - Run TypeScript type checking for drawnix package

### Release & Publishing
- `npm run release` - Run release version script
- `npm run pub` - Build and publish packages

## Architecture

### Monorepo Structure (Nx)
The project uses Nx for monorepo management with the following structure:

- **apps/web**: Main web application (drawnix.com) - React app served on port 7200
- **packages/drawnix**: Core whiteboard application with plugin system
- **packages/react-board**: React view layer for the whiteboard
- **packages/react-text**: Text rendering module

### Core Dependencies
- **@plait/core, @plait/draw, @plait/mind**: Core drawing framework libraries
- **slate, slate-react**: Rich text editor framework for text editing
- **React 18.3.1**: UI framework
- **Vite**: Build tool and dev server
- **TypeScript 5.4**: Type system

### Plugin Architecture
Drawnix uses a plugin-based architecture where features are composed through plugins:

1. **withDraw**: Drawing functionality plugin
2. **withMind**: Mind mapping capabilities
3. **withGroup**: Element grouping functionality
4. **withFreehand**: Freehand drawing support
5. **withMindExtend**: Extended mind map features
6. **withCommonPlugin**: Common utilities and features
7. **buildDrawnixHotkeyPlugin**: Keyboard shortcuts
8. **buildPencilPlugin**: Pencil mode functionality
9. **buildTextLinkPlugin**: Text link handling

The main component (`packages/drawnix/src/drawnix.tsx`) initializes the board with these plugins and manages the application state through React context.

### State Management
- Uses React Context (`DrawnixContext`) for app-wide state
- Board state includes: pointer type, mobile detection, pencil mode, dialog states
- Theme and viewport are managed separately through board properties

### Internationalization
The project has an i18n system (`packages/drawnix/src/i18n`) supporting multiple languages including English, Chinese, Russian, and Arabic.

## Development Workflow

1. All projects are managed through Nx commands
2. The main development branch is `develop` (for PRs)
3. Use absolute imports with path aliases:
   - `@drawnix/drawnix` → packages/drawnix
   - `@plait-board/react-board` → packages/react-board
   - `@plait-board/react-text` → packages/react-text

4. When modifying code:
   - Run lint and typecheck before committing
   - Follow existing patterns in the codebase
   - Components use `.tsx` extensions, utilities use `.ts`