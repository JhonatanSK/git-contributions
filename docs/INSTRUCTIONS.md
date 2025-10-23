# Refatoração para compatibilidade com Tauri

Este documento descreve as adaptações necessárias para que o seu projeto Node.js de replicação de commits funcione corretamente dentro de um aplicativo **Tauri**, sem depender de variáveis de ambiente (`.env`) e sem encerramentos forçados do processo (`process.exit`).

---

## 🎯 Objetivo

Transformar o atual backend em uma **biblioteca chamável** (core module) capaz de ser usada tanto via **CLI** quanto pela interface desktop (Tauri), preservando o fluxo de replicação de commits Git.

---

## ✅ Itens principais da refatoração

### 1. Separar o core da CLI

O arquivo atual `index.ts` faz a orquestração e execução.  
Crie um módulo separado chamado `core.ts` com uma função principal:

```ts
async function replicate(config: RunConfig, hooks?: Hooks): Promise<Summary>
```

Essa função conterá toda a lógica principal do processo, mas **não chamará `process.exit()` nem lerá `.env` diretamente**.

A CLI (`index.ts`) continuará existindo, mas apenas chamará o `replicate()` passando a configuração carregada do `.env`.

---

### 2. Remover dependência do `.env`

O arquivo `env.ts` permanecerá apenas no contexto **CLI**.  
Para o Tauri, os dados serão fornecidos por meio de um **objeto `RunConfig`** vindo da interface (UI).

**Modelo sugerido:**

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
};
```

---

### 3. Substituir `process.exit()` por exceções

Evite usar `process.exit()` dentro de funções auxiliares.  
Em vez disso, use:

```ts
throw new Error('Mensagem de erro')
```

Isso garante que o Tauri possa capturar os erros e exibi-los na interface, sem travar o processo principal.

Funções afetadas:
- `validateRepository()`  
- `env.ts` (validação de campos)  
- Qualquer outro ponto com `process.exit()`

---

### 4. Logging com callback (UI-ready)

Em vez de usar um logger global com `console.log`, modifique o `replicate()` para aceitar um **hook de logs**:

```ts
type Hooks = {
  onLog?: (level: 'debug'|'info'|'warn'|'error', message: string) => void;
  onProgress?: (current: number, total: number) => void;
};
```

Dentro da função `replicate`, chame:

```ts
hooks?.onLog?.('info', 'Mensagem de log')
hooks?.onProgress?.(atual, total)
```

Assim, o Tauri pode exibir logs e progresso em tempo real na interface.

---

### 5. Evitar travamentos com `execSync`

Atualmente, os comandos Git são executados com `execSync`, que bloqueia a thread.  
No Tauri, isso pode congelar a UI.  
Substitua gradualmente por `spawn` (modo assíncrono) e processe a saída linha a linha.

Exemplo simplificado:

```ts
import { spawn } from 'child_process';

const git = spawn('git', ['-C', repoPath, 'log', '--pretty=format:%H|%ae|%an|%aI']);

git.stdout.on('data', (data) => {
  hooks?.onLog?.('debug', data.toString());
});
```

---

### 6. FileLock mais resiliente

Melhorias recomendadas:
- Criar lock com `fs.open` + `O_EXCL` (evita race conditions);
- Remover lock automaticamente se for mais antigo que X minutos;
- Retornar erro em vez de encerrar o processo.

---

### 7. Estrutura final sugerida

```
/src
  ├── core.ts          # módulo chamável (sem .env, sem process.exit)
  ├── env.ts           # apenas para CLI
  ├── index.ts         # CLI principal
  ├── filelock.ts
  ├── git.ts
  ├── hasher.ts
  ├── logger.ts
  ├── types.ts
```

---

## ⚙️ Integração com Tauri

### Opção 1 — Usar Sidecar Node

- Empacote o core em um binário Node (usando `pkg` ou `nexe`);
- O backend Rust do Tauri executa esse binário e envia/recebe JSON com as configs e logs;
- Permite reutilizar 100% do seu código Node atual.

### Opção 2 — Reusar o core diretamente

- O backend Tauri pode importar o core e chamar `replicate()` se o projeto for compilado com Node embutido;
- Menos isolamento, mas mais direto durante o protótipo (PoC).

---

## 💾 Persistência de configurações no Tauri

Use o plugin oficial `@tauri-apps/plugin-store`:

```ts
import { Store } from '@tauri-apps/plugin-store';

const store = new Store('config.json');
await store.set('runConfig', config);
await store.save();
```

Assim o app salva/restaura os dados entre execuções (equivalente ao localStorage).

---

## 🚀 Fluxo no Tauri

1. Usuário abre o app → configurações são carregadas do store.  
2. Ele revisa os campos e clica em **Executar**.  
3. O frontend envia o `RunConfig` para o backend Rust.  
4. O backend chama o **sidecar Node** executando `replicate(config)`.  
5. O frontend recebe logs e progresso em tempo real.  
6. Ao final, exibe o resumo (`replicated`, `skipped`, etc).

---

## ✅ Compatibilidade Git

Sim, o processo Git funcionará normalmente no Tauri, pois:
- O backend (Rust ou sidecar Node) executa o Git via **linha de comando** (`git -C ...`);
- As variáveis `GIT_AUTHOR_DATE` e `GIT_COMMITTER_DATE` continuarão sendo aplicadas corretamente;
- Nenhum comportamento de commit ou log será alterado.

Portanto, o fluxo de replicação permanecerá **idêntico ao executado via terminal**.

---

## 🧠 Próximos passos

1. Criar os arquivos `core.ts` e `types.ts` conforme modelo.  
2. Adaptar funções que usam `process.exit()` para lançar exceções.  
3. Implementar hooks de log e progresso.  
4. Testar o core isoladamente (`node dist/core-test.js`).  
5. Integrar o core ao app Tauri via sidecar.  

---

## 🧩 Benefícios da refatoração

- Reuso total da lógica no app desktop e no CLI.  
- Código mais testável e modular.  
- Nenhum travamento de processo.  
- Integração direta com UI e feedback em tempo real.  
- Pronto para empacotamento com Tauri ou Electron.

---

> 💡 **Dica:** mantenha o comportamento de Git idêntico, testando o mesmo comando manualmente no terminal (`git -C "path" ...`) para validar compatibilidade.  
> Como o app executa via CMD nativo, não há risco de quebra no fluxo Git.
