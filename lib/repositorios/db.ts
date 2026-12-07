import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

// Conexão SQLite (better-sqlite3) com schema criado na inicialização.
// Em testes, DATABASE_PATH aponta para um arquivo temporário isolado.

let db: Database.Database | null = null;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS empresas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nome TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  criada_em TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS profissionais (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  empresa_id INTEGER NOT NULL REFERENCES empresas(id),
  nome TEXT NOT NULL,
  especialidade TEXT NOT NULL DEFAULT '',
  ativo INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS clientes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  empresa_id INTEGER NOT NULL REFERENCES empresas(id),
  nome TEXT NOT NULL,
  email TEXT NOT NULL,
  telefone TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  empresa_id INTEGER NOT NULL REFERENCES empresas(id),
  nome TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  senha_hash TEXT NOT NULL,
  papel TEXT NOT NULL CHECK (papel IN ('admin','profissional','cliente')),
  profissional_id INTEGER REFERENCES profissionais(id),
  cliente_id INTEGER REFERENCES clientes(id),
  criado_em TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS servicos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  empresa_id INTEGER NOT NULL REFERENCES empresas(id),
  nome TEXT NOT NULL,
  duracao_min INTEGER NOT NULL,
  preco_centavos INTEGER NOT NULL DEFAULT 0,
  ativo INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS horarios_funcionamento (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  empresa_id INTEGER NOT NULL REFERENCES empresas(id),
  dia_semana INTEGER NOT NULL CHECK (dia_semana BETWEEN 0 AND 6),
  abre TEXT NOT NULL,
  fecha TEXT NOT NULL,
  UNIQUE (empresa_id, dia_semana)
);
CREATE TABLE IF NOT EXISTS agendamentos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  empresa_id INTEGER NOT NULL REFERENCES empresas(id),
  profissional_id INTEGER NOT NULL REFERENCES profissionais(id),
  servico_id INTEGER NOT NULL REFERENCES servicos(id),
  cliente_id INTEGER NOT NULL REFERENCES clientes(id),
  inicio TEXT NOT NULL,
  fim TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'agendado' CHECK (status IN ('agendado','cancelado','concluido')),
  criado_por INTEGER NOT NULL REFERENCES usuarios(id),
  criado_em TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_agendamentos_profissional
  ON agendamentos (profissional_id, inicio);
CREATE INDEX IF NOT EXISTS idx_agendamentos_empresa
  ON agendamentos (empresa_id, inicio);
CREATE TABLE IF NOT EXISTS notificacoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  empresa_id INTEGER NOT NULL REFERENCES empresas(id),
  tipo TEXT NOT NULL,
  destino TEXT NOT NULL,
  payload TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','enviada','falha')),
  tentativas INTEGER NOT NULL DEFAULT 0,
  proxima_tentativa TEXT NOT NULL,
  criada_em TEXT NOT NULL,
  enviada_em TEXT
);
CREATE INDEX IF NOT EXISTS idx_notificacoes_fila
  ON notificacoes (status, proxima_tentativa);
CREATE TABLE IF NOT EXISTS sessoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  expira_em TEXT NOT NULL,
  criada_em TEXT NOT NULL
);
`;

export function obterDb(): Database.Database {
  if (db) return db;
  const caminho = process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "agenda.db");
  if (caminho !== ":memory:") {
    fs.mkdirSync(path.dirname(caminho), { recursive: true });
  }
  db = new Database(caminho);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA);
  return db;
}

/** Fecha e esquece a conexão (usado em testes para trocar de arquivo). */
export function fecharDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}

export function agoraIso(): string {
  return new Date().toISOString();
}

/**
 * Executa `fn` dentro de uma transação do SQLite: ou tudo é gravado, ou
 * nada é. É o que torna "verificar conflito + inserir + enfileirar" e
 * "criar empresa + horários + admin" operações atômicas.
 */
export function executarTransacao<T>(fn: () => T): T {
  return obterDb().transaction(fn)();
}

/** True quando o erro é violação de UNIQUE (ex.: e-mail ou slug repetido). */
export function ehViolacaoUnique(erro: unknown): boolean {
  const e = erro as { code?: string; message?: string };
  return (
    e?.code === "SQLITE_CONSTRAINT_UNIQUE" ||
    (typeof e?.message === "string" && e.message.includes("UNIQUE constraint failed"))
  );
}
