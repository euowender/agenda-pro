import { json, lerJson, respostaErro } from "@/lib/api-helpers";
import { gerarHashSenha } from "@/lib/auth/senhas";
import { iniciarSessao } from "@/lib/auth/sessoes";
import { erros } from "@/lib/dominio/erros";
import { horariosPadrao } from "@/lib/dominio/horarios";
import { buscarUsuarioPorEmail, criarEmpresa, criarUsuario, definirHorarios } from "@/lib/repositorios/repositorios";
import { registroSchema, slugificar } from "@/lib/validacao";

// POST /api/auth/registro — cria a empresa (tenant) e o usuário admin.
export async function POST(req: Request) {
  try {
    const dados = registroSchema.parse(await lerJson(req));
    if (buscarUsuarioPorEmail(dados.email)) throw erros.emailEmUso();

    const empresa = criarEmpresa(dados.empresaNome, `${slugificar(dados.empresaNome)}-${Date.now().toString(36)}`);
    definirHorarios(empresa.id, horariosPadrao(empresa.id));
    const usuario = criarUsuario({
      empresaId: empresa.id,
      nome: dados.nome,
      email: dados.email,
      senhaHash: gerarHashSenha(dados.senha),
      papel: "admin",
    });

    return json(
      { usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, papel: usuario.papel }, empresa },
      201,
      { "Set-Cookie": iniciarSessao(usuario.id) },
    );
  } catch (erro) {
    return respostaErro(erro);
  }
}
