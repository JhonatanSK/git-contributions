# Git Contributions Replicator - Refatorado para Tauri

CLI Node.js para replicar contribuições de um repositório Git **fonte** para um repositório **destino** através de dummy commits, mantendo as **mesmas datas/horas** dos commits originais para atualizar o gráfico de contribuições do GitHub.

## 🎯 Objetivo

Este projeto foi **refatorado** para ser compatível com aplicações **Tauri**, permitindo que você:
- Replique commits corporativos (ou de qualquer repositório) para seu repositório pessoal
- Mantenha as datas/horas originais dos commits (para refletir no gráfico do GitHub)
- Use suas credenciais pessoais (nome/e-mail) nos commits replicados
- Execute de forma **idempotente** (não duplica o que já foi replicado)
- Simule a execução antes de aplicar (modo dry-run)
- **Use o core como biblioteca** em aplicações Tauri/Electron

## 🏗️ Nova Arquitetura

### Core Module (Tauri-ready)
- **`core.ts`**: Função principal `replicate()` sem dependências de `.env` ou `process.exit()`
- **`types.ts`**: Interfaces `RunConfig`, `Hooks` e `Summary` para integração
- **Sem travamentos**: Usa exceções em vez de `process.exit()`
- **Hooks de callback**: Para logs e progresso em tempo real na UI

### CLI (Mantida)
- **`index.ts`**: Interface CLI que usa o core module
- **`env.ts`**: Carregamento de `.env` apenas para CLI
- **Compatibilidade**: Mantém todos os comandos existentes

## 📋 Pré-requisitos

- **Node.js 18+** (ou 20+)
- **Git** instalado e configurado
- Repositórios Git válidos (com pasta `.git`) para origem e destino

## 🚀 Instalação

```bash
# Clone o projeto
git clone <url-do-repositorio>
cd git-contributions

# Instale as dependências
npm install

# Compile o TypeScript
npm run build
```

## ⚙️ Configuração

### Para CLI (modo tradicional)

1. Copie o arquivo `.env.example` para `.env`:

```bash
cp .env.example .env
```

2. Edite o `.env` com suas configurações:

```ini
# Caminhos dos repositórios (devem conter .git)
SOURCE_REPO_PATH=/caminho/para/repositorio-fonte
TARGET_REPO_PATH=/caminho/para/repositorio-destino

# Filtro de commits da origem (e-mails que você quer replicar)
FILTER_AUTHOR_EMAILS=seu.email.corp@empresa.com,outro@empresa.com
# Opcional: nomes para compor filtro
FILTER_AUTHOR_NAMES=Seu Nome Corp,Outro Nome

# Credenciais pessoais para assinar os dummy commits
COMMIT_AUTHOR_NAME=Seu Nome Pessoal
COMMIT_AUTHOR_EMAILS=seu.email@gmail.com,alternativo@gmail.com

# Parâmetros operacionais
MAX_COMMITS=100               # quantos commits recentes examinar
HASH_FILE=hashes.txt          # arquivo de controle (idempotência)
DUMMY_FILE=sample.txt         # arquivo "tocável" no destino
DRY_RUN=false                 # true = apenas simula
LOG_LEVEL=info                # debug|info|warn|error
```

### Para Tauri/Electron (core module)

```typescript
import { replicate } from './core';
import { RunConfig, Hooks } from './types';

const config: RunConfig = {
  sourceRepoPath: '/path/to/source',
  targetRepoPath: '/path/to/target',
  filterAuthorEmails: ['user@company.com'],
  commitAuthorName: 'Your Name',
  commitAuthorEmails: ['your@email.com'],
  maxCommits: 100,
  hashFile: 'hashes.txt',
  dummyFile: 'sample.txt',
  dryRun: false,
  logLevel: 'info'
};

const hooks: Hooks = {
  onLog: (level, message) => {
    console.log(`[${level}] ${message}`);
  },
  onProgress: (current, total) => {
    console.log(`Progress: ${current}/${total}`);
  }
};

const summary = await replicate(config, hooks);
```

## 🎮 Uso

### CLI (modo tradicional)

```bash
# Execução normal
npm run replicate

# Modo dry-run
npm run dry-run

# Modo debug
LOG_LEVEL=debug npm start
```

### Core Module (para integração)

```typescript
// Exemplo de uso em aplicação Tauri
import { replicate } from './dist/core';
import { RunConfig, Hooks } from './dist/types';

async function runReplication(config: RunConfig) {
  const hooks: Hooks = {
    onLog: (level, message) => {
      // Enviar logs para a UI
      sendToUI('log', { level, message });
    },
    onProgress: (current, total) => {
      // Atualizar barra de progresso
      updateProgressBar(current, total);
    }
  };

  try {
    const summary = await replicate(config, hooks);
    return summary;
  } catch (error) {
    console.error('Erro na replicação:', error);
    throw error;
  }
}
```

## 🧪 Testando o Core

```bash
# Compile primeiro
npm run build

# Execute o teste do core
node dist/core-test.js
```

## 🔄 Como Funciona

1. **Validação**: Verifica se os repositórios existem e são válidos
2. **Listagem**: Lista os commits do repositório de origem
3. **Filtragem**: Filtra por e-mails (e nomes, se configurado)
4. **Hash Check**: Para cada commit, gera um hash baseado em `email+data`
5. **Idempotência**: Verifica se o hash já foi replicado (via `HASH_FILE`)
6. **Replicação**: Cria dummy commit com a **mesma data** do original
7. **Registro**: Armazena o hash no `HASH_FILE` para evitar duplicação

## 🏗️ Estrutura do Projeto

```
/src
├── core.ts          # módulo chamável (sem .env, sem process.exit)
├── types.ts         # interfaces para integração
├── env.ts           # apenas para CLI
├── index.ts         # CLI principal
├── filelock.ts      # lock resiliente
├── git.ts           # operações Git
├── hasher.ts        # geração de hashes
├── logger.ts        # sistema de logs
└── core-test.ts     # teste do core isolado
```

## 🚀 Integração com Tauri

### Opção 1 — Sidecar Node
- Empacote o core em um binário Node (usando `pkg` ou `nexe`)
- O backend Rust do Tauri executa esse binário e envia/recebe JSON
- Permite reutilizar 100% do código Node atual

### Opção 2 — Core direto
- O backend Tauri pode importar o core compilado
- Menos isolamento, mas mais direto durante protótipos

## 💾 Persistência no Tauri

Use o plugin oficial `@tauri-apps/plugin-store`:

```typescript
import { Store } from '@tauri-apps/plugin-store';

const store = new Store('config.json');
await store.set('runConfig', config);
await store.save();
```

## ✅ Melhorias Implementadas

- ✅ **Core isolado**: Função `replicate()` sem dependências externas
- ✅ **Sem process.exit()**: Usa exceções para tratamento de erros
- ✅ **Hooks de callback**: Logs e progresso em tempo real
- ✅ **FileLock resiliente**: Remove locks antigos automaticamente
- ✅ **Tipos TypeScript**: Interfaces bem definidas
- ✅ **Compatibilidade**: CLI mantém funcionalidade original
- ✅ **Testável**: Core pode ser testado isoladamente

## 🔧 Scripts Disponíveis

| Script | Descrição |
|--------|-----------|
| `npm run dev` | Executa em modo desenvolvimento (ts-node) |
| `npm run build` | Compila TypeScript para JavaScript |
| `npm start` | Executa o CLI compilado |
| `npm run replicate` | Alias para `npm start` |
| `npm run dry-run` | Executa em modo simulação |
| `npm run lint` | Executa ESLint |
| `npm run typecheck` | Verifica tipos TypeScript |

## 🐛 Troubleshooting

### Erro: "repositório está em estado detached HEAD"

**Solução**: Crie ou mude para uma branch no repositório destino:
```bash
cd /path/to/target-repo
git checkout -b main
```

### Erro: "Lock file já existe"

**Causa**: Execução anterior foi interrompida

**Solução**: O novo FileLock remove automaticamente locks antigos (>30min). Se persistir:
```bash
rm /path/to/target-repo/hashes.txt.lock
```

### Nenhum commit encontrado

**Verificar**:
- Os e-mails em `FILTER_AUTHOR_EMAILS` estão corretos?
- O `MAX_COMMITS` é suficiente?
- Execute com `LOG_LEVEL=debug` para ver detalhes

## ⚠️ Avisos Importantes

- ⚠️ **Não comite o arquivo `.env`** (já está no `.gitignore`)
- ⚠️ Este projeto **modifica** o repositório destino (cria commits)
- ⚠️ Execute primeiro em **dry-run** para validar
- ⚠️ Faça backup do repositório destino antes da primeira execução
- ⚠️ Os commits criados são **irreversíveis** (requerem git reset/revert)

## 🤝 Contribuindo

Contribuições são bem-vindas! Sinta-se à vontade para:
- Reportar bugs
- Sugerir novas funcionalidades
- Enviar pull requests

## 📄 Licença

MIT

## 👤 Autor

Jhonatan da Costa

---

**Dúvidas?** Abra uma issue no repositório!
