# Repository Guidelines

## Project Structure and Architecture

- `bot.ts` is the Telegram entry point. It loads environment variables, verifies the sender against `MY_USER_TG_ID`, registers grammY handlers, and starts long polling.
- `src/openRouterAi.ts` owns the OpenRouter client and the complete video workflow: create a job, poll its status, download the result, and send it to Telegram.
- `media/` stores generated MP4 files. It is created automatically and ignored by Git.
- `images.jpeg` is a static root-level asset. Dependency and compiler configuration live in `package.json`, `package-lock.json`, and `tsconfig.json`.

Video providers share the private `generateVideo` pipeline. Public methods such as `generateKlingVideo` and `generateSeedanceVideo` supply model-specific settings. Keep new providers on this shared path.

## Development Commands

- `npm ci` installs the exact dependency versions from `package-lock.json`.
- `npm run dev` runs `bot.ts` with `tsx` in watch mode.
- `npx tsc --noEmit` performs strict TypeScript checking without writing build output.
- `npm test` is currently a placeholder and exits with an error.

## Configuration and Security

Create a local `.env` containing `TG_TOKEN`, `OPENROUTER_API_KEY`, and `MY_USER_TG_ID`. Never commit `.env`, API responses containing credentials, or generated media. Avoid logging tokens and Telegram user data. Preserve the admin check when changing message handlers.

## Coding Style and Naming

Use two-space indentation, double quotes, semicolons, and trailing commas in multiline constructs. Use PascalCase for classes and types, camelCase for methods and variables, and descriptive private method names. Keep `.js` extensions in relative ESM imports, for example `./src/openRouterAi.js`. Prefer typed API response shapes over `any`. User-facing bot messages are written in Russian.

## Testing Guidelines

No automated test framework or coverage target is configured. Before submitting changes, run `npx tsc --noEmit`. Then test `/start`, rejection of a non-admin user, successful video generation, file creation under `media/`, Telegram delivery, and the OpenRouter failure path.

## Commits and Pull Requests

The repository has no established commit history. Use short imperative subjects, such as `Add Seedance video generation`. Pull requests should describe behavior changes, identify the model or API flow affected, list validation performed, and include sanitized Telegram output or screenshots for user-visible changes.
