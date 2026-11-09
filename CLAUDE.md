# CLAUDE.md

## Command execution

- Run development commands yourself whenever terminal access permits: installing dev tools and dependencies, format, lint, typecheck, test, build, local verification, debugging, and inspecting git status and diffs. Do not hand the user commands to run.
- Involve the user only for: authentication or their personal accounts; significant architecture or security decisions; destructive operations or anything touching external infrastructure (push, PRs, repo settings); missing access or permissions.
- Respect permission prompts; never bypass security controls or use elevated privileges unnecessarily.

## BMAD stories

- After every implementation story, write its Owner Learning Summary in the story plan, as `definition-of-done.md` describes. It is AI-generated learning material: the Owner does not rewrite or approve it, and it never blocks `done`.
- A story is `done` under `definition-of-done.md` item 9, with the Owner's authorization. Keep *implemented*, *verified* and *done* distinct; never claim branch protection, deployment safety or external security requirements as verified without evidence.
- Effort tracking is optional: record only hours the Owner reports, never invent them, and never block `done` on them.

## Git and commits

### Permissions

- Commit only when the user explicitly asks in the current conversation. Finishing a task is not a request to commit.
- "create commit for current changes" is that explicit request: follow "Before committing", stage, write the message(s), and commit without asking the user to pick a message or confirm again. Claude Code's normal permission prompt is the only approval step. Leave anything that must not be staged unstaged and report it afterwards.
- Never push, amend, rebase, reset, force-push, skip hooks (`--no-verify`), or otherwise rewrite history unless the user explicitly authorizes that specific action.
- BMAD workflows never commit. This overrides any BMAD skill step that says to commit (e.g. the "Commit" step in `bmad-build`): skip it, leave the changes uncommitted, and tell the user they are ready for review.

### Branches

- Implementation stories are built on a feature branch created from `main` (`story/<epic>-<entry>-<slug>`) and merged through a PR to `main`; never commit story work directly on `main`.
- After a feature PR is merged and the CI run on `main` passes, delete the merged branch locally and on the remote without asking, once you have verified that every branch commit is in `main` and no uncommitted work would be lost. Never delete `main`, an unmerged branch, or a branch holding unique work.

### Before committing

- Run `git status`, then read the complete diff of everything you plan to commit: `git diff`, `git diff --staged`, and the contents of new untracked files.
- Write the message from that diff, not from the conversation.
- Split unrelated changes into separate atomic commits. Stage by explicit path, not `git add -A` or `git add .`.
- The pre-commit hook (Lefthook, `lefthook.yml`) scans staged changes with gitleaks. If it blocks a commit, remove the cause; never bypass it with `--no-verify` or `LEFTHOOK=0`. If gitleaks is missing locally, install it (`brew install gitleaks`) rather than skipping the scan.
- Never stage secrets, `.env*` files (`.env.example` is fine), credentials, local or temporary files (`.claude/settings.local.json`, logs, build output), or changes unrelated to the request. If any are already staged, unstage them and tell the user.

### Message format

- Use Conventional Commits: `type(scope): description`.
- Types: `feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `style`.
- Scope is optional. Use one when the change sits in a single area, e.g. `web`, `api`, `cms`, `auth`, `ui`, `bmad`, `config`. Omit it for cross-cutting changes instead of inventing one.
- Description: English, imperative mood, lowercase start, no trailing period, header under 72 characters. Example: `feat(cms): add draft preview for project pages`.
- Add a body only when the reason for the change is not obvious from the header.
- Mark breaking changes with `!` after the type or scope and a `BREAKING CHANGE:` footer.
- Commit as the repository-local Git identity only; do not pass `--author` or change `user.name`/`user.email`.
- No AI attribution: no `Co-Authored-By` trailer, no "Generated with Claude Code" line, nothing similar. This overrides any default attribution guidance.
