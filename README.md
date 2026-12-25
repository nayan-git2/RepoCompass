# RepoCompass

RepoCompass helps new open source contributors find an approachable issue, get oriented in a public GitHub repository, and check the local tools they need.

## Run it locally

1. Install Node.js 22.12 or newer.
2. Open a terminal in this folder.
3. Run `npm install`.
4. Run `npm run dev`.
5. Open the local URL printed by Vite, usually `http://localhost:5173`.

Press `Ctrl+C` in the terminal to stop the development server.

## Check the project

- `npm run lint` checks the JavaScript and React source.
- `npm run build` creates the production files in `dist/`.
- `npm run check` runs lint and the production build.
- `npm run preview` serves the production build locally so you can review it before deploying.
- `python -m unittest discover -s tests` checks the downloadable setup script (use `py` in place of `python` on Windows if needed).

The GitHub Actions workflow runs `npm run check`, validates the downloadable Python script and its JSON configuration, and runs the script's standard-library unit tests. It only checks the code; it does not publish or deploy the site. The project does not currently include browser-level tests.

## Production hosting notes

The app is a static Vite build. Run `npm run build` and review it locally with `npm run preview` before choosing a host. A host must serve `index.html` for unknown paths so direct visits and refreshes on `/issue-finder`, `/repo-explainer`, and `/setup-checker` work. Files in `public/` (including the setup script and its JSON config) are copied into `dist/` automatically. No deployment target is configured in this repository.

Issue Finder and Repo Explainer call GitHub's public REST API from the visitor's browser. No API key or AI service is required. GitHub limits unauthenticated requests, so the pages cache results in browser storage and display rate-limit errors when GitHub asks them to wait. Setup Checker reads the public repository's language list, shows matching tool baselines and official download pages, then creates a requirements config for its read-only local script. The script uses a fixed allowlist of version-only commands; downloaded config files cannot select arbitrary executables or arguments.

## Main project files

- `src/config/repositories.js` contains the starter repositories shown by Issue Finder.
- `public/setup-requirements.json` maps GitHub language names to version baselines and official download pages.
- `public/setup_checker.py` is the downloadable local version checker.
