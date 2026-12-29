import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_RETOUR } from "@/lib/inscription";
import { cheminDeRetour } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

// Liens reçus par e-mail : confirmation du compte ou mot de passe oublié. Deux formes acceptées :
// - ?code=… (modèle d'e-mail d'origine de Supabase) : ne marche que dans le navigateur qui a fait la demande ;
// - ?token_hash=…&type=… (modèle conseillé, voir README) : marche partout, y compris depuis l'appli installée.
export async function GET(request: NextRequest) {
  const parametres = request.nextUrl.searchParams;
  const code = parametres.get("code");
  const jeton = parametres.get("token_hash");
  const type = parametres.get("type") === "recovery" ? "recovery" : "email";
  const destination = request.nextUrl.clone();
  destination.search = "";

  const supabase = await createClient();
  let recuperation = false;
  let valide = false;
  if (jeton) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: jeton, type });
    valide = !error;
    recuperation = type === "recovery";
  } else if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    valide = !error;
    recuperation = (data as { redirectType?: string | null }).redirectType === "recovery";
  }

  // La page demandée avant l'inscription, si le lien est ouvert dans le même navigateur.
  const retour = cheminDeRetour(request.cookies.get(COOKIE_RETOUR)?.value);
  if (!valide) {
    destination.pathname = "/connexion";
    destination.search = `?lien=invalide&retour=${encodeURIComponent(retour)}`;
    return NextResponse.redirect(destination);
  }
  if (recuperation) {
    destination.pathname = "/compte/mot-de-passe";
    return NextResponse.redirect(destination);
  }
  const reponse = NextResponse.redirect(new URL(retour, request.nextUrl.origin));
  reponse.cookies.set(COOKIE_RETOUR, "", { path: "/auth", maxAge: 0 });
  return reponse;
}
