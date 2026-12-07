import { json, lerJson, respostaErro } from "@/lib/api-helpers";
import { exigirUsuario } from "@/lib/auth/sessoes";
import { exigirAdmin } from "@/lib/dominio/autorizacao";
import { criarCliente, listarClientes } from "@/lib/repositorios/repositorios";
import { clienteSchema } from "@/lib/validacao";

// GET /api/clientes (admin/profissional) · POST /api/clientes (admin)
export async function GET(req: Request) {
  try {
    const usuario = exigirUsuario(req);
    if (usuario.papel === "cliente") {
      const clientes = listarClientes(usuario.empresaId).filter((c) => c.id === usuario.clienteId);
      return json({ clientes });
    }
    return json({ clientes: listarClientes(usuario.empresaId) });
  } catch (erro) {
    return respostaErro(erro);
  }
}

export async function POST(req: Request) {
  try {
    const usuario = exigirUsuario(req);
    exigirAdmin(usuario);
    const dados = clienteSchema.parse(await lerJson(req));
    const cliente = criarCliente(usuario.empresaId, dados.nome, dados.email, dados.telefone);
    return json({ cliente }, 201);
  } catch (erro) {
    return respostaErro(erro);
  }
}
