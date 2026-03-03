# json-viz-library-server

## Tech Stack

- **Environment**: Cloudflare Workers
- **Language**: TypeScript (`@cloudflare/workers-types`)
- **Protocol**: RESTful API (FormData)
- **Library**: `@octokit/rest`

## Setup & Deployment

### 1. Install dependencies

```bash
pnpm install
```

### 2. Configure Local Environment Variables

Create a `.dev.vars` file in the root directory and add your GitHub Personal Access Token:

```env
GITHUB_TOKEN=your_github_personal_access_token_here
```

The token must have `repo` scope to read and write files to the public repository.

### 3. Run Development Server

```bash
pnpm run dev
```

### 4. Deploy to Cloudflare Workers

Deploy the application to Cloudflare using Wrangler:

```bash
pnpm run deploy
```

> **Important**: The `.dev.vars` file is only for local development. For production, you must add the `GITHUB_TOKEN` secret in your Cloudflare Dashboard -> **Workers & Pages** -> Project Settings -> **Variables and Secrets**.
