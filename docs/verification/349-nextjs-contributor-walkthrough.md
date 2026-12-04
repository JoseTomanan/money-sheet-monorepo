# Independent Next.js contributor walkthrough (#349)

A fresh agent without migration context used the repository guidance at documentation checkpoint `2ab6e89` in a separate scratch worktree. Its task was a temporary, copy-only UI change: locate `MockBanner` in `frontend-nextjs/components/shell.tsx` and change ?You're viewing mock data? to ?You're viewing sample data?. The change stayed in the scratch worktree.

From `frontend-nextjs/` the agent ran `npm ci`, `npm run dev`, `npm run typecheck`, and `npm test`. It opened `http://localhost:3111/` in a fresh Mock Mode browser context and confirmed the changed copy. Typecheck passed and the unit suite passed 4/4. The agent stopped the dev server after the preview. No spreadsheet credentials were used.

`next dev` generated an untracked `frontend-nextjs/AGENTS.md` containing local Next CLI guidance. This discovery is now described in the contributor guide. An additional check of `npx next dev -p 3113` started a separate scratch server at `http://localhost:3113/`; it was stopped afterward. The direct CLI command is documented for a second Next worktree.
