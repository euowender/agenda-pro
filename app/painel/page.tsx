import { redirect } from "next/navigation";
import { usuarioAtual } from "@/lib/auth/atual";
import { podeVerAgendamento } from "@/lib/dominio/autorizacao";
import {
  listarAgendamentos,
  listarClientes,
  listarNotificacoes,
  listarProfissionais,
  listarServicos,
} from "@/lib/repositorios/repositorios";

export default async function Painel() {
  const usuario = await usuarioAtual();
  if (!usuario) redirect("/login");

  const hoje = new Date();
  const inicioDia = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).toISOString();
  const fimDia = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 1).toISOString();

  // Escopo do papel aplicado na consulta (cliente/profissional só contam
  // o que podem ver); "ate" é exclusivo, então [inicioDia, fimDia) é hoje.
  const escopo =
    usuario.papel === "profissional"
      ? { profissionalId: usuario.profissionalId ?? -1 }
      : usuario.papel === "cliente"
        ? { clienteId: usuario.clienteId ?? -1 }
        : undefined;
  const doDia = listarAgendamentos(usuario.empresaId, {
    de: inicioDia,
    ate: fimDia,
    escopo,
  }).itens.filter((a) => podeVerAgendamento(usuario, a));
  const ativos = doDia.filter((a) => a.status === "agendado");
  const totalClientes =
    usuario.papel === "cliente"
      ? listarClientes(usuario.empresaId).filter((c) => c.id === usuario.clienteId).length
      : listarClientes(usuario.empresaId).length;
  const notificacoes = usuario.papel === "admin" ? listarNotificacoes(usuario.empresaId) : [];
  const pendentes = notificacoes.filter((n) => n.status === "pendente").length;

  return (
    <>
      <h1>Painel</h1>
      <p className="pequeno">Olá, {usuario.nome}. Resumo da sua empresa hoje.</p>
      <div className="grade">
        <div className="cartao"><div className="numero">{ativos.length}</div><div className="rotulo">Agendamentos hoje</div></div>
        <div className="cartao"><div className="numero">{listarProfissionais(usuario.empresaId).length}</div><div className="rotulo">Profissionais</div></div>
        <div className="cartao"><div className="numero">{listarServicos(usuario.empresaId).length}</div><div className="rotulo">Serviços</div></div>
        <div className="cartao"><div className="numero">{totalClientes}</div><div className="rotulo">Clientes</div></div>
        {usuario.papel === "admin" && (
          <div className="cartao"><div className="numero">{pendentes}</div><div className="rotulo">Notificações pendentes</div></div>
        )}
      </div>
      <h2>Agenda de hoje</h2>
      {ativos.length === 0 ? (
        <div className="cartao">Nenhum agendamento para hoje. Vá em <strong>Agenda</strong> para criar o primeiro.</div>
      ) : (
        ativos.map((a) => (
          <div className="cartao linha" key={a.id}>
            <span>{new Date(a.inicio).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} – {new Date(a.fim).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>
            <span className="selo">{a.status}</span>
          </div>
        ))
      )}
    </>
  );
}
