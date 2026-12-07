// Erros de domínio com código estável, traduzidos para HTTP na camada de API.

export class ErroDominio extends Error {
  constructor(
    public readonly codigo: string,
    mensagem: string,
    public readonly statusHttp: number = 400,
  ) {
    super(mensagem);
    this.name = "ErroDominio";
  }
}

export const erros = {
  conflitoHorario: () =>
    new ErroDominio("CONFLITO_HORARIO", "O profissional já tem um agendamento neste horário.", 409),
  foraDoFuncionamento: () =>
    new ErroDominio("FORA_DO_FUNCIONAMENTO", "O horário está fora do funcionamento da empresa.", 422),
  inicioNoPassado: () =>
    new ErroDominio("INICIO_NO_PASSADO", "Não é possível agendar em um horário que já passou.", 422),
  inicioInvalido: () =>
    new ErroDominio("INICIO_INVALIDO", "Informe um início válido em ISO 8601.", 422),
  duracaoInvalida: () =>
    new ErroDominio("DURACAO_INVALIDA", "A duração do serviço deve ser maior que zero.", 422),
  cancelamentoTardio: (horasMinimas: number) =>
    new ErroDominio(
      "CANCELAMENTO_TARDIO",
      `O cancelamento exige antecedência mínima de ${horasMinimas}h.`,
      422,
    ),
  jaCancelado: () => new ErroDominio("JA_CANCELADO", "Este agendamento já foi cancelado.", 409),
  jaConcluido: () => new ErroDominio("JA_CONCLUIDO", "Este agendamento já foi concluído.", 409),
  conclusaoAntecipada: () =>
    new ErroDominio(
      "CONCLUSAO_ANTECIPADA",
      "Só é possível concluir um agendamento a partir do horário de início.",
      422,
    ),
  jsonInvalido: () =>
    new ErroDominio("JSON_INVALIDO", "O corpo da requisição não é um JSON válido.", 400),
  vinculoInvalido: (mensagem: string) => new ErroDominio("VINCULO_INVALIDO", mensagem, 422),
  naoEncontrado: (recurso: string) =>
    new ErroDominio("NAO_ENCONTRADO", `${recurso} não encontrado(a).`, 404),
  semPermissao: () =>
    new ErroDominio("SEM_PERMISSAO", "Você não tem permissão para esta ação.", 403),
  naoAutenticado: () => new ErroDominio("NAO_AUTENTICADO", "Faça login para continuar.", 401),
  credenciaisInvalidas: () =>
    new ErroDominio("CREDENCIAIS_INVALIDAS", "E-mail ou senha inválidos.", 401),
  emailEmUso: () => new ErroDominio("EMAIL_EM_USO", "Este e-mail já está cadastrado.", 409),
  servicoInativo: () => new ErroDominio("SERVICO_INATIVO", "Este serviço está inativo.", 422),
  profissionalInativo: () =>
    new ErroDominio("PROFISSIONAL_INATIVO", "Este profissional está inativo.", 422),
};
