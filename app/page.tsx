import { redirect } from "next/navigation";
import { usuarioAtual } from "@/lib/auth/atual";

export default async function Inicio() {
  const usuario = await usuarioAtual();
  redirect(usuario ? "/painel" : "/login");
}
