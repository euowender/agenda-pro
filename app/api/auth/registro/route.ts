import { randomBytes } from "node:crypto";
import { json, lerJson, respostaErro } from "@/lib/api-helpers";
import { gerarHashSenha } from "@/lib/auth/senhas";
import { iniciarSessao } from "@/lib/auth/sessoes";
import { erros } from "@/lib/dominio/erros";
import { horariosPadrao } from "@/lib/dominio/horarios";
import { buscarUsuarioPorEmail, criarEmpresa, criarUsuario, definirHorarios } from "@/lib/repositorios/repositorios";
import { ehViolacaoUnique, executarTransacao } from "@/lib/repositorios/db";
import { registroSchema, slugificar } from "@/lib/validacao";

// POST /api/auth/registro — cria a empresa (tenant) e o usuário admin.
export async function POST(req: Request) {
  try {
    const dados = registroSchema.parse(await lerJson(req));
    if (buscarUsuarioPorEmail(dados.email)) throw erros.emailEmUso();

    // Empresa + horários + admin nascem juntos (transação): uma falha no
    // meio não deixa tenant órfão. O sufixo aleatório evita colisão de slug.
    let empresa;
    let usuario;
    try {
      ({ empresa, usuario } = executarTransacao(() => {
        const novaEmpresa = criarEmpresa(
          dados.empresaNome,
          `${slugificar(dados.empresaNome)}-${randomBytes(4).toString("hex")}`,
        );
        definirHorarios(novaEmpresa.id, horariosPadrao(novaEmpresa.id));
        const novoUsuario = criarUsuario({
          empresaId: novaEmpresa.id,
          nome: dados.nome,
          email: dados.email,
          senhaHash: gerarHashSenha(dados.senha),
          papel: "admin",
        });
        return { empresa: novaEmpresa, usuario: novoUsuario };
      }));
    } catch (erro) {
      // Corrida entre a checagem e o INSERT: UNIQUE vira 409, não 500.
      if (ehViolacaoUnique(erro)) throw erros.emailEmUso();
      throw erro;
    }

    return json(
      { usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, papel: usuario.papel }, empresa },
      201,
      { "Set-Cookie": iniciarSessao(usuario.id) },
    );
  } catch (erro) {
    return respostaErro(erro);
  }
}
