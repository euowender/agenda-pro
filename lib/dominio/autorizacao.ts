import { erros } from "./erros";
import type { Agendamento, Usuario } from "./tipos";

// Regras de autorização (RBAC) e isolamento multi-tenant.
// Toda leitura/escrita é escopada pela empresa do usuário autenticado.

export function exigirAdmin(usuario: Usuario): void {
  if (usuario.papel !== "admin") throw erros.semPermissao();
}

/** Garante que um recurso pertence à empresa do usuário (senão, 404). */
export function exigirMesmaEmpresa(usuario: Usuario, empresaId: number, recurso: string): void {
  if (usuario.empresaId !== empresaId) throw erros.naoEncontrado(recurso);
}

/**
 * Quem pode ver um agendamento:
 * - admin: todos da empresa;
 * - profissional: os da própria agenda;
 * - cliente: os próprios.
 */
export function podeVerAgendamento(usuario: Usuario, ag: Agendamento): boolean {
  if (usuario.empresaId !== ag.empresaId) return false;
  if (usuario.papel === "admin") return true;
  if (usuario.papel === "profissional") return usuario.profissionalId === ag.profissionalId;
  return usuario.clienteId === ag.clienteId;
}

export function exigirPodeVerAgendamento(usuario: Usuario, ag: Agendamento): void {
  if (!podeVerAgendamento(usuario, ag)) throw erros.semPermissao();
}

/**
 * Quem pode criar agendamento para um cliente:
 * - admin: para qualquer cliente da empresa;
 * - cliente: apenas para si mesmo;
 * - profissional: não cria (a recepção/admin agenda).
 */
export function exigirPodeCriarAgendamento(usuario: Usuario, clienteId: number): void {
  if (usuario.papel === "admin") return;
  if (usuario.papel === "cliente" && usuario.clienteId === clienteId) return;
  throw erros.semPermissao();
}

/** Cancelar segue a mesma visibilidade: quem vê, pode cancelar. */
export function exigirPodeCancelar(usuario: Usuario, ag: Agendamento): void {
  exigirPodeVerAgendamento(usuario, ag);
}

/**
 * Concluir é ação da equipe: admin conclui qualquer agendamento da empresa
 * e o profissional conclui os da própria agenda. Cliente não conclui.
 */
export function exigirPodeConcluir(usuario: Usuario, ag: Agendamento): void {
  if (usuario.empresaId !== ag.empresaId) throw erros.naoEncontrado("Agendamento");
  if (usuario.papel === "admin") return;
  if (usuario.papel === "profissional" && usuario.profissionalId === ag.profissionalId) return;
  throw erros.semPermissao();
}
