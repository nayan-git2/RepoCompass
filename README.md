# RepoCompass

RepoCompass helps new open source contributors find an approachable issue, get oriented in a public GitHub repository, and check the local tools they need.

Issue Finder and Repo Explainer call GitHub's public REST API from the visitor's browser. No API key or AI service is required. GitHub limits unauthenticated requests, so the pages cache results in browser storage and display rate-limit errors when GitHub asks them to wait. Setup Checker reads the public repository's language list, shows matching tool baselines and official download pages, then creates a requirements config for its read-only local script. The script uses a fixed allowlist of version-only commands; downloaded config files cannot select arbitrary executables or arguments.
