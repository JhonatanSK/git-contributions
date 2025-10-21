# Git Contributions Replicator

CLI Node.js para replicar contribuições de um repositório Git **fonte** para um repositório **destino** através de dummy commits, mantendo as **mesmas datas/horas** dos commits originais para atualizar o gráfico de contribuições do GitHub.

## 🎯 Objetivo

Este projeto permite que você:
- Replique commits corporativos (ou de qualquer repositório) para seu repositório pessoal
- Mantenha as datas/horas originais dos commits (para refletir no gráfico do GitHub)
- Use suas credenciais pessoais (nome/e-mail) nos commits replicados
- Execute de forma **idempotente** (não duplica o que já foi replicado)
- Simule a execução antes de aplicar (modo dry-run)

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

### 📝 Explicação dos Campos

| Campo | Obrigatório | Descrição |
|-------|-------------|-----------|
| `SOURCE_REPO_PATH` | ✅ | Caminho completo do repositório de origem |
| `TARGET_REPO_PATH` | ✅ | Caminho completo do repositório de destino |
| `FILTER_AUTHOR_EMAILS` | ✅ | E-mails para filtrar (separados por vírgula). Apenas commits desses autores serão replicados |
| `FILTER_AUTHOR_NAMES` | ❌ | Nomes para filtrar (AND com e-mails, se informado) |
| `COMMIT_AUTHOR_NAME` | ✅ | Seu nome para assinar os commits replicados |
| `COMMIT_AUTHOR_EMAILS` | ✅ | Seus e-mails (o primeiro será usado) |
| `MAX_COMMITS` | ❌ | Quantos commits recentes examinar (padrão: 100) |
| `HASH_FILE` | ❌ | Nome do arquivo de controle (padrão: hashes.txt) |
| `DUMMY_FILE` | ❌ | Nome do arquivo a ser modificado (padrão: sample.txt) |
| `DRY_RUN` | ❌ | Se `true`, apenas simula sem fazer alterações |
| `LOG_LEVEL` | ❌ | Nível de log: debug, info, warn, error |

## 🎮 Uso

### Execução Normal

```bash
npm run replicate
```

Ou diretamente:

```bash
npm start
```

### Modo Dry-Run (Simulação)

Para ver o que seria feito **sem** fazer alterações:

```bash
npm run dry-run
```

Ou:

```bash
node dist/index.js --dry-run
```

### Modo Debug

Para ver logs detalhados:

```bash
LOG_LEVEL=debug npm start
```

## 🔄 Como Funciona

1. **Validação**: Verifica se os repositórios existem e são válidos
2. **Listagem**: Lista os commits do repositório de origem
3. **Filtragem**: Filtra por e-mails (e nomes, se configurado)
4. **Hash Check**: Para cada commit, gera um hash baseado em `email+data`
5. **Idempotência**: Verifica se o hash já foi replicado (via `HASH_FILE`)
6. **Replicação**: Cria dummy commit com a **mesma data** do original
7. **Registro**: Armazena o hash no `HASH_FILE` para evitar duplicação

### Formato do Hash

O hash é gerado como: `SHA1(emailDoAutor|dataISO)`

Exemplo:
```
entrada: jhonatan.corp@empresa.com|2024-10-15T14:30:00-03:00
hash: a94a8fe5ccb19ba61c4c0873d391e987982fbbd3
```

## 📊 Saída Esperada

```
=== Git Contributions Replicator ===
Modo: PRODUÇÃO
Origem: /path/to/source-repo
Destino: /path/to/target-repo

Hashes já replicados: 0
Listando até 100 commits da origem...
Commits encontrados após filtro: 15
Replicando: a1b2c3d (2024-10-15T14:30:00-03:00)
Commit criado: f8e7d6c5b4a3 (2024-10-15T14:30:00-03:00)
...

=== Resumo ===
Total avaliado: 15
Replicados: 15
Ignorados (já existentes): 0
```

## 🛡️ Idempotência

O projeto mantém um arquivo `hashes.txt` (ou o nome configurado) no repositório destino. Este arquivo armazena os hashes dos commits já replicados, garantindo que:

- ✅ Re-executar o script não cria commits duplicados
- ✅ É seguro executar múltiplas vezes
- ✅ Apenas novos commits são replicados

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

**Solução**: Remova manualmente o lock:
```bash
rm /path/to/target-repo/hashes.txt.lock
```

### Nenhum commit encontrado

**Verificar**:
- Os e-mails em `FILTER_AUTHOR_EMAILS` estão corretos?
- O `MAX_COMMITS` é suficiente?
- Execute com `LOG_LEVEL=debug` para ver detalhes

## 📁 Estrutura do Projeto

```
/git-contributions
├── src/
│   ├── index.ts        # Entrypoint do CLI
│   ├── env.ts          # Carregamento e validação do .env
│   ├── git.ts          # Operações Git (listar, criar commits)
│   ├── hasher.ts       # Geração e checagem de hashes
│   ├── filelock.ts     # Lock simples para concorrência
│   └── logger.ts       # Sistema de logs com níveis
├── dist/               # Código compilado (gerado)
├── .env                # Suas configurações (não comitar!)
├── .env.example        # Template de configuração
├── package.json
├── tsconfig.json
└── README.md
```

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
