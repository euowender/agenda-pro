import { z } from "zod";

// Schemas de entrada das rotas REST (validação na borda).

const email = z.string().trim().toLowerCase().email("E-mail inválido");
const nome = z.string().trim().min(2, "Nome muito curto").max(120);
const senha = z.string().min(8, "A senha precisa de pelo menos 8 caracteres").max(128);

export const registroSchema = z.object({
  empresaNome: z.string().trim().min(2).max(120),
  nome,
  email,
  senha,
});

export const loginSchema = z.object({ email, senha: z.string().min(1) });

export const profissionalSchema = z.object({
  nome,
  especialidade: z.string().trim().max(120).default(""),
});

export const servicoSchema = z.object({
  nome,
  duracaoMin: z.number().int().min(5).max(480),
  precoCentavos: z.number().int().min(0).default(0),
});

export const clienteSchema = z.object({
  nome,
  email,
  telefone: z.string().trim().max(30).default(""),
});

export const agendamentoSchema = z.object({
  profissionalId: z.number().int().positive(),
  servicoId: z.number().int().positive(),
  clienteId: z.number().int().positive(),
  inicio: z.string().datetime({ message: "Informe o início em ISO 8601" }),
});

export const usuarioSchema = z
  .object({
    nome,
    email,
    senha,
    papel: z.enum(["admin", "profissional", "cliente"]),
    profissionalId: z.number().int().positive().nullable().default(null),
    clienteId: z.number().int().positive().nullable().default(null),
  })
  .superRefine((dados, ctx) => {
    // O vínculo precisa combinar com o papel, senão nasce uma conta que
    // não enxerga nada (ex.: cliente sem clienteId) ou com vínculo cruzado.
    if (dados.papel === "profissional") {
      if (dados.profissionalId === null) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["profissionalId"], message: "Usuário profissional precisa de profissionalId" });
      }
      if (dados.clienteId !== null) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["clienteId"], message: "Usuário profissional não deve ter clienteId" });
      }
    } else if (dados.papel === "cliente") {
      if (dados.clienteId === null) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["clienteId"], message: "Usuário cliente precisa de clienteId" });
      }
      if (dados.profissionalId !== null) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["profissionalId"], message: "Usuário cliente não deve ter profissionalId" });
      }
    } else if (dados.profissionalId !== null || dados.clienteId !== null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Usuário admin não deve ter profissionalId/clienteId" });
    }
  });

/** Parâmetro :id das rotas /api/agendamentos/:id/... */
export const idParamSchema = z.coerce
  .number({ invalid_type_error: "id deve ser um número" })
  .int("id deve ser um número inteiro")
  .positive("id deve ser positivo");

/** Query de GET /api/agendamentos (de inclusivo, ate exclusivo). */
export const agendamentosQuerySchema = z
  .object({
    profissionalId: z.coerce.number().int().positive().optional(),
    clienteId: z.coerce.number().int().positive().optional(),
    de: z.string().datetime({ message: "de deve ser ISO 8601" }).optional(),
    ate: z.string().datetime({ message: "ate deve ser ISO 8601" }).optional(),
    status: z.enum(["agendado", "cancelado", "concluido"]).optional(),
    limite: z.coerce.number().int().min(1).max(500).optional().default(100),
    offset: z.coerce.number().int().min(0).optional().default(0),
  })
  .strict()
  .refine((q) => !q.de || !q.ate || q.de < q.ate, {
    message: "de deve ser anterior a ate",
    path: ["ate"],
  });

export function slugificar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "empresa";
}
