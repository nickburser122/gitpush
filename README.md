# Gitpush

Browser workspace for reviewing files and committing changes to GitHub or GitLab.com. It uses provider APIs, not a local Git checkout.

## Workflow

1. Open the repository menu. Connect an initialized repository with a token that can read and write repository contents.
2. Choose a branch. Drop files or a folder, or create a file by path.
3. Review unified or split diffs. Select files and enter a commit summary.
4. Confirm **Commit & push**. The commit goes directly to the selected branch.

The default workspace is a demo. Demo commits stay in the tab. Reloading clears the workspace, including uncommitted files and connection details.

## Limits

- The browser sends the token and repository requests through `/api/git`. Use a trusted HTTPS deployment. Gitpush does not save tokens in a database.
- The branch menu requests up to 100 branches. History requests 30 commits. Full historical diffs are not fetched.
- Files: 2.8 MB each. Text previews: UTF-8, up to 150,000 bytes per side and 2,500 diff rows. Binary files and expensive comparisons may have no preview.
- Diff computation runs in a Web Worker with a main-thread fallback. Highlighting and rendering run on the main thread.
- Large pushes become multiple commits. A failure does not roll back earlier commits. Fetch origin before retrying an uncertain push.

## Development

Node.js 22 LTS and npm. Run `npm ci`, then `npm run dev`. Open http://localhost:3000.

`DATABASE_URL` is optional. When set, `/api/health` checks PostgreSQL through Drizzle. Git operations do not require PostgreSQL.

## Checks

```sh
npm exec -- next typegen
npm run typecheck
npm run build
```

## Deployment

Vercel: Next.js preset, `npm ci`, `npm run build`. Keep `package-lock.json` in version control. Check project-level overrides if Vercel reports a different command.
