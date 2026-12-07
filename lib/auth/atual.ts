import { cookies } from "next/headers";
import { NOME_COOKIE_SESSAO, hashToken } from "./senhas";
import { apagarSessao, buscarSessao, buscarUsuarioPorId } from "@/lib/repositorios/repositorios";
import type { Usuario } from "@/lib/dominio/tipos";

// Usuário atual em Server Components (lê o cookie via next/headers).
export async function usuarioAtual(): Promise<Usuario | null> {
  const token = (await cookies()).get(NOME_COOKIE_SESSAO)?.value;
  if (!token) return null;
  const sessao = buscarSessao(hashToken(token));
  if (!sessao) return null;
  if (Date.parse(sessao.expiraEm) <= Date.now()) {
    apagarSessao(hashToken(token));
    return null;
  }
  return buscarUsuarioPorId(sessao.usuarioId);
}
