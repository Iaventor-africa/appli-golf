import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { ajouterMembre } from "../../actions";
import { Cadre, Titre } from "@/app/composants/cadre";
import { Formulaire } from "../../formulaire";
import { ChampsFiche, lireChoixFiche } from "../champs-fiche";

export default function NouveauMembre({ params }: PageProps<"/club/[clubId]/membres/nouveau">) {
  return <Cadre params={params} largeur="moyenne"><Contenu params={params} /></Cadre>;
}

async function Contenu({ params }: Pick<PageProps<"/club/[clubId]/membres/nouveau">, "params">) {
  const { clubId } = await params;
  await exigerRole(clubId, ["accueil", "admin"]);
  const choix = await lireChoixFiche(clubId);
  return (
    <>
      <div>
        <Link href={`/club/${clubId}/membres`} className="lien">Membres</Link>
        <Titre detail="Le membre n'a pas besoin de compte : s'il en crée un avec le même e-mail, sa fiche lui sera rattachée.">
          Ajouter un membre
        </Titre>
      </div>
      <div className="carte flex flex-col gap-5">
        <p className="message bg-marque-pale text-marque">
          Couple ou famille : créez d&apos;abord le titulaire (celui qui paie), puis rattachez-lui les autres.
          L&apos;index se calculera à partir des cartes.
        </p>
      <Formulaire action={ajouterMembre} libelle="Ajouter le membre">
        <input type="hidden" name="club_id" value={clubId} />
        <ChampsFiche choix={choix} />
      </Formulaire>
      </div>
    </>
  );
}
