import { json, lerJson, respostaErro } from "@/lib/api-helpers";
import { gerarHashSenha } from "@/lib/auth/senhas";
import { exigirUsuario } from "@/lib/auth/sessoes";
import { exigirAdmin } from "@/lib/dominio/autorizacao";
import { erros } from "@/lib/dominio/erros";
import { buscarCliente, buscarProfissional, buscarUsuarioPorEmail, criarUsuario } from "@/lib/repositorios/repositorios";
import { ehViolacaoUnique } from "@/lib/repositorios/db";
import { usuarioSchema } from "@/lib/validacao";

// POST /api/usuarios — admin cria usuários (profissional/cliente/admin) na empresa.
export async function POST(req: Request) {
  try {
    const usuario = exigirUsuario(req);
    exigirAdmin(usuario);
    const dados = usuarioSchema.parse(await lerJson(req));
    if (buscarUsuarioPorEmail(dados.email)) throw erros.emailEmUso();
    // O vínculo precisa apontar para um recurso DESTA empresa (a FK sozinha
    // só garante que o id existe em alguma empresa).
    if (dados.profissionalId !== null && !buscarProfissional(usuario.empresaId, dados.profissionalId)) {
      throw erros.naoEncontrado("Profissional");
    }
    if (dados.clienteId !== null && !buscarCliente(usuario.empresaId, dados.clienteId)) {
      throw erros.naoEncontrado("Cliente");
    }
    let novo;
    try {
      novo = criarUsuario({
        empresaId: usuario.empresaId,
        nome: dados.nome,
        email: dados.email,
        senhaHash: gerarHashSenha(dados.senha),
        papel: dados.papel,
        profissionalId: dados.profissionalId,
        clienteId: dados.clienteId,
      });
    } catch (erro) {
      if (ehViolacaoUnique(erro)) throw erros.emailEmUso();
      throw erro;
    }
    return json({ usuario: novo }, 201);
  } catch (erro) {
    return respostaErro(erro);
  }
}
