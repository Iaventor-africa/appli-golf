import { NextResponse, type NextRequest } from "next/server";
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

  if (valide) {
    destination.pathname = recuperation ? "/compte/mot-de-passe" : "/compte";
  } else {
    destination.pathname = "/connexion";
    destination.search = "?lien=invalide";
  }
  return NextResponse.redirect(destination);
}
