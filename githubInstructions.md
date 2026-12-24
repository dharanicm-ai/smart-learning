# GitHub, Docker and CI/CD Instructions

Steps for you to do by hand. Feature code is covered separately in `AGENTS.md`. Commands are for PowerShell, run from the project folder.

## Order of work

| Step | Who | What |
|---|---|---|
| 1 | Repo owner | Push the instruction files, invite the team (Part A) |
| 2 | Member 1 | Build and merge the foundation from `AGENTS.md` |
| 3 | Repo owner | Add Docker (Part C), then CI/CD (Part D), then protect `main` (Part E) |
| 4 | Everyone | Build features on branches, merge through pull requests (Part B) |

Steps 3 and 4 can overlap, but do not start step 3 before step 2 is merged: Docker and CI need `package.json` and the tests to exist.

## Part A: Set up the repository

Your folder is already connected to `https://github.com/dharanicm-ai/smart-learning`.

**1. Push the instruction files**

```powershell
git status
git add AGENTS.md githubInstructions.md
git commit -m "docs: add project instructions"
git push -u origin main
```

If Git asks you to sign in, use the browser window it opens.

**2. Invite the team.** On GitHub: Settings > Collaborators > Add people. Each person must accept the invitation.

**3. Agree on roles**

| Member | Feature | Branch |
|---|---|---|
| Member 1 | Foundation, then learner profiles | `feature/foundation`, then `feature/learner-profile` |
| Member 2 | Skill gap and recommendations | `feature/skill-gap` |
| Member 3 | Progress tracking and report | `feature/progress-report` |

The repo owner also does the Docker and CI/CD work, on branches `chore/docker` and `chore/ci-cd`.

**4. Each teammate clones the project**

```powershell
git clone https://github.com/dharanicm-ai/smart-learning.git
cd smart-learning
```

Each person needs Git, Node.js 24 and Docker Desktop installed.

**5. Each teammate starts their AI agent** in that folder with a message like:

> Read AGENTS.md. I am Member 2. Build my feature.

## Part B: Daily Git workflow

**1. Start a branch from the latest `main`** (Members 2 and 3: wait until the foundation is merged)

```powershell
git switch main
git pull
git switch -c feature/skill-gap
npm ci
```

**2. Commit and push your work**

```powershell
npm test
git status
git add .
git commit -m "feat: add skill gap endpoint"
git push -u origin feature/skill-gap
```

After the first push, `git push` is enough.

**3. Bring in changes from `main`**, daily and before opening a pull request

```powershell
git fetch origin
git merge origin/main
```

If there is a conflict, open the listed files, keep the right lines, delete the `<<<<<<<`, `=======` and `>>>>>>>` markers, then:

```powershell
git add .
git commit
npm test
```

To back out of a merge instead, run `git merge --abort`.

**4. Open a pull request.** On GitHub: Pull requests > New pull request, base `main`, compare your branch. Ask a teammate to review.

**5. Merge** once it is approved and the checks are green: Squash and merge, then Delete branch. Then locally:

```powershell
git switch main
git pull
git branch -D feature/skill-gap
```

(`-D` is needed because a squash merge creates a new commit, so Git cannot tell the branch was merged. Check that the PR says Merged first.)

## Part C: Docker

Start Docker Desktop and wait until it says the engine is running. Then create a branch:

```powershell
git switch main
git pull
git switch -c chore/docker
```

Create these three files in the project root.

**1. `Dockerfile`** (no file extension): the recipe for the image

```dockerfile
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production

# Dependencies are copied first so Docker can reuse this layer when only code changes
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src ./src
COPY public ./public

# Run as the non-root "node" user, which needs to write to /app/data
RUN mkdir -p data && chown node:node data
USER node

EXPOSE 3000
CMD ["node", "src/server.js"]
```

**2. `.dockerignore`**: files to keep out of the build

```text
node_modules
data
.git
.github
.env
*.md
```

Here `data` matches only the top-level folder, so `src/data` is still included.

**3. `docker-compose.yml`**: how to run it

```yaml
services:
  app:
    build: .
    image: smart-learning
    ports:
      - "3000:3000"
    volumes:
      - learning-data:/app/data
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://127.0.0.1:3000/api/health"]
      interval: 10s
      timeout: 3s
      retries: 5

volumes:
  learning-data:
```

**Build and run**

```powershell
docker compose up --build -d
docker compose ps
curl.exe http://localhost:3000/api/health
```

The last command should print `{"status":"ok"}`. Open http://localhost:3000 to see the app.

**Other useful commands**

| Command | What it does |
|---|---|
| `docker compose logs -f` | Follow the logs (Ctrl+C to leave) |
| `docker compose down` | Stop and remove the container, keep the data |
| `docker compose down -v` | Same, but **also deletes all saved learner data** |
| `docker images` | List images |

**Good demo:** once Member 1's profile page is merged, add a learner, run `docker compose down`, then `docker compose up -d`. The learner is still there because the data lives in a volume, not in the container.

Commit, push and open a pull request:

```powershell
git add Dockerfile .dockerignore docker-compose.yml
git commit -m "chore: add Docker setup"
git push -u origin chore/docker
```

## Part D: CI/CD with GitHub Actions

Do this after the Docker pull request is merged. The pipeline works like this:

```text
Pull request  ->  run tests  ->  build image and check it starts
Merge to main ->  run tests  ->  build image and check it starts  ->  publish image
```

- **CI** (continuous integration): every pull request is tested automatically.
- **CD** (continuous delivery): every merge to `main` publishes a ready-to-run image to GitHub Container Registry (GHCR). It does not deploy to a live server.

**1. Create a branch and the folder**

```powershell
git switch main
git pull
git switch -c chore/ci-cd
mkdir .github/workflows
```

**2. Create `.github/workflows/ci-cd.yml`**

```yaml
name: CI/CD

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - run: npm test

  docker:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - name: Build image
        run: docker build -t smart-learning .
      - name: Start container and check health
        run: |
          docker run -d --name app -p 3000:3000 smart-learning
          curl --fail --retry 10 --retry-delay 2 --retry-all-errors http://localhost:3000/api/health
      - name: Show logs if it failed
        if: failure()
        run: docker logs app

  publish:
    needs: docker
    if: github.event_name == 'push'
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v7
      - uses: docker/login-action@v4
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      - uses: docker/build-push-action@v7
        with:
          context: .
          push: true
          tags: |
            ghcr.io/${{ github.repository }}:latest
            ghcr.io/${{ github.repository }}:${{ github.sha }}
```

GitHub creates `GITHUB_TOKEN` for each run. You do not need to add any secret.

**3. Push it and open a pull request**

```powershell
git add .github/workflows/ci-cd.yml
git commit -m "ci: add test, build and publish workflow"
git push -u origin chore/ci-cd
```

On the pull request, `test` and `docker` should pass and `publish` should be skipped. After you merge, open the Actions tab: all three should run.

**4. Run the published image.** It appears under Packages on your GitHub profile. If it is private, open the package > Package settings > Change visibility. Making it public lets anyone download it, and GitHub does not let you make it private again. Then anyone can run:

```powershell
docker run --rm -p 3000:3000 ghcr.io/dharanicm-ai/smart-learning:latest
```

Stop your compose version first, since both use port 3000.

**Using Docker Hub instead of GHCR.** Create a Docker Hub access token with read and write permission. On GitHub, go to Settings > Secrets and variables > Actions and add `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN`. Then, in the `publish` job, remove the `registry:` line and change:

```yaml
          username: ${{ secrets.DOCKERHUB_USERNAME }}
          password: ${{ secrets.DOCKERHUB_TOKEN }}
```

```yaml
          tags: |
            ${{ secrets.DOCKERHUB_USERNAME }}/smart-learning:latest
            ${{ secrets.DOCKERHUB_USERNAME }}/smart-learning:${{ github.sha }}
```

Never put a password or token in a file you commit.

## Part E: Protect `main`

Do this after the CI/CD workflow has run once, so GitHub knows the check names.

On GitHub: Settings > Branches > Add a classic branch protection rule. Set the pattern to `main` and turn on:

- Require a pull request before merging, with 1 approval
- Require status checks to pass before merging, then select `test` and `docker`

On a free GitHub plan this works only for public repositories. If yours is private, agree as a team not to push to `main` directly.

## Part F: Showing it in a demo

1. Open a pull request with a deliberately broken test. The check goes red and, with Part E on, merging is blocked.
2. Fix the test and push again. The check goes green.
3. Get it approved and merge it. The `publish` job runs in the Actions tab.
4. On another laptop, run `docker pull ghcr.io/dharanicm-ai/smart-learning:latest`, then the `docker run` command from Part D.

## Common problems

| Problem | Fix |
|---|---|
| `failed to connect to the docker API` | Docker Desktop is not running. Start it and wait. |
| `port is already allocated` | Another program uses port 3000. Stop it, or change the compose port to `"3001:3000"` and open port 3001. |
| `npm ci` fails about the lock file | Run `npm install` and commit `package-lock.json`. |
| `Cannot find module './data/roles.json'` | `.gitignore` must say `/data/`, not `data/`. Fix it and commit `src/data`. |
| `git push` is rejected on your branch | Run `git pull`, fix any conflicts, then push again. |
| `git push` is rejected on `main` | `main` is protected. Push a branch and open a pull request. |
| `publish` fails with `denied` | Check that the `publish` job has `packages: write`. |
