# Repository Guidelines

## Project Structure & Module Organization
- Nx monorepo with TypeScript + React.
- `apps/web`: Vite app (dev on port 7200), static assets in `apps/web/public/` and `apps/web/src/assets/`.
- `apps/web-e2e`: Playwright end-to-end tests.
- `packages/drawnix`, `packages/react-board`, `packages/react-text`: libraries built via Vite library mode; outputs to `dist/<package>/`.
- Workspace config: `nx.json`, `tsconfig.base.json`, root `jest.config.ts`. Release/publish helpers in `scripts/`.

## Build, Test, and Development Commands
- Install deps: `npm install`
- Run app: `npm start` (alias for `nx serve web --host=0.0.0.0`)
- Build all: `npm run build` (or `nx run-many -t=build`)
- Build app only: `npm run build:web` (or `nx build web`)
- Unit tests: `npm test` (or `nx test <project>`, e.g., `nx test drawnix`)
- E2E tests: `nx e2e web-e2e`
- Lint: `nx lint <project>`

## Coding Style & Naming Conventions
- Indentation: 2 spaces (`.editorconfig`).
- Formatting: Prettier with single quotes (`.prettierrc`).
- Linting: ESLint with Nx rules; module boundaries enforced (`@nx/enforce-module-boundaries`).
- File names: kebab-case (`arrow-picker.tsx`, `with-text-link.tsx`).
- React components: PascalCase; co-locate tests as `*.spec.ts(x)`.

## Testing Guidelines
- Unit tests: Vitest for libraries; Jest available for app. Place tests next to source (`src/**/*.spec.ts(x)`).
- E2E: Playwright specs in `apps/web-e2e/src/*.spec.ts`; debug with `npx playwright test --ui` if needed.
- Aim for meaningful coverage on new/changed code; prefer small, isolated tests.

## Commit & Pull Request Guidelines
- Use Conventional Commits: `feat(web): …`, `fix(drawnix): …`, `refactor: …`, `chore: …`.
- PRs: clear description, linked issues, screenshots/GIFs for UI changes, and note any breaking changes.
- Before opening: run `nx run-many -t=lint,test,build` and ensure `dist/` builds.

## Security & Release
- Do not commit secrets. Use environment variables; keep tokens local (e.g., via `.envrc`).
- Maintainers: version/changelog with `npm run release`; publish after build with `npm run pub`.
