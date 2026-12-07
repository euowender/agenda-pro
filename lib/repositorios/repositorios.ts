import type {
  Agendamento,
  Cliente,
  Empresa,
  HorarioFuncionamento,
  Notificacao,
  Profissional,
  Servico,
  Usuario,
} from "@/lib/dominio/tipos";
import { agoraIso, obterDb } from "./db";
import type { Intervalo } from "@/lib/dominio/tipos";

// Repositórios: único lugar com SQL. Todas as consultas de leitura/escrita
// de negócio recebem empresaId para garantir o isolamento multi-tenant.

interface LinhaEmpresa { id: number; nome: string; slug: string; criada_em: string }
interface LinhaUsuario {
  id: number; empresa_id: number; nome: string; email: string; papel: Usuario["papel"];
  profissional_id: number | null; cliente_id: number | null;
}
interface LinhaProfissional { id: number; empresa_id: number; nome: string; especialidade: string; ativo: number }
interface LinhaServico { id: number; empresa_id: number; nome: string; duracao_min: number; preco_centavos: number; ativo: number }
interface LinhaCliente { id: number; empresa_id: number; nome: string; email: string; telefone: string }
interface LinhaHorario { id: number; empresa_id: number; dia_semana: number; abre: string; fecha: string }
interface LinhaAgendamento {
  id: number; empresa_id: number; profissional_id: number; servico_id: number; cliente_id: number;
  inicio: string; fim: string; status: Agendamento["status"]; criado_por: number; criado_em: string;
}
interface LinhaNotificacao {
  id: number; empresa_id: number; tipo: string; destino: string; payload: string;
  status: Notificacao["status"]; tentativas: number; proxima_tentativa: string;
  criada_em: string; enviada_em: string | null;
}

const mapEmpresa = (l: LinhaEmpresa): Empresa => ({ id: l.id, nome: l.nome, slug: l.slug, criadaEm: l.criada_em });
const mapUsuario = (l: LinhaUsuario): Usuario => ({
  id: l.id, empresaId: l.empresa_id, nome: l.nome, email: l.email, papel: l.papel,
  profissionalId: l.profissional_id, clienteId: l.cliente_id,
});
const mapProfissional = (l: LinhaProfissional): Profissional => ({
  id: l.id, empresaId: l.empresa_id, nome: l.nome, especialidade: l.especialidade, ativo: l.ativo === 1,
});
const mapServico = (l: LinhaServico): Servico => ({
  id: l.id, empresaId: l.empresa_id, nome: l.nome, duracaoMin: l.duracao_min,
  precoCentavos: l.preco_centavos, ativo: l.ativo === 1,
});
const mapCliente = (l: LinhaCliente): Cliente => ({
  id: l.id, empresaId: l.empresa_id, nome: l.nome, email: l.email, telefone: l.telefone,
});
const mapHorario = (l: LinhaHorario): HorarioFuncionamento => ({
  id: l.id, empresaId: l.empresa_id, diaSemana: l.dia_semana, abre: l.abre, fecha: l.fecha,
});
const mapAgendamento = (l: LinhaAgendamento): Agendamento => ({
  id: l.id, empresaId: l.empresa_id, profissionalId: l.profissional_id, servicoId: l.servico_id,
  clienteId: l.cliente_id, inicio: l.inicio, fim: l.fim, status: l.status,
  criadoPor: l.criado_por, criadoEm: l.criado_em,
});
const mapNotificacao = (l: LinhaNotificacao): Notificacao => ({
  id: l.id, empresaId: l.empresa_id, tipo: l.tipo, destino: l.destino, payload: l.payload,
  status: l.status, tentativas: l.tentativas, proximaTentativa: l.proxima_tentativa,
  criadaEm: l.criada_em, enviadaEm: l.enviada_em,
});

// --- Empresas e usuários -----------------------------------------------------

export function criarEmpresa(nome: string, slug: string): Empresa {
  const info = obterDb()
    .prepare("INSERT INTO empresas (nome, slug, criada_em) VALUES (?, ?, ?)")
    .run(nome, slug, agoraIso());
  return buscarEmpresaPorId(Number(info.lastInsertRowid))!;
}

export function buscarEmpresaPorId(id: number): Empresa | null {
  const linha = obterDb().prepare("SELECT * FROM empresas WHERE id = ?").get(id) as LinhaEmpresa | undefined;
  return linha ? mapEmpresa(linha) : null;
}

export function criarUsuario(dados: {
  empresaId: number; nome: string; email: string; senhaHash: string;
  papel: Usuario["papel"]; profissionalId?: number | null; clienteId?: number | null;
}): Usuario {
  const info = obterDb()
    .prepare(
      `INSERT INTO usuarios (empresa_id, nome, email, senha_hash, papel, profissional_id, cliente_id, criado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(dados.empresaId, dados.nome, dados.email, dados.senhaHash, dados.papel,
      dados.profissionalId ?? null, dados.clienteId ?? null, agoraIso());
  return buscarUsuarioPorId(Number(info.lastInsertRowid))!;
}

export function buscarUsuarioPorId(id: number): Usuario | null {
  const linha = obterDb().prepare("SELECT * FROM usuarios WHERE id = ?").get(id) as LinhaUsuario | undefined;
  return linha ? mapUsuario(linha) : null;
}

export function buscarUsuarioPorEmail(email: string): (Usuario & { senhaHash: string }) | null {
  const linha = obterDb()
    .prepare("SELECT * FROM usuarios WHERE email = ?")
    .get(email.toLowerCase()) as (LinhaUsuario & { senha_hash: string }) | undefined;
  return linha ? { ...mapUsuario(linha), senhaHash: linha.senha_hash } : null;
}

// --- Sessões -----------------------------------------------------------------

export function criarSessao(tokenHash: string, usuarioId: number, expiraEm: string): void {
  obterDb()
    .prepare("INSERT INTO sessoes (token_hash, usuario_id, expira_em, criada_em) VALUES (?, ?, ?, ?)")
    .run(tokenHash, usuarioId, expiraEm, agoraIso());
}

export function buscarSessao(tokenHash: string): { usuarioId: number; expiraEm: string } | null {
  const linha = obterDb()
    .prepare("SELECT usuario_id, expira_em FROM sessoes WHERE token_hash = ?")
    .get(tokenHash) as { usuario_id: number; expira_em: string } | undefined;
  return linha ? { usuarioId: linha.usuario_id, expiraEm: linha.expira_em } : null;
}

export function apagarSessao(tokenHash: string): void {
  obterDb().prepare("DELETE FROM sessoes WHERE token_hash = ?").run(tokenHash);
}

// --- Profissionais, serviços, clientes ----------------------------------------

export function criarProfissional(empresaId: number, nome: string, especialidade: string): Profissional {
  const info = obterDb()
    .prepare("INSERT INTO profissionais (empresa_id, nome, especialidade) VALUES (?, ?, ?)")
    .run(empresaId, nome, especialidade);
  return buscarProfissional(empresaId, Number(info.lastInsertRowid))!;
}

export function listarProfissionais(empresaId: number): Profissional[] {
  const linhas = obterDb()
    .prepare("SELECT * FROM profissionais WHERE empresa_id = ? ORDER BY nome")
    .all(empresaId) as LinhaProfissional[];
  return linhas.map(mapProfissional);
}

export function buscarProfissional(empresaId: number, id: number): Profissional | null {
  const linha = obterDb()
    .prepare("SELECT * FROM profissionais WHERE empresa_id = ? AND id = ?")
    .get(empresaId, id) as LinhaProfissional | undefined;
  return linha ? mapProfissional(linha) : null;
}

export function criarServico(empresaId: number, nome: string, duracaoMin: number, precoCentavos: number): Servico {
  const info = obterDb()
    .prepare("INSERT INTO servicos (empresa_id, nome, duracao_min, preco_centavos) VALUES (?, ?, ?, ?)")
    .run(empresaId, nome, duracaoMin, precoCentavos);
  return buscarServico(empresaId, Number(info.lastInsertRowid))!;
}

export function listarServicos(empresaId: number): Servico[] {
  const linhas = obterDb()
    .prepare("SELECT * FROM servicos WHERE empresa_id = ? ORDER BY nome")
    .all(empresaId) as LinhaServico[];
  return linhas.map(mapServico);
}

export function buscarServico(empresaId: number, id: number): Servico | null {
  const linha = obterDb()
    .prepare("SELECT * FROM servicos WHERE empresa_id = ? AND id = ?")
    .get(empresaId, id) as LinhaServico | undefined;
  return linha ? mapServico(linha) : null;
}

export function criarCliente(empresaId: number, nome: string, email: string, telefone: string): Cliente {
  const info = obterDb()
    .prepare("INSERT INTO clientes (empresa_id, nome, email, telefone) VALUES (?, ?, ?, ?)")
    .run(empresaId, nome, email, telefone);
  return buscarCliente(empresaId, Number(info.lastInsertRowid))!;
}

export function listarClientes(empresaId: number): Cliente[] {
  const linhas = obterDb()
    .prepare("SELECT * FROM clientes WHERE empresa_id = ? ORDER BY nome")
    .all(empresaId) as LinhaCliente[];
  return linhas.map(mapCliente);
}

export function buscarCliente(empresaId: number, id: number): Cliente | null {
  const linha = obterDb()
    .prepare("SELECT * FROM clientes WHERE empresa_id = ? AND id = ?")
    .get(empresaId, id) as LinhaCliente | undefined;
  return linha ? mapCliente(linha) : null;
}

// --- Horários de funcionamento -------------------------------------------------

export function definirHorarios(empresaId: number, horarios: Omit<HorarioFuncionamento, "id">[]): void {
  const db = obterDb();
  const stmt = db.prepare(
    `INSERT INTO horarios_funcionamento (empresa_id, dia_semana, abre, fecha) VALUES (?, ?, ?, ?)
     ON CONFLICT (empresa_id, dia_semana) DO UPDATE SET abre = excluded.abre, fecha = excluded.fecha`,
  );
  const tx = db.transaction((lista: Omit<HorarioFuncionamento, "id">[]) => {
    for (const h of lista) stmt.run(h.empresaId, h.diaSemana, h.abre, h.fecha);
  });
  tx(horarios);
}

export function listarHorarios(empresaId: number): HorarioFuncionamento[] {
  const linhas = obterDb()
    .prepare("SELECT * FROM horarios_funcionamento WHERE empresa_id = ? ORDER BY dia_semana")
    .all(empresaId) as LinhaHorario[];
  return linhas.map(mapHorario);
}

// --- Agendamentos --------------------------------------------------------------

export function criarAgendamento(dados: {
  empresaId: number; profissionalId: number; servicoId: number; clienteId: number;
  inicio: string; fim: string; criadoPor: number;
}): Agendamento {
  const info = obterDb()
    .prepare(
      `INSERT INTO agendamentos (empresa_id, profissional_id, servico_id, cliente_id, inicio, fim, status, criado_por, criado_em)
       VALUES (?, ?, ?, ?, ?, ?, 'agendado', ?, ?)`,
    )
    .run(dados.empresaId, dados.profissionalId, dados.servicoId, dados.clienteId,
      dados.inicio, dados.fim, dados.criadoPor, agoraIso());
  return buscarAgendamento(dados.empresaId, Number(info.lastInsertRowid))!;
}

export function buscarAgendamento(empresaId: number, id: number): Agendamento | null {
  const linha = obterDb()
    .prepare("SELECT * FROM agendamentos WHERE empresa_id = ? AND id = ?")
    .get(empresaId, id) as LinhaAgendamento | undefined;
  return linha ? mapAgendamento(linha) : null;
}

/**
 * Agendamentos ativos do profissional que podem conflitar com o intervalo
 * (sobreposição resolvida no SQL; o domínio revalida em memória).
 */
export function listarAgendamentosDoProfissional(
  profissionalId: number,
  intervalo: Intervalo,
): Agendamento[] {
  const linhas = obterDb()
    .prepare(
      `SELECT * FROM agendamentos
       WHERE profissional_id = ? AND status = 'agendado' AND inicio < ? AND fim > ?
       ORDER BY inicio`,
    )
    .all(
      profissionalId,
      new Date(intervalo.fimMs).toISOString(),
      new Date(intervalo.inicioMs).toISOString(),
    ) as LinhaAgendamento[];
  return linhas.map(mapAgendamento);
}

export interface FiltrosAgendamentos {
  profissionalId?: number;
  clienteId?: number;
  /** Início do período (inclusivo), ISO 8601. */
  de?: string;
  /** Fim do período (exclusivo), ISO 8601. */
  ate?: string;
  status?: Agendamento["status"];
  limite?: number;
  offset?: number;
  /**
   * Escopo forçado pelo papel do usuário (profissional: a própria agenda;
   * cliente: os próprios). Tem precedência sobre os filtros: pedir outro
   * profissional/cliente fora do escopo resulta em lista vazia.
   */
  escopo?: { profissionalId?: number; clienteId?: number };
}

export function listarAgendamentos(
  empresaId: number,
  filtros: FiltrosAgendamentos = {},
): { itens: Agendamento[]; total: number } {
  const condicoes = ["empresa_id = ?"];
  const params: unknown[] = [empresaId];

  const aplicarEscopo = (
    coluna: string,
    filtro: number | undefined,
    escopo: number | undefined,
  ) => {
    if (escopo !== undefined && filtro !== undefined && filtro !== escopo) {
      condicoes.push("1 = 0");
      return;
    }
    const valor = escopo ?? filtro;
    if (valor !== undefined) {
      condicoes.push(`${coluna} = ?`);
      params.push(valor);
    }
  };
  aplicarEscopo("profissional_id", filtros.profissionalId, filtros.escopo?.profissionalId);
  aplicarEscopo("cliente_id", filtros.clienteId, filtros.escopo?.clienteId);

  if (filtros.de) { condicoes.push("inicio >= ?"); params.push(filtros.de); }
  if (filtros.ate) { condicoes.push("inicio < ?"); params.push(filtros.ate); }
  if (filtros.status) { condicoes.push("status = ?"); params.push(filtros.status); }

  const where = condicoes.join(" AND ");
  const totalLinha = obterDb()
    .prepare(`SELECT COUNT(*) AS total FROM agendamentos WHERE ${where}`)
    .get(...params) as { total: number };

  const limite = filtros.limite ?? 500;
  const offset = filtros.offset ?? 0;
  const linhas = obterDb()
    .prepare(
      `SELECT * FROM agendamentos WHERE ${where} ORDER BY inicio, id LIMIT ? OFFSET ?`,
    )
    .all(...params, limite, offset) as LinhaAgendamento[];
  return { itens: linhas.map(mapAgendamento), total: totalLinha.total };
}

export function atualizarStatusAgendamento(empresaId: number, id: number, status: Agendamento["status"]): Agendamento {
  obterDb()
    .prepare("UPDATE agendamentos SET status = ? WHERE empresa_id = ? AND id = ?")
    .run(status, empresaId, id);
  return buscarAgendamento(empresaId, id)!;
}

// --- Notificações (fila) --------------------------------------------------------

export function enfileirarNotificacao(empresaId: number, tipo: string, destino: string, payload: unknown): Notificacao {
  const agora = agoraIso();
  const info = obterDb()
    .prepare(
      `INSERT INTO notificacoes (empresa_id, tipo, destino, payload, status, tentativas, proxima_tentativa, criada_em)
       VALUES (?, ?, ?, ?, 'pendente', 0, ?, ?)`,
    )
    .run(empresaId, tipo, destino, JSON.stringify(payload), agora, agora);
  const linha = obterDb()
    .prepare("SELECT * FROM notificacoes WHERE id = ?")
    .get(Number(info.lastInsertRowid)) as LinhaNotificacao;
  return mapNotificacao(linha);
}

export function listarNotificacoesPendentes(
  empresaId: number,
  agora: string,
  limite = 50,
): Notificacao[] {
  const linhas = obterDb()
    .prepare(
      `SELECT * FROM notificacoes
       WHERE empresa_id = ? AND status = 'pendente' AND proxima_tentativa <= ?
       ORDER BY proxima_tentativa LIMIT ?`,
    )
    .all(empresaId, agora, limite) as LinhaNotificacao[];
  return linhas.map(mapNotificacao);
}

/**
 * Reivindica uma notificação para processamento empurrando a próxima
 * tentativa para o fim do "lease". Se outro processador já a reivindicou
 * (ou ela já foi enviada), retorna false — é o que impede envio duplicado
 * quando dois processamentos rodam ao mesmo tempo. Se o processador cair
 * no meio do envio, o lease expira e a notificação volta a ser elegível
 * (semântica at-least-once, documentada no README).
 */
export function reivindicarNotificacao(id: number, agora: string, leaseAte: string): boolean {
  const info = obterDb()
    .prepare(
      `UPDATE notificacoes SET proxima_tentativa = ?
       WHERE id = ? AND status = 'pendente' AND proxima_tentativa <= ?`,
    )
    .run(leaseAte, id, agora);
  return info.changes > 0;
}

export function marcarNotificacaoEnviada(id: number, enviadaEm: string = agoraIso()): void {
  obterDb()
    .prepare("UPDATE notificacoes SET status = 'enviada', enviada_em = ?, tentativas = tentativas + 1 WHERE id = ?")
    .run(enviadaEm, id);
}

export function registrarFalhaNotificacao(id: number, proximaTentativa: string | null): void {
  if (proximaTentativa === null) {
    obterDb()
      .prepare("UPDATE notificacoes SET status = 'falha', tentativas = tentativas + 1 WHERE id = ?")
      .run(id);
  } else {
    obterDb()
      .prepare("UPDATE notificacoes SET tentativas = tentativas + 1, proxima_tentativa = ? WHERE id = ?")
      .run(proximaTentativa, id);
  }
}

export function listarNotificacoes(empresaId: number): Notificacao[] {
  const linhas = obterDb()
    .prepare("SELECT * FROM notificacoes WHERE empresa_id = ? ORDER BY criada_em DESC LIMIT 100")
    .all(empresaId) as LinhaNotificacao[];
  return linhas.map(mapNotificacao);
}
