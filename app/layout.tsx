import type { Metadata } from "next";
import Link from "next/link";
import { usuarioAtual } from "@/lib/auth/atual";
import { BotaoSair } from "./botao-sair";
import "./globals.css";

export const metadata: Metadata = {
  title: "AgendaPro — agendamento multi-tenant",
  description: "SaaS de agendamento com profissionais, serviços, conflitos de horário e notificações.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const usuario = await usuarioAtual();
  return (
    <html lang="pt-BR">
      <body>
        <header className="topo">
          <div className="marca">Agenda<span>Pro</span></div>
          <nav aria-label="Principal">
            {usuario ? (
              <>
                <Link href="/painel">Painel</Link>
                <Link href="/agenda">Agenda</Link>
                <Link href="/servicos">Serviços</Link>
                <Link href="/profissionais">Profissionais</Link>
                <span className="pequeno">{usuario.nome} ({usuario.papel})</span>
                <BotaoSair />
              </>
            ) : (
              <Link href="/login">Entrar</Link>
            )}
          </nav>
        </header>
        <main className="conteudo">{children}</main>
      </body>
    </html>
  );
}
