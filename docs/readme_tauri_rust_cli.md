# 🦀 Tauri + React + TypeScript + Tailwind — Backend em **Rust** usando **Git CLI**

Este README guia a criação de uma PoC desktop **Tauri v2** com **React + TS + Tailwind**, cujo backend em **Rust** executa **Git via CLI** (sem sidecar Node). Inclui persistência de configurações, logs/progresso em tempo real e um passo‑a‑passo para integrar o front. Ao final, há um apêndice com **instruções para migrar o front** (se você usava sidecar) para conectar diretamente ao Rust.

---

## 🎯 Objetivo

- Replicar contribuições entre repositórios **locais** (dummy commits) usando as **mesmas datas** dos commits de origem;
- Backend em **Rust** chamando **Git CLI** (`git log`, `git add`, `git commit`, etc.) com `GIT_AUTHOR_DATE` e `GIT_COMMITTER_DATE`;
- UI em **React + TypeScript + Tailwind**;
- **Store local** para lembrar as configs do usuário;
- **Sem `.env`**: tudo vem da UI (objeto `RunConfig`).

---

## 🧱 Estrutura sugerida

```
/my-tauri-app
  ├─ src/                         # Frontend (React + TS + Tailwind)
  │   ├─ components/
  │   ├─ services/                # camada de IPC (invoke + event listeners)
  │   ├─ store/                   # wrapper para @tauri-apps/plugin-store
  │   ├─ types/
  │   └─ main.tsx / App.tsx
  ├─ src-tauri/
  │   ├─ src/
  │   │   ├─ main.rs              # registra plugins e comandos
  │   │   ├─ commands.rs          # run_replicator + helpers
  │   │   ├─ git_cli.rs           # funções Git via tokio::process::Command
  │   │   ├─ file_lock.rs         # lock de arquivo (fs2)
  │   │   └─ types.rs             # RunConfig, CommitInfo, Summary
  │   ├─ tauri.conf.json
  │   └─ Cargo.toml
  ├─ tailwind.config.cjs
  ├─ postcss.config.cjs
  ├─ tsconfig.json
  ├─ vite.config.ts
  ├─ index.html
  └─ package.json
```

---

## ⚙️ Dependências

### Front (React + TS + Tailwind)
```bash
npm i react react-dom
npm i -D typescript vite @types/react @types/react-dom
npm i -D tailwindcss postcss autoprefixer
npx tailwindcss init -p
npm i @tauri-apps/api @tauri-apps/plugin-store @tauri-apps/plugin-dialog
# (opcional) zod para validar config
npm i zod
```

**tailwind.config.cjs**
```js
module.exports = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: { extend: {} },
  plugins: [],
};
```

**src/styles/index.css**
```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

### Backend (Rust / Cargo.toml)
```toml
[dependencies]
tauri = { version = "2", features = ["macros"] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"
anyhow = "1"
thiserror = "1"
fs2 = "0.4"                          # file locks multiplataforma
tokio = { version = "1", features = ["process", "macros", "rt-multi-thread", "fs", "io-util"] }
sha1_smol = "1.0"                    # SHA-1 p/ idempotência
```

> Se precisar ler/emitir eventos com frequência, considere também `tracing` + `tracing-subscriber`.

---

## 🧩 Tipos (Rust)

**`src-tauri/src/types.rs`**
```rust
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct RunConfig {
  pub source_repo_path: String,
  pub target_repo_path: String,
  pub filter_author_emails: Vec<String>,
  pub filter_author_names: Option<Vec<String>>,
  pub commit_author_name: String,
  pub commit_author_emails: Vec<String>,
  pub max_commits: u32,
  pub hash_file: String,
  pub dummy_file: String,
  pub dry_run: bool,
  pub log_level: String,
  pub auto_push: Option<bool>,
}

#[derive(Serialize)]
pub struct ReplicateSummary {
  pub total: u32,
  pub replicated: u32,
  pub skipped: u32,
  pub hashes_replicated: Vec<String>,
}

#[derive(Clone)]
pub struct CommitInfo {
  pub hash: String,
  pub author_email: String,
  pub author_name: String,
  pub author_date: String,
}
```

---

## 🔧 Git via CLI (assíncrono)

**`src-tauri/src/git_cli.rs`**
```rust
use anyhow::{Context, Result};
use tokio::process::Command;
use crate::types::{RunConfig, CommitInfo};

pub async fn validate_repo(path: &str) -> Result<String> {
  let out = Command::new("git")
      .args(["-C", path, "rev-parse", "--abbrev-ref", "HEAD"])
      .output().await
      .context("falha ao rodar git rev-parse")?;
  if !out.status.success() {
    anyhow::bail!("{}", String::from_utf8_lossy(&out.stderr));
  }
  let branch = String::from_utf8_lossy(&out.stdout).trim().to_string();
  if branch == "HEAD" {
    anyhow::bail!("repositório em detached HEAD");
  }
  Ok(branch)
}

pub async fn list_commits(cfg: &RunConfig) -> Result<Vec<CommitInfo>> {
  let out = Command::new("git")
      .args(["-C", &cfg.source_repo_path, "log", "--pretty=format:%H|%ae|%an|%aI", "-n", &cfg.max_commits.to_string()])
      .output().await
      .context("falha em git log")?;
  if !out.status.success() {
      anyhow::bail!("{}", String::from_utf8_lossy(&out.stderr));
  }
  let s = String::from_utf8_lossy(&out.stdout);
  let mut v = Vec::new();
  for line in s.lines().filter(|l| !l.trim().is_empty()) {
    let mut it = line.split('|');
    if let (Some(h), Some(ae), Some(an), Some(ad)) = (it.next(), it.next(), it.next(), it.next()) {
      let email_ok = cfg.filter_author_emails.iter().any(|e| e.eq_ignore_ascii_case(ae));
      if !email_ok { continue; }
      if let Some(names) = &cfg.filter_author_names {
        if !names.iter().any(|n| n.eq_ignore_ascii_case(an)) {
          continue;
        }
      }
      v.push(CommitInfo {
        hash: h.into(), author_email: ae.into(), author_name: an.into(), author_date: ad.into(),
      });
    }
  }
  Ok(v)
}

pub async fn git_add(repo_path: &str, files: &[&str]) -> Result<()> {
  let status = Command::new("git").args([&["-C", repo_path, "add"][..], files].concat()).status().await?;
  if !status.success() { anyhow::bail!("git add falhou"); }
  Ok(())
}

pub async fn git_commit_with_date(repo_path: &str, message: &str, author_name: &str, author_email: &str, iso_date: &str) -> Result<()> {
  let mut cmd = Command::new("git");
  cmd.args(["-C", repo_path, "-c", &format!("user.name={author_name}"), "-c", &format!("user.email={author_email}"), "commit", "-m", message]);
  cmd.env("GIT_AUTHOR_DATE", iso_date);
  cmd.env("GIT_COMMITTER_DATE", iso_date);
  let status = cmd.status().await?;
  if !status.success() { anyhow::bail!("git commit falhou"); }
  Ok(())
}
```

---

## 🔒 Lock e idempotência

**`src-tauri/src/file_lock.rs`**
```rust
use anyhow::Result;
use fs2::FileExt;
use std::fs::{OpenOptions, File};
use std::path::Path;

pub struct FileLock { file: File }
impl FileLock {
  pub fn acquire(lock_path: &Path) -> Result<Self> {
    let file = OpenOptions::new().create(true).read(true).write(true).open(lock_path)?;
    file.try_lock_exclusive()?;
    Ok(Self { file })
  }
}
```

**Helpers para `hashes.txt` (em `commands.rs` ou módulo próprio):**
```rust
use anyhow::Result;
use std::fs::{OpenOptions, read_to_string};
use std::io::Write;
use std::collections::HashSet;
use std::path::Path;

pub fn read_hashes(path: &Path) -> Result<HashSet<String>> {
  if !path.exists() { return Ok(HashSet::new()); }
  Ok(read_to_string(path)?
    .lines()
    .map(|l| l.trim().to_string())
    .filter(|l| !l.is_empty())
    .collect())
}

pub fn append_line(path: &Path, line: &str) -> Result<()> {
  let mut f = OpenOptions::new().create(true).append(true).open(path)?;
  writeln!(f, "{line}")?;
  Ok(())
}
```

---

## 🧠 Comando Tauri (orquestração)

**`src-tauri/src/commands.rs`**
```rust
use tauri::AppHandle;
use anyhow::Result;
use sha1_smol::Sha1;
use std::path::PathBuf;
use crate::types::{RunConfig, ReplicateSummary};
use crate::git_cli::{validate_repo, list_commits, git_add, git_commit_with_date};
use crate::file_lock::FileLock;
use crate::commands_helpers::{read_hashes, append_line}; // suponha este módulo

#[tauri::command]
pub async fn run_replicator(app: AppHandle, config: RunConfig) -> Result<ReplicateSummary, String> {
  let emit = |level: &str, message: String| {
    let _ = app.emit_all("logs", serde_json::json!({ "level": level, "message": message }));
  };

  if config.commit_author_emails.is_empty() {
    return Err("commit_author_emails vazio".into());
  }
  let author_email = &config.commit_author_emails[0];

  // valida repositórios
  validate_repo(&config.source_repo_path).await.map_err(|e| e.to_string())?;
  validate_repo(&config.target_repo_path).await.map_err(|e| e.to_string())?;

  // paths
  let hashes_path = PathBuf::from(&config.target_repo_path).join(&config.hash_file);
  let dummy_path  = PathBuf::from(&config.target_repo_path).join(&config.dummy_file);
  let lock_path   = hashes_path.with_extension("lock");

  // lock
  let _lock = FileLock::acquire(&lock_path).map_err(|e| format!("lock indisponível: {e}"))?;

  // hashes existentes
  let mut existing = read_hashes(&hashes_path).map_err(|e| e.to_string())?;
  emit("info".into(), format!("Hashes já replicados: {}", existing.len()));

  // commits filtrados
  let commits = list_commits(&config).await.map_err(|e| e.to_string())?;
  emit("info".into(), format!("Commits após filtro: {}", commits.len()));
  if commits.is_empty() {
    return Ok(ReplicateSummary{ total:0, replicated:0, skipped:0, hashes_replicated: vec![] });
  }

  let mut replicated = 0usize;
  let mut skipped = 0usize;
  let mut hashes_replicated = Vec::new();

  for (i, c) in commits.iter().enumerate() {
    let rep_hash = Sha1::from(format!("{}|{}", c.author_email, c.author_date)).hexdigest();

    app.emit_all("progress", serde_json::json!({ "current": i+1, "total": commits.len() })).ok();

    if existing.contains(&rep_hash) {
      emit("debug", format!("Pulando já replicado: {rep_hash}"));
      skipped += 1;
      continue;
    }

    emit("info", format!("Replicando {} ({})", &c.hash[..7], c.author_date));

    if !config.dry_run {
      // tocar arquivos
      append_line(&dummy_path, &format!("Replicated: {rep_hash}")).map_err(|e| e.to_string())?;
      append_line(&hashes_path, &rep_hash).map_err(|e| e.to_string())?;

      // git add + commit
      git_add(&config.target_repo_path, &[&config.dummy_file, &config.hash_file]).await.map_err(|e| e.to_string())?;

      let msg = format!("Dummy commit replicado: {rep_hash}");
      git_commit_with_date(
        &config.target_repo_path,
        &msg,
        &config.commit_author_name,
        author_email,
        &c.author_date
      ).await.map_err(|e| e.to_string())?;

      existing.insert(rep_hash.clone());
      hashes_replicated.push(rep_hash);
    } else {
      emit("info", "[DRY-RUN] — sem alterações".to_string());
    }

    replicated += 1;
  }

  Ok(ReplicateSummary {
    total: commits.len() as u32,
    replicated: replicated as u32,
    skipped: skipped as u32,
    hashes_replicated,
  })
}
```

**`src-tauri/src/main.rs`**
```rust
mod types;
mod git_cli;
mod file_lock;
mod commands_helpers;
mod commands;

use tauri::Manager;

fn main() {
  tauri::Builder::default()
    .plugin(tauri_plugin_store::Builder::default().build())
    .plugin(tauri_plugin_dialog::init())
    .invoke_handler(tauri::generate_handler![commands::run_replicator])
    .run(tauri::generate_context!())
    .expect("error while running tauri app");
}
```

---

## 🧩 Front-end (React)

### Tipos (TS)
```ts
// src/types/run.ts
export type RunConfig = {
  sourceRepoPath: string;
  targetRepoPath: string;
  filterAuthorEmails: string[];
  filterAuthorNames?: string[];
  commitAuthorName: string;
  commitAuthorEmails: string[];
  maxCommits: number;
  hashFile: string;
  dummyFile: string;
  dryRun: boolean;
  logLevel: 'debug'|'info'|'warn'|'error';
  autoPush?: boolean;
};

export type ReplicateSummary = {
  total: number;
  replicated: number;
  skipped: number;
  hashes_replicated: string[];
};
```

### Store de configurações
```ts
// src/store/configStore.ts
import { Store } from "@tauri-apps/plugin-store";
import type { RunConfig } from "../types/run";

const store = new Store("config.json");

export async function loadConfig(): Promise<RunConfig> {
  const cfg = await store.get<RunConfig>("runConfig");
  return cfg ?? {
    sourceRepoPath: "", targetRepoPath: "",
    filterAuthorEmails: [], filterAuthorNames: [],
    commitAuthorName: "", commitAuthorEmails: [],
    maxCommits: 100, hashFile: "hashes.txt", dummyFile: "sample.txt",
    dryRun: false, logLevel: "info", autoPush: false,
  };
}

export async function saveConfig(cfg: RunConfig) {
  await store.set("runConfig", cfg);
  await store.save();
}
```

### Chamar o comando e ouvir eventos
```ts
// src/services/replicator.ts
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { RunConfig, ReplicateSummary } from "../types/run";

export async function runReplicator(cfg: RunConfig, onLog: (l:string,m:string)=>void, onProgress:(c:number,t:number)=>void) {
  const unlistenLog = await listen("logs", (e) => {
    const { level, message } = e.payload as any;
    onLog(level, message);
  });
  const unlistenProgress = await listen("progress", (e) => {
    const { current, total } = e.payload as any;
    onProgress(current, total);
  });

  try {
    const summary = await invoke<ReplicateSummary>("run_replicator", { config: cfg });
    return summary;
  } finally {
    unlistenLog();
    unlistenProgress();
  }
}
```

---

## 🔐 Permissões (tauri.conf.json)

- **Remova** allowlist/shell se não usar sidecar.  
- **Mantenha** plugins que você utiliza (store, dialog).

Exemplo mínimo (trecho relevante):
```json
{
  "tauri": {
    "bundle": { "identifier": "com.gitreplicator.desktop" },
    "allowlist": {
      "fs": { "all": false },
      "shell": { "all": false }
    }
  }
}
```

> O backend chama Git via `tokio::process::Command` diretamente; não é o `shell` do front.

---

## 🧪 Testes de sanidade

1. `git` está no `PATH`?
2. Repositórios têm `.git` e **não** estão em **detached HEAD**?
3. Datas ISO (`%aI`) do `git log` são repassadas intactas para `GIT_*_DATE`?
4. Commit aparece no repositório destino? (ver `git log`/`git show`)
5. Dry‑run não altera arquivos, apenas logs?
6. `hashes.txt` impede duplicatas em execuções futuras?

---

## 🚀 Scripts (package.json)

```json
{
  "scripts": {
    "dev": "tauri dev",
    "build": "tauri build",
    "typecheck": "tsc --noEmit"
  }
}
```

---

## 🧭 Jornada do usuário

1. **Abrir o app** → carrega últimas configs do store.
2. **Selecionar repositórios** (diálogo de pasta), e-mails e nome.
3. **Dry‑run** (opcional) → ver plano no console de logs.
4. **Executar** → ver progresso em tempo real.
5. **Resumo** → total/replicados/ignorados + hashes.
6. **Fechar e reabrir** → configurações restauradas automaticamente.

---

# 📎 Apêndice — Migrando o Front de **Sidecar** para **Rust direto**

Se você tinha um front pensado para sidecar (Node) e agora quer apontar para o **backend Rust**:

1) **Remover sidecar do `tauri.conf.json`**  
   - Exclua entradas de `sidecar` ou `externalBin`.  
   - Ajuste `allowlist.shell` para `false` se não usar mais.

2) **Manter a mesma API pública** no front  
   - Continue usando `invoke<ReplicateSummary>("run_replicator", { config })`.  
   - Nenhuma mudança nos tipos TS (`RunConfig`, `ReplicateSummary`).

3) **Eventos de log/progresso**  
   - Se você já ouvia `logs` e `progress`, **nada muda**.  
   - O backend Rust agora emite esses eventos (não o sidecar).

4) **Storage**  
   - Continua igual com `@tauri-apps/plugin-store`.

5) **Validação**  
   - Se antes validava config no front (Zod), mantenha.  
   - Backend Rust também valida e retorna `Err(String)` amigável.

6) **Build & distribuição**  
   - Binários menores (sem Node).  
   - Code signing/notarização seguem as práticas de Tauri.

Pronto: o front permanece quase inalterado, apenas o **destino do invoke** é o comando Rust, e você **remove o sidecar** da configuração.

---

**Conclusão**: esta base te deixa com um app leve e rápido, 100% offline (exceto push), reusando seu fluxo conceptual com Git e preparado para escalar. Bons commits! 🚀
