# TapWeb Builder

TapWeb Builder is a local-first desktop development workspace for opening, running, previewing, editing, and versioning software projects from one application.

## Current release

**Developer Preview 0.3.0**

### Working features

- Open local JavaScript and TypeScript projects
- Detect common frameworks and package managers
- Install dependencies and run package scripts
- Capture development-server output
- Detect or manually enter a preview URL
- Display the running application inside Builder
- Browse project files
- Edit text files with Monaco Editor
- Save changes directly to the selected project
- View Git branch, changed files, and diffs
- Commit, pull, push, and create restore-point commits

## Requirements

- Windows 10 or 11
- Node.js 20 or newer
- npm
- Git for Git features

## Install

```powershell
npm install
npm run dev
```

The repository includes an `.npmrc` that uses the public npm registry.

## Commands

```powershell
npm run dev        # Start Vite, TypeScript watch mode, and Electron
npm run typecheck  # Check renderer and Electron TypeScript
npm run build      # Create production renderer and main-process builds
npm start          # Start an already-built version
```

## GitHub setup

Create an empty GitHub repository named `TapWebBuilder`, then run from this folder:

```powershell
git init
git add .
git commit -m "Initial TapWeb Builder Developer Preview"
git branch -M main
git remote add origin https://github.com/YOUR-GITHUB-NAME/TapWebBuilder.git
git push -u origin main
```

Do not add a README, `.gitignore`, or license while creating the empty GitHub repository because they are already included here.

## Project status

TapWeb Builder is an early developer preview. The next milestone adds stronger Git controls, workspace layout improvements, and the foundation for Atlas AI-assisted changes.


## Developer Preview 0.3.0

This release introduces the compact Workspace dashboard, pinned projects, and a cleaner project-launch experience.
