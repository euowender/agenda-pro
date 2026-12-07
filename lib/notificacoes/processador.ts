import {
  listarNotificacoesPendentes,
  marcarNotificacaoEnviada,
  registrarFalhaNotificacao,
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
}

export async function processarFila(
  agora: Date = new Date(),
  enviar: Enviador = enviadorSimulado,
): Promise<ResultadoProcessamento> {
  const pendentes = listarNotificacoesPendentes(agora.toISOString());
  const resultado: ResultadoProcessamento = { processadas: 0, enviadas: 0, reagendadas: 0, falhas: 0 };

  for (const notificacao of pendentes) {
    resultado.processadas += 1;
    try {
      await enviar(notificacao);
      marcarNotificacaoEnviada(notificacao.id);
      resultado.enviadas += 1;
    } catch {
      const tentativas = notificacao.tentativas + 1;
      if (tentativas >= MAX_TENTATIVAS) {
        registrarFalhaNotificacao(notificacao.id, null);
        resultado.falhas += 1;
      } else {
        // Backoff exponencial: 2, 4, 8... minutos.
        const esperaMin = 2 ** tentativas;
        const proxima = new Date(agora.getTime() + esperaMin * 60_000).toISOString();
        registrarFalhaNotificacao(notificacao.id, proxima);
        resultado.reagendadas += 1;
      }
    }
  }
  return resultado;
}
