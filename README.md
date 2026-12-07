# AgendaPro — SaaS de agendamento multi-tenant

![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-better--sqlite3-003B57?style=for-the-badge&logo=sqlite&logoColor=white)
![Vitest](https://img.shields.io/badge/Testes-Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-pronto-2496ED?style=for-the-badge&logo=docker&logoColor=white)

Plataforma de agendamento para negócios com hora marcada (clínicas, estúdios, salões, consultórios): cada empresa (tenant) gerencia seus profissionais, serviços e clientes, com **detecção de conflito de horário**, **horários de funcionamento**, **cancelamento com antecedência mínima** e **fila de notificações com retry**.

## Funcionalidades

- **Multi-tenant de verdade**: todo dado é escopado por `empresa_id`; uma empresa nunca enxerga nem usa recursos de outra (testado).
- **Autenticação própria**: senhas com hash **scrypt** (salt aleatório, comparação em tempo constante), sessões opacas em cookie `httpOnly` — no banco fica só o SHA-256 do token.
- **RBAC com 3 papéis**: `admin` (gestão completa), `profissional` (vê e cancela a própria agenda) e `cliente` (agenda e cancela apenas para si).
- **Regras de agenda**:
  - conflito de horário por profissional → `409 CONFLITO_HORARIO` (horário encostado é permitido);
  - agendamento precisa caber no horário de funcionamento do dia → `422` (comparação em milissegundos; turnos que cruzam a meia-noite, ex.: 22h–02h, são suportados);
  - cancelamento exige 2h de antecedência → `422`; cancelar de novo → `409`;
  - **conclusão** a partir do horário de início (admin ou o profissional da agenda) → antes disso, `422 CONCLUSAO_ANTECIPADA`; cancelar um concluído → `409 JA_CONCLUIDO`.
- **Fila de notificações**: criar/cancelar/concluir enfileira notificação; o processador envia com **retry e backoff exponencial** (máx. 3 tentativas, depois `falha`), sempre **escopado por empresa** e com **reivindicação (lease)** para processamentos simultâneos não enviarem duplicado.
- **API REST** com validação **zod** na borda e erros padronizados `{ erro, codigo }` (JSON malformado → `400 JSON_INVALIDO`; ids inválidos → `400`).
- **Transações**: agendar (checar conflito + inserir + enfileirar), cancelar, concluir e o registro de empresa são atômicos.
- **Telas**: login/cadastro de empresa, painel com resumo do dia, agenda (criar/cancelar/concluir), serviços e profissionais/clientes — adaptadas ao papel (ex.: profissional não vê o formulário de agendar) e com logout.

## Arquitetura

```
┌──────────────────────────────────────────────────────────────┐
│  app/ (Next.js App Router)                                    │
│  ├─ telas: login · painel · agenda · serviços · profissionais │
│  └─ api/: rotas REST finas (auth → validação → caso de uso)   │
├──────────────────────────────────────────────────────────────┤
│  lib/servicos/     casos de uso (agendar, cancelar)           │
│  lib/dominio/      regras puras: conflitos, janelas, RBAC     │
│  lib/auth/         scrypt, sessões, usuário da requisição     │
│  lib/notificacoes/ processador da fila com retry/backoff      │
│  lib/repositorios/ único lugar com SQL (better-sqlite3)       │
├──────────────────────────────────────────────────────────────┤
│  SQLite (WAL, FKs ligadas) — roda local sem serviços externos │
└──────────────────────────────────────────────────────────────┘
```

Decisões e trade-offs:

- **SQLite via better-sqlite3**: zero infraestrutura para rodar e testar; síncrono e rápido para este porte. A camada de repositórios isola o SQL, então migrar para PostgreSQL depois é trocar um módulo.
- **Regras puras no domínio**: conflito, funcionamento, cancelamento e RBAC não conhecem banco nem HTTP — são testadas unitariamente em milissegundos.
- **Sessões no servidor** (em vez de JWT): revogação imediata no logout e nenhum dado sensível no cliente.
- **Fila no próprio banco**: simples e transacional com o agendamento. O processador reivindica cada notificação com um lease de 5 minutos antes de enviar, então execuções simultâneas não duplicam o envio; se um processador cair no meio, o lease expira e a notificação volta à fila (semântica *at-least-once*). O envio real (e-mail/WhatsApp) entra como função injetável; o padrão simula o envio.
- **Login sem enumeração por timing**: e-mail inexistente também executa uma verificação scrypt (hash descartável), para o tempo de resposta não revelar se a conta existe.
- **Horários no fuso do servidor**: simplificação consciente para a v1; o domínio recebe `Date` e a evolução natural é guardar fuso por empresa.

## Como rodar

Pré-requisito: Node.js 20+.

```bash
npm install
npm run seed     # cria a empresa demo (logins abaixo)
npm run dev      # http://localhost:3000
```

Logins de demonstração (senha `agenda123`, apenas para ambiente local):

| Papel | E-mail |
|---|---|
| Admin | `admin@studiozen.teste` |
| Profissional | `ana@studiozen.teste` |
| Cliente | `marina@exemplo.teste` |

Sem seed, basta abrir `/login` e usar "Criar empresa" para cadastrar um tenant novo.

### Docker

```bash
docker compose up --build
# http://localhost:3000 — banco persistido no volume agenda-data
```

A imagem roda como usuário não-root e tem `HEALTHCHECK` HTTP em `/login`. O `.dockerignore` impede que `node_modules`/`.next` locais contaminem o build.

## Testes

```bash
npm test          # unitários + integração
npm run typecheck
npm run build
```

São **75 testes**:

- **Unitários** (`tests/dominio.test.ts`): sobreposição de intervalos, conflito (incl. horário encostado e cancelados), janela de funcionamento (incl. segundos no limite e turno que cruza a meia-noite), cancelamento, conclusão e RBAC/multi-tenant.
- **Integração** (`tests/api.test.ts`): handlers reais das rotas com banco temporário — registro/login/logout/`me`, 400/401/403/404/409/422, conflito, liberação de horário após cancelar, conclusão (incl. `403` para cliente), vínculos de usuário por empresa, query/paginação da listagem e isolamento entre empresas.
- **Fila e senhas** (`tests/fila.test.ts`): envio, backoff, falha definitiva, escopo por empresa, reivindicação sem envio duplicado sob concorrência e scrypt (incl. hashes malformados).

## API (resumo)

| Rota | Quem | Descrição |
|---|---|---|
| `POST /api/auth/registro` | público | Cria empresa + admin e inicia sessão |
| `POST /api/auth/login` · `POST /api/auth/logout` | público/autenticado | Sessão por cookie |
| `GET /api/auth/me` | autenticado | Usuário da sessão atual |
| `POST /api/usuarios` | admin | Cria usuário (admin/profissional/cliente) |
| `GET/POST /api/profissionais` | autenticado/admin | Lista e cadastra profissionais |
| `GET/POST /api/servicos` | autenticado/admin | Lista e cadastra serviços |
| `GET/POST /api/clientes` | autenticado/admin | Lista (cliente vê só a si) e cadastra |
| `GET /api/agendamentos` | autenticado | Lista conforme o papel; filtros `profissionalId`, `clienteId`, `status`, `de` (inclusivo) e `ate` (exclusivo), paginação `limite` (1–500, padrão 100) e `offset`, com `total` na resposta |
| `POST /api/agendamentos` | admin/cliente | Cria com validação de conflito |
| `POST /api/agendamentos/:id/cancelar` | quem vê | Cancela com antecedência mínima |
| `POST /api/agendamentos/:id/concluir` | admin/profissional dono | Conclui a partir do horário de início |
| `GET/POST /api/notificacoes` | admin | Lista a fila / processa pendentes da própria empresa |

## Roadmap

- Fuso horário por empresa e horários de funcionamento editáveis na UI
- Envio real de notificações (e-mail/WhatsApp) e lembretes D-1
- Edição de agendamento (remarcar) e bloqueios de agenda (folgas)
- Migração opcional para PostgreSQL e filas externas em escala

---

## Licença

MIT — veja [LICENSE](LICENSE).

Projeto de portfólio de **Wender** — código limpo, regras testadas e documentação em pt-BR.
