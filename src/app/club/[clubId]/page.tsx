import Link from "next/link";
import { Suspense } from "react";
import { exigerRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { LIBELLES_ROLES, rolesDansClub } from "@/lib/roles";

export default function EspacePersonnel({ params }: PageProps<"/club/[clubId]">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-8">
      <Suspense fallback={<p>Chargement…</p>}>
        <ContenuEspace params={params} />
      </Suspense>
    </main>
  );
}

async function ContenuEspace({ params }: Pick<PageProps<"/club/[clubId]">, "params">) {
  const { clubId } = await params;
  // Tout rôle du personnel dans ce club ouvre cette page.
  const { roles } = await exigerRole(clubId);
  const supabase = await createClient();
  const { data: club } = await supabase.from("clubs").select("nom").eq("id", clubId).maybeSingle();
  const mesRoles = rolesDansClub(roles, clubId);

  return (
    <>
      <h1 className="text-2xl font-semibold">{club?.nom ?? "Club"}</h1>
      <p className="text-sm text-neutral-600">Vos rôles : {mesRoles.map((r) => LIBELLES_ROLES[r]).join(", ")}</p>
      <ul className="list-disc pl-5">
        <li><Link href={`/club/${clubId}/departs`} className="underline">Feuille de départs</Link></li>
        <li><Link href={`/club/${clubId}/competitions`} className="underline">Compétitions</Link></li>
        <li><Link href={`/club/${clubId}/membres`} className="underline">Membres du club</Link></li>
        {mesRoles.some((r) => r === "accueil" || r === "admin" || r === "comite") ? (
          <li><Link href={`/club/${clubId}/cotisations`} className="underline">Cotisations</Link></li>
        ) : null}
        {mesRoles.includes("admin") ? (
          <li><Link href={`/club/${clubId}/admin`} className="underline">Administration du club</Link></li>
        ) : null}
        <li><Link href="/compte" className="underline">Mon compte</Link></li>
      </ul>
    </>
  );
}
