import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import Connexion from './Connexion';
import Medecin from './Medecin';
import Patient from './Patient';
import Pharmacie from './Pharmacie';
import Nephrologue from './Nephrologue';
import Aidant from './Aidant';
import { typeDeCompte } from './donnees';
import './index.css';
import './yaqadha.css'; // l'identité visuelle Yaqadha, par-dessus les styles d'origine
import './mobile.css'; // en dernier : les règles pour téléphone l'emportent

export default function App() {
  const [session, setSession] = useState(undefined); // undefined = pas encore vérifié
  const [role, setRole] = useState(null);            // 'medecin', 'patient', 'pharmacie', 'nephrologue' ou 'aidant'

  // Au démarrage : y a-t-il déjà quelqu'un de connecté ? Puis on écoute les connexions et déconnexions.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_evenement, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // Une fois connecté : quel type de compte ? (médecin, pharmacie, néphrologue, aidant, sinon patient)
  // Lot D : on cherche le compte dans chaque table de comptes (voir typeDeCompte dans donnees.js).
  const idCompte = session?.user.id;
  useEffect(() => {
    setRole(null);
    if (!idCompte) return;
    typeDeCompte(idCompte).then(setRole).catch(() => setRole('patient'));
  }, [idCompte]);

  const quitter = () => supabase.auth.signOut();

  if (session === undefined || (session && !role)) return <p className="attente plein-ecran">Chargement…</p>;
  if (!session) return <Connexion />;
  if (role === 'medecin') return <Medecin quitter={quitter} />;
  if (role === 'pharmacie') return <Pharmacie quitter={quitter} compte={session.user} />;
  if (role === 'nephrologue') return <Nephrologue quitter={quitter} compte={session.user} />;
  if (role === 'aidant') return <Aidant quitter={quitter} />;
  return <Patient quitter={quitter} />;
}

// Le logo Yaqadha : deux reins dont les uretères dessinent un « Y », un point au-dessus,
// le nom en latin et en arabe. Le rein de gauche prend la couleur du texte (blanc sur les barres),
// celui de droite une couleur d'accent qu'on peut changer avec la variable CSS --rein-droit.
const REIN = 'M9 3C5 3 3 6.5 3 11s2 9 6 9c2.5 0 4-1.5 4-3.5 0-2-1.5-2.5-1.5-4.5S13 9.5 13 7.5C13 5 11.5 3 9 3z';
export function Logo() {
  return (
    <div className="logo">
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="7" r="3.5" fill="currentColor" />
        <path d={REIN} transform="translate(3 9) scale(1.4)" fill="currentColor" />
        <path d={REIN} transform="translate(45 9) scale(-1.4 1.4)" fill="var(--rein-droit, #C9B8F0)" />
        <path d="M20 26c3 4 4 9 4 18M28 26c-3 4-4 9-4 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
      </svg>
      <span className="logo-nom"><b>Yaqadha</b><small lang="ar">يقظة</small></span>
    </div>
  );
}
