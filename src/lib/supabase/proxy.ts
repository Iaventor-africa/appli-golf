import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Pages réservées aux comptes connectés. Le contrôle fin par rôle se fait dans chaque page.
const PREFIXES_PROTEGES = ["/compte", "/club", "/reserver", "/competitions"];

/** Rafraîchit la session Supabase à chaque requête et renvoie vers la connexion si besoin. */
export async function mettreAJourSession(request: NextRequest) {
  // Quand Supabase n'accepte pas l'adresse de retour d'un lien e-mail, il renvoie sur l'accueil avec le code.
  if (request.nextUrl.pathname === "/" && request.nextUrl.searchParams.has("code")) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/confirmer";
    return NextResponse.redirect(url);
  }

  let reponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          reponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => reponse.cookies.set(name, value, options));
        },
      },
    },
  );

  // Ne rien intercaler entre la création du client et cet appel : il rafraîchit le jeton.
  const { data } = await supabase.auth.getClaims();
  const connecte = Boolean(data?.claims?.sub);

  const chemin = request.nextUrl.pathname;
  if (!connecte && PREFIXES_PROTEGES.some((p) => chemin === p || chemin.startsWith(`${p}/`))) {
    const url = request.nextUrl.clone();
    url.pathname = "/connexion";
    // Avec les paramètres : le club et le jour choisis ne se perdent pas.
    url.search = `?retour=${encodeURIComponent(chemin + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }

  return reponse;
}
