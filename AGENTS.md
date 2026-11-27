# AGENTS.md — aniketdhakane

Personal portfolio for Aniket Dhakane. Static Next.js 15 (App Router) site with React 19, Tailwind CSS v4, and Motion.

## Local reference docs

Read these when available. The `.grok/` directory is gitignored and some examples predate the current routes and content generators.

| Doc | Path |
|-----|------|
| Architecture | [`.grok/architecture.md`](.grok/architecture.md) |
| Project structure | [`.grok/project-structure.md`](.grok/project-structure.md) |
| Short rules (auto-loaded) | [`.grok/rules/00-project-context.md`](.grok/rules/00-project-context.md) |

## Repository map

- `src/app/page.tsx` composes the home page from sections in `src/app/components/`.
- `src/app/blog/` and `src/app/projects/` define statically generated content routes. Edit their Markdown sources in `content/blog/` and `content/projects/`.
- `npm run generate:blog` and `npm run generate:projects` regenerate the TypeScript catalogs in `src/lib/`. `npm run generate:og` generates social preview images in `public/og/`. Dev and build run all three generators automatically.
- `src/app/globals.css` holds design tokens. `ThemeProvider` handles light and dark preferences, and `MotionProvider` configures LazyMotion.
- Put static assets in `public/` and reference them from the site root. The `@/` import alias maps to `src/`.

## Non-negotiables

- Keep **`output: "export"`** working — no server APIs, middleware, or server-only Next features.
- Prefer editing existing section components and Markdown content over adding a new data layer.
- Preserve light-theme design tokens and reduced-motion / mobile animation behavior.
- Use Motion’s **`m`** components (LazyMotion strict), not full `motion` imports.

## Commands

Use Node.js 24 as specified in `package.json`.

```bash
npm ci           # install dependencies from the lockfile
npm run dev      # local dev
npm run build    # static export → out/
npm run lint
```
