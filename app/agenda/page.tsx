"use client";

import { useEffect, useState } from "react";

interface Item { id: number; nome: string }
interface Agendamento {
  id: number; profissionalId: number; servicoId: number; clienteId: number;
  inicio: string; fim: string; status: string;
}

export default function Agenda() {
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

  async function carregar() {
    const [p, s, c, a] = await Promise.all([
      fetch("/api/profissionais").then((r) => r.json()),
      fetch("/api/servicos").then((r) => r.json()),
      fetch("/api/clientes").then((r) => r.json()),
      fetch("/api/agendamentos").then((r) => r.json()),
    ]);
    setProfissionais(p.profissionais ?? []);
    setServicos(s.servicos ?? []);
    setClientes(c.clientes ?? []);
    setAgendamentos(a.agendamentos ?? []);
  }

  useEffect(() => { carregar(); }, []);

  async function agendar(e: React.FormEvent) {
    e.preventDefault();
    setErro(""); setSucesso(""); setEnviando(true);
    try {
      const res = await fetch("/api/agendamentos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profissionalId: Number(profissionalId),
          servicoId: Number(servicoId),
          clienteId: Number(clienteId),
          inicio: new Date(inicio).toISOString(),
        }),
      });
      const dados = await res.json().catch(() => ({}));
      if (!res.ok) { setErro(dados.erro ?? "Não foi possível agendar."); return; }
      setSucesso("Agendamento criado e notificação enfileirada.");
      await carregar();
    } finally { setEnviando(false); }
  }

  async function cancelar(id: number) {
    setErro(""); setSucesso("");
    const res = await fetch(`/api/agendamentos/${id}/cancelar`, { method: "POST" });
    const dados = await res.json().catch(() => ({}));
    if (!res.ok) { setErro(dados.erro ?? "Não foi possível cancelar."); return; }
    setSucesso("Agendamento cancelado.");
    await carregar();
  }

  const nomeDe = (lista: Item[], id: number) => lista.find((i) => i.id === id)?.nome ?? `#${id}`;

  return (
    <>
      <h1>Agenda</h1>
      {erro && <div className="erro">{erro}</div>}
      {sucesso && <div className="sucesso">{sucesso}</div>}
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
          <select id="cli" value={clienteId} onChange={(e) => setClienteId(e.target.value)} required>
            <option value="">Selecione…</option>
            {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
          <label htmlFor="ini">Início</label>
          <input id="ini" type="datetime-local" value={inicio} onChange={(e) => setInicio(e.target.value)} required />
          <button className="botao" type="submit" disabled={enviando}>{enviando ? "Agendando…" : "Agendar"}</button>
        </form>
      </div>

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
            <div style={{ display: "flex", gap: "0.6rem", alignItems: "center" }}>
              <span className={`selo ${a.status === "cancelado" ? "cancelado" : a.status === "concluido" ? "concluido" : ""}`}>{a.status}</span>
              {a.status === "agendado" && (
                <button className="botao secundario" onClick={() => cancelar(a.id)}>Cancelar</button>
              )}
            </div>
          </div>
        ))
      )}
    </>
  );
}
