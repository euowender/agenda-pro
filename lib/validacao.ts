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

export const usuarioSchema = z.object({
  nome,
  email,
  senha,
  papel: z.enum(["admin", "profissional", "cliente"]),
  profissionalId: z.number().int().positive().nullable().default(null),
  clienteId: z.number().int().positive().nullable().default(null),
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
