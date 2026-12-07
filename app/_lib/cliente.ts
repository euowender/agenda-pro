// Helpers de fetch das telas (client components).
// Centralizam: JSON, mensagem de erro do servidor e redirect para /login
// quando a sessão expirou (401) — sem isso, as telas mostravam listas
// vazias silenciosamente para usuários deslogados.

export interface UsuarioAtual {
  id: number;
  nome: string;
  email: string;
  papel: "admin" | "profissional" | "cliente";
  empresaId: number;
  profissionalId: number | null;
  clienteId: number | null;
}

async function tratar<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    window.location.href = "/login";
    throw new Error("Sessão expirada. Faça login novamente.");
  }
  const dados = (await res.json().catch(() => ({}))) as T & { erro?: string };
  if (!res.ok) {
    throw new Error(dados.erro ?? "Não foi possível concluir a operação.");
  }
  return dados;
}

export async function buscarJson<T>(url: string): Promise<T> {
  return tratar<T>(await fetch(url));
}

export async function enviarJson<T>(url: string, corpo?: unknown): Promise<T> {
  return tratar<T>(
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
    }),
  );
}

export async function buscarUsuarioAtual(): Promise<UsuarioAtual> {
  const dados = await buscarJson<{ usuario: UsuarioAtual }>("/api/auth/me");
  return dados.usuario;
}
