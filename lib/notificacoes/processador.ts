import {
  listarNotificacoesPendentes,
  marcarNotificacaoEnviada,
  registrarFalhaNotificacao,
  reivindicarNotificacao,
} from "@/lib/repositorios/repositorios";
import type { Notificacao } from "@/lib/dominio/tipos";

// Processador da fila de notificações com retry e backoff exponencial.
// O envio real (e-mail/WhatsApp) é injetável; o padrão simula sucesso,
// exceto para destinos terminados em "@falha.teste" (usado nos testes).

export const MAX_TENTATIVAS = 3;

export type Enviador = (notificacao: Notificacao) => Promise<void>;

export const enviadorSimulado: Enviador = async (notificacao) => {
  if (notificacao.destino.endsWith("@falha.teste")) {
    throw new Error("Falha simulada de envio");
  }
};

export interface ResultadoProcessamento {
  processadas: number;
  enviadas: number;
  reagendadas: number;
  falhas: number;
  /** Pendentes que outro processamento já havia reivindicado. */
  ignoradas: number;
}

/** Tempo de reserva de uma notificação durante o envio. */
export const LEASE_MINUTOS = 5;

/**
 * Processa a fila de UMA empresa (o admin de uma empresa nunca dispara o
 * envio das notificações de outra). Cada notificação é reivindicada antes
 * do envio, então processamentos simultâneos não enviam duplicado.
 */
export async function processarFila(
  empresaId: number,
  agora: Date = new Date(),
  enviar: Enviador = enviadorSimulado,
): Promise<ResultadoProcessamento> {
  const agoraIso = agora.toISOString();
  const leaseAte = new Date(agora.getTime() + LEASE_MINUTOS * 60_000).toISOString();
  const pendentes = listarNotificacoesPendentes(empresaId, agoraIso);
  const resultado: ResultadoProcessamento = {
    processadas: 0, enviadas: 0, reagendadas: 0, falhas: 0, ignoradas: 0,
  };

  for (const notificacao of pendentes) {
    if (!reivindicarNotificacao(notificacao.id, agoraIso, leaseAte)) {
      resultado.ignoradas += 1;
      continue;
    }
    resultado.processadas += 1;
    try {
      await enviar(notificacao);
      marcarNotificacaoEnviada(notificacao.id, agoraIso);
      resultado.enviadas += 1;
    } catch {
      const tentativas = notificacao.tentativas + 1;
      if (tentativas >= MAX_TENTATIVAS) {
        registrarFalhaNotificacao(notificacao.id, null);
        resultado.falhas += 1;
      } else {
        // Backoff exponencial: 2 min após a 1ª falha, 4 min após a 2ª
        // (a 3ª falha encerra como "falha" definitiva).
        const esperaMin = 2 ** tentativas;
        const proxima = new Date(agora.getTime() + esperaMin * 60_000).toISOString();
        registrarFalhaNotificacao(notificacao.id, proxima);
        resultado.reagendadas += 1;
      }
    }
  }
  return resultado;
}
