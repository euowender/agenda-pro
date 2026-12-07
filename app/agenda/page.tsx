"use client";

import { useCallback, useEffect, useState } from "react";
import { buscarJson, buscarUsuarioAtual, enviarJson, type UsuarioAtual } from "../_lib/cliente";

interface Item { id: number; nome: string }
interface Agendamento {
  id: number; profissionalId: number; servicoId: number; clienteId: number;
  inicio: string; fim: string; status: string;
}

export default function Agenda() {
  const [usuario, setUsuario] = useState<UsuarioAtual | null>(null);
  const [profissionais, setProfissionais] = useState<Item[]>([]);
  const [servicos, setServicos] = useState<Item[]>([]);
  const [clientes, setClientes] = useState<Item[]>([]);
  const [agendamentos, setAgendamentos] = useState<Agendamento[]>([]);
  const [profissionalId, setProfissionalId] = useState("");
  const [servicoId, setServicoId] = useState("");
  const [clienteId, setClienteId] = useState("");
  const [inicio, setInicio] = useState("");
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [processandoId, setProcessandoId] = useState<number | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const [eu, p, s, c, a] = await Promise.all([
        buscarUsuarioAtual(),
        buscarJson<{ profissionais: Item[] }>("/api/profissionais"),
        buscarJson<{ servicos: Item[] }>("/api/servicos"),
        buscarJson<{ clientes: Item[] }>("/api/clientes"),
        buscarJson<{ agendamentos: Agendamento[] }>("/api/agendamentos?limite=200"),
      ]);
      setUsuario(eu);
      setProfissionais(p.profissionais ?? []);
      setServicos(s.servicos ?? []);
      setClientes(c.clientes ?? []);
      setAgendamentos(a.agendamentos ?? []);
      if (eu.papel === "cliente" && eu.clienteId !== null) {
        setClienteId(String(eu.clienteId));
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível carregar a agenda.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => { void carregar(); }, [carregar]);

  async function agendar(e: React.FormEvent) {
    e.preventDefault();
    setErro(""); setSucesso(""); setEnviando(true);
    try {
      await enviarJson("/api/agendamentos", {
        profissionalId: Number(profissionalId),
        servicoId: Number(servicoId),
        clienteId: Number(clienteId),
        inicio: new Date(inicio).toISOString(),
      });
      setSucesso("Agendamento criado e notificação enfileirada.");
      await carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível agendar.");
    } finally { setEnviando(false); }
  }

  async function cancelar(id: number) {
    if (!window.confirm("Cancelar este agendamento?")) return;
    setErro(""); setSucesso(""); setProcessandoId(id);
    try {
      await enviarJson(`/api/agendamentos/${id}/cancelar`);
      setSucesso("Agendamento cancelado.");
      await carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível cancelar.");
    } finally { setProcessandoId(null); }
  }

  async function concluir(id: number) {
    setErro(""); setSucesso(""); setProcessandoId(id);
    try {
      await enviarJson(`/api/agendamentos/${id}/concluir`);
      setSucesso("Agendamento concluído.");
      await carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível concluir.");
    } finally { setProcessandoId(null); }
  }

  const nomeDe = (lista: Item[], id: number) => lista.find((i) => i.id === id)?.nome ?? `#${id}`;
  const podeAgendar = usuario !== null && usuario.papel !== "profissional";
  const podeConcluir = usuario !== null && usuario.papel !== "cliente";
  const agoraMs = Date.now();

  return (
    <>
      <h1>Agenda</h1>
      {erro && <div className="erro" role="alert">{erro}</div>}
      {sucesso && <div className="sucesso" role="status">{sucesso}</div>}
      {carregando ? (
        <div className="cartao" role="status">Carregando agenda…</div>
      ) : (
        <>
          {podeAgendar ? (
            <div className="cartao">
              <h2>Novo agendamento</h2>
              <form onSubmit={agendar}>
                <label htmlFor="prof">Profissional</label>
                <select id="prof" value={profissionalId} onChange={(e) => setProfissionalId(e.target.value)} required>
                  <option value="">Selecione…</option>
                  {profissionais.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                </select>
                <label htmlFor="serv">Serviço</label>
                <select id="serv" value={servicoId} onChange={(e) => setServicoId(e.target.value)} required>
                  <option value="">Selecione…</option>
                  {servicos.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
                </select>
                <label htmlFor="cli">Cliente</label>
                <select
                  id="cli"
                  value={clienteId}
                  onChange={(e) => setClienteId(e.target.value)}
                  disabled={usuario?.papel === "cliente"}
                  required
                >
                  <option value="">Selecione…</option>
                  {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
                <label htmlFor="ini">Início</label>
                <input id="ini" type="datetime-local" value={inicio} onChange={(e) => setInicio(e.target.value)} required />
                <button className="botao" type="submit" disabled={enviando}>{enviando ? "Agendando…" : "Agendar"}</button>
              </form>
            </div>
          ) : (
            <div className="cartao">
              <p>Como profissional, você acompanha e conclui os agendamentos da sua agenda. Novos agendamentos são criados pela recepção (admin) ou pelo próprio cliente.</p>
            </div>
          )}

          <h2>Agendamentos</h2>
          {agendamentos.length === 0 ? (
            <div className="cartao">Nenhum agendamento ainda.</div>
          ) : (
            agendamentos.map((a) => (
              <div className="cartao linha" key={a.id}>
                <div>
                  <strong>{nomeDe(clientes, a.clienteId)}</strong> com {nomeDe(profissionais, a.profissionalId)}
                  <div className="pequeno">
                    {nomeDe(servicos, a.servicoId)} · {new Date(a.inicio).toLocaleString("pt-BR")} – {new Date(a.fim).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                  </div>
                </div>
                <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap" }}>
                  <span className={`selo ${a.status === "cancelado" ? "cancelado" : a.status === "concluido" ? "concluido" : ""}`}>{a.status}</span>
                  {a.status === "agendado" && podeConcluir && Date.parse(a.inicio) <= agoraMs && (
                    <button
                      className="botao"
                      onClick={() => concluir(a.id)}
                      disabled={processandoId === a.id}
                      aria-label={`Concluir agendamento de ${nomeDe(clientes, a.clienteId)}`}
                    >
                      Concluir
                    </button>
                  )}
                  {a.status === "agendado" && (
                    <button
                      className="botao secundario"
                      onClick={() => cancelar(a.id)}
                      disabled={processandoId === a.id}
                      aria-label={`Cancelar agendamento de ${nomeDe(clientes, a.clienteId)}`}
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </>
      )}
    </>
  );
}
