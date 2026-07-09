# Graph Report - music-library  (2026-07-10)

## Corpus Check
- 18 files · ~9,281 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 141 nodes · 125 edges · 22 communities (14 shown, 8 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 1 edges (avg confidence: 0.5)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `3ef7dc99`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Graphify Usage Rules
- Graphify Workflow & Skill
- graphify.md
- graphify.md
- Graphify Usage Rules
- Graphify Workflow
- compilerOptions
- compilerOptions
- package.json
- devDependencies
- .oxlintrc.json
- scripts
- App.tsx
- React + TypeScript + Vite
- tsconfig.json
- package.json
- download_file
- server.js
- server.js
- devDependencies

## God Nodes (most connected - your core abstractions)
1. `compilerOptions` - 18 edges
2. `compilerOptions` - 15 edges
3. `scripts` - 5 edges
4. `download_file()` - 5 edges
5. `separate_audio()` - 5 edges
6. `🛠️ Running Locally (Without Docker)` - 5 edges
7. `analyze_audio()` - 4 edges
8. `Apple Music Clone - Lossless Player & AI Karaoke (Self-Hosted)` - 4 edges
9. `rules` - 3 edges
10. `React + TypeScript + Vite` - 3 edges

## Surprising Connections (you probably didn't know these)
- None detected - all connections are within the same source files.

## Import Cycles
- None detected.

## Communities (22 total, 8 thin omitted)

### Community 7 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowArbitraryExtensions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection (+11 more)

### Community 8 - "compilerOptions"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 9 - "package.json"
Cohesion: 0.15
Nodes (12): dependencies, react, react-dom, name, private, scripts, build, dev (+4 more)

### Community 10 - "devDependencies"
Cohesion: 0.22
Nodes (8): 1. User & Library Microservice, 2. Scraper & Streaming Microservice, 3. AI Audio Microservice, 4. Frontend Web App, Apple Music Clone - Lossless Player & AI Karaoke (Self-Hosted), 🚀 Getting Started with Docker (Recommended), 📖 Key Features & Implementation Details, 🛠️ Running Locally (Without Docker)

### Community 11 - ".oxlintrc.json"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 12 - "scripts"
Cohesion: 0.14
Nodes (13): dependencies, bcryptjs, cors, express, jsonwebtoken, sqlite3, description, main (+5 more)

### Community 13 - "App.tsx"
Cohesion: 0.33
Nodes (5): App(), DEFAULT_TRACKS, formatTime(), SavedTrack, Track

### Community 14 - "React + TypeScript + Vite"
Cohesion: 0.50
Nodes (3): Expanding the Oxlint configuration, React Compiler, React + TypeScript + Vite

### Community 17 - "package.json"
Cohesion: 0.18
Nodes (10): dependencies, cors, express, description, main, name, scripts, start (+2 more)

### Community 18 - "download_file"
Cohesion: 0.33
Nodes (8): Path, analyze_audio(), download_file(), Analyzes audio tempo (BPM) and beat positions.     Accepts either an uploaded fi, Utility to download a file from a URL to a local destination., Separates an audio track into Vocal and Instrumental stems.     Accepts either a, separate_audio(), UploadFile

### Community 19 - "server.js"
Cohesion: 0.29
Nodes (4): app, db, dbPath, __dirname

### Community 21 - "devDependencies"
Cohesion: 0.25
Nodes (8): devDependencies, oxlint, @types/node, @types/react, @types/react-dom, typescript, vite, @vitejs/plugin-react

## Knowledge Gaps
- **97 isolated node(s):** `$schema`, `plugins`, `react/rules-of-hooks`, `react/only-export-components`, `name` (+92 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `devDependencies` connect `devDependencies` to `package.json`?**
  _High betweenness centrality (0.012) - this node is a cross-community bridge._
- **What connects `$schema`, `plugins`, `react/rules-of-hooks` to the rest of the system?**
  _100 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `compilerOptions` be split into smaller, more focused modules?**
  _Cohesion score 0.1 - nodes in this community are weakly interconnected._
- **Should `compilerOptions` be split into smaller, more focused modules?**
  _Cohesion score 0.11764705882352941 - nodes in this community are weakly interconnected._
- **Should `scripts` be split into smaller, more focused modules?**
  _Cohesion score 0.14285714285714285 - nodes in this community are weakly interconnected._