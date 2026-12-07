"use client";

import { useCallback, useEffect, useState } from "react";
import { buscarJson, buscarUsuarioAtual, enviarJson, type UsuarioAtual } from "../_lib/cliente";

interface Servico { id: number; nome: string; duracaoMin: number; precoCentavos: number; ativo: boolean }

export default function Servicos() {
  const [usuario, setUsuario] = useState<UsuarioAtual | null>(null);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [nome, setNome] = useState("");
  const [duracaoMin, setDuracaoMin] = useState(30);
  const [preco, setPreco] = useState("0");
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const [eu, dados] = await Promise.all([
        buscarUsuarioAtual(),
        buscarJson<{ servicos: Servico[] }>("/api/servicos"),
      ]);
      setUsuario(eu);
      setServicos(dados.servicos ?? []);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível carregar os serviços.");
    } finally {
      setCarregando(false);
    }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  function precoEmCentavos(texto: string): number | null {
    // Aceita "120", "120,50" e "1.234,56" (pt-BR); rejeita o resto em vez
    // de transformar silenciosamente em R$ 0.
    const limpo = texto.trim().replace(/\./g, "").replace(",", ".");
    if (limpo === "") return 0;
    const valor = Number(limpo);
    if (!Number.isFinite(valor) || valor < 0) return null;
    return Math.round(valor * 100);
  }

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    setErro(""); setSucesso("");
    const precoCentavos = precoEmCentavos(preco);
    if (precoCentavos === null) {
      setErro("Preço inválido. Use um valor como 120 ou 120,50.");
      return;
    }
    try {
      await enviarJson("/api/servicos", { nome, duracaoMin, precoCentavos });
      setSucesso("Serviço criado.");
      setNome("");
      await carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível criar o serviço.");
    }
  }

  return (
    <>
      <h1>Serviços</h1>
      {erro && <div className="erro" role="alert">{erro}</div>}
      {sucesso && <div className="sucesso" role="status">{sucesso}</div>}
      {carregando ? (
        <div className="cartao" role="status">Carregando serviços…</div>
      ) : usuario?.papel === "admin" ? (
      <div className="cartao">
        <h2>Novo serviço</h2>
        <form onSubmit={criar}>
          <label htmlFor="nome">Nome</label>
          <input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} required />
          <label htmlFor="dur">Duração (minutos)</label>
          <input id="dur" type="number" min={5} max={480} value={duracaoMin} onChange={(e) => setDuracaoMin(Number(e.target.value))} required />
          <label htmlFor="preco">Preço (R$)</label>
          <input id="preco" value={preco} onChange={(e) => setPreco(e.target.value)} inputMode="decimal" placeholder="Ex.: 120,00" />
          <button className="botao" type="submit">Criar serviço</button>
        </form>
      </div>
      ) : (
        <div className="cartao"><p>Apenas administradores podem cadastrar serviços.</p></div>
      )}
      {!carregando && servicos.length === 0 && (
        <div className="cartao">Nenhum serviço cadastrado ainda.</div>
      )}
      {servicos.map((s) => (
        <div className="cartao linha" key={s.id}>
          <div><strong>{s.nome}</strong><div className="pequeno">{s.duracaoMin} min</div></div>
          <span>{(s.precoCentavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</span>
        </div>
      ))}
    </>
  );
}
