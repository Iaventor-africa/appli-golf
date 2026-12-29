import Link from "next/link";
import { exigerConnexion } from "@/lib/auth";
import { libelleCompte } from "@/lib/roles";
import { Cadre, Titre } from "@/app/composants/cadre";
import { FormulaireMotDePasse } from "./formulaire";

export default function PageMotDePasse() {
  return <Cadre largeur="etroite"><ContenuMotDePasse /></Cadre>;
}

async function ContenuMotDePasse() {
  const { email, parLienEmail } = await exigerConnexion("/compte/mot-de-passe");
  return (
    <>
      <Titre detail={libelleCompte(email)}>{parLienEmail ? "Choisir un nouveau mot de passe" : "Changer mon mot de passe"}</Titre>
      <FormulaireMotDePasse demanderActuel={!parLienEmail} identifiant={email ?? ""} />
      <Link href="/compte" className="lien self-start">Retour à mon golf</Link>
    </>
  );
}
