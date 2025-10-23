# 🧩 Projeto Tauri + React + TypeScript + Tailwind + Sidecar Node

Este documento descreve como criar um aplicativo desktop do zero utilizando **Tauri v2** com **React**, **TypeScript**, e **TailwindCSS**, integrado ao seu **core Node.js** (sidecar) e com armazenamento local de configurações.

---

## 🎯 Objetivo

Criar um aplicativo desktop multiplataforma (Windows, macOS, Linux) que:

- Oferece uma **UI em React + Tailwind** para configurar e executar replicações de commits Git;
- Reutiliza o **core Node** já existente via **sidecar** (processo auxiliar);
- Salva/restaura configurações com **`@tauri-apps/plugin-store`** (equivalente a localStorage);
- Exibe logs e progresso em tempo real durante a execução.

---

## ⚙️ Stack do projeto

### 🔧 Backend (Tauri / Rust)
- **Tauri v2**
- **Plugins:**
  - `@tauri-apps/plugin-store` → persistência de configurações
  - `@tauri-apps/plugin-dialog` → seleção de pastas
  - `@tauri-apps/plugin-shell` → comandos locais (opcional)

### 💻 Front-end
- **React 18+**
- **TypeScript**
- **Vite**
- **TailwindCSS** (PostCSS + Autoprefixer)
- (opcional) **Zod** para validação
- (opcional) **shadcn/ui** ou **Radix UI** para componentes estilizados

### ⚙️ Sidecar (core Node)
- Node 18+ ou 20+
- Exporta função `replicate(config)` (ou executável gerado com `pkg`/`nexe`)
- Mantém logs via `stdout` e erros via `stderr`

---

## 🧱 Estrutura de pastas

```
/my-tauri-app
  ├─ src/                         # Frontend React+TS
  │   ├─ components/
  │   ├─ store/                   # wrapper para plugin-store
  │   ├─ services/                # camada IPC (invoke)
  │   ├─ types/
  │   ├─ styles/
  │   └─ App.tsx / main.tsx
  ├─ src-tauri/                   # Backend Rust
  │   ├─ src/main.rs              # registra plugins e comandos
  │   ├─ tauri.conf.json          # sidecar e permissões
  │   └─ Cargo.toml
  ├─ sidecar/                     # Core Node (ou mock)
  │   ├─ package.json
  │   ├─ index.js
  │   └─ dist/ (binário opcional)
  ├─ tailwind.config.cjs
  ├─ postcss.config.cjs
  ├─ tsconfig.json
  ├─ vite.config.ts
  ├─ index.html
  └─ package.json
```

---

## 🎨 Configuração do Tailwind

```bash
npm install -D tailwindcss postcss autoprefixer
npx tailwindcss init -p
```

**tailwind.config.cjs**
```js
module.exports = {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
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

Importar em `src/main.tsx`:
```ts
import "./styles/index.css";
```

---

## 🧩 Tipos e contrato de integração

### RunConfig (UI → sidecar)
```ts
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
```

### ReplicateSummary (sidecar → UI)
```ts
export type ReplicateSummary = {
  total: number;
  replicated: number;
  skipped: number;
  hashesReplicated: string[];
};
```

---

## 💾 Persistência de configurações

Utilize `@tauri-apps/plugin-store` para salvar/restaurar dados do usuário:

```ts
import { Store } from "@tauri-apps/plugin-store";
const store = new Store("config.json");
await store.set("runConfig", config);
await store.save();
const cfg = await store.get<RunConfig>("runConfig");
```

**Regras:**
- Carregar `runConfig` automaticamente ao iniciar o app.
- Se não houver, usar defaults.
- Salvar automaticamente após clique em **Salvar** ou **Executar**.

---

## 🧠 UI principal (React + Tailwind)

### Componentes
- **Formulário de configuração**  
  - Inputs para caminhos de repositórios, e-mails, nomes.  
  - Switches para `dryRun`, `autoPush`.  
  - Campos numéricos (`maxCommits`).  
  - Botões: **Dry-run**, **Executar**, **Salvar como padrão**.

- **Console de logs**  
  - Área scrollável que exibe mensagens (`[INFO]`, `[ERROR]`, etc.).  
  - Progresso visual (`current/total`).

- **Resumo final**  
  - Mostra `total`, `replicados`, `ignorados`, e hashes.

---

## ⚙️ Integração com o backend (IPC)

### invoke → backend Rust
```ts
import { invoke } from "@tauri-apps/api/core";

const result = await invoke<ReplicateSummary>("run_replicator", { config });
```

### Backend Rust (com sidecar)
```rust
#[tauri::command]
async fn run_replicator(config: RunConfig) -> Result<ReplicateSummary, String> {
    // serializa config -> arquivo temporário ou stdin
    // spawn sidecar "replicator"
    // ler stdout/stderr e emitir logs via app.emit("log", { level, msg })
    // aguardar término e retornar resumo
}
```

### Sidecar (Node)
Recebe JSON do config e executa o core (ou mock):
```js
import { replicate } from "./core.js";

(async () => {
  const config = JSON.parse(process.argv[2]);
  const result = await replicate(config);
  console.log(JSON.stringify(result));
})();
```

---

## 🧩 Scripts

```json
{
  "scripts": {
    "dev": "tauri dev",
    "build": "tauri build",
    "lint": "eslint .",
    "typecheck": "tsc --noEmit",
    "mock:run": "node sidecar/index.js"
  }
}
```

---

## 🧭 Fluxo do projeto

1. **Frontend (React)** carrega `RunConfig` salvo no store.
2. Usuário preenche campos e clica **Executar**.
3. Front envia config via `invoke('run_replicator', { config })`.
4. Backend (Rust) executa **sidecar Node** com esse config.
5. Sidecar processa commits (ou simula) e envia logs para `stdout`.
6. Backend intercepta logs e repassa via `app.emit("logs", {...})`.
7. Front exibe logs e progresso em tempo real.
8. Ao término, UI mostra resumo (`replicated`, `skipped`, etc.).
9. Configuração é salva automaticamente.

---

## 👤 Jornada do usuário

1. **Primeiro uso**:  
   - App abre → carrega defaults.  
   - Usuário seleciona repositórios e e-mails.  
   - Clica “Salvar como padrão”.

2. **Execução**:  
   - Usuário escolhe **Dry-run** (simula) ou **Executar real**.  
   - Logs aparecem em tempo real.  
   - Ao fim, vê o resumo da execução.

3. **Sessões futuras**:  
   - Configuração é carregada automaticamente.  
   - Usuário normalmente só precisa clicar **Executar**.

---

## ✅ Critérios de aceite

- [x] UI React+Tailwind+TS funcionando.
- [x] Configurações persistentes com plugin-store.
- [x] Invoke → backend → sidecar → logs → UI em tempo real.
- [x] Dry-run não altera nada.
- [x] Fluxo Git idêntico ao terminal.

---

## 🚀 Conclusão

Este projeto Tauri integra seu **core Node** a uma UI moderna em React+Tailwind, permitindo replicar commits Git de forma visual e persistente.  
Ele combina a leveza do Tauri com a familiaridade do seu stack front-end, mantendo o mesmo fluxo Git usado via terminal.
