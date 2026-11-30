import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import Connexion from './Connexion';
import Medecin from './Medecin';
import Patient from './Patient';
import './index.css';
import './mobile.css'; // en dernier : les règles pour téléphone l'emportent

export default function App() {
  const [session, setSession] = useState(undefined); // undefined = pas encore vérifié
  const [role, setRole] = useState(null);            // 'medecin' ou 'patient'

  // Au démarrage : y a-t-il déjà quelqu'un de connecté ? Puis on écoute les connexions et déconnexions.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_evenement, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // Une fois connecté : ce compte est-il un médecin ?
  // La base ne renvoie une ligne de "medecins" que si elle appartient au compte connecté.
  const idCompte = session?.user.id;
  useEffect(() => {
    setRole(null);
    if (!idCompte) return;
    supabase.from('medecins').select('user_id')
      .then(({ data }) => setRole(data?.length > 0 ? 'medecin' : 'patient'));
  }, [idCompte]);

  const quitter = () => supabase.auth.signOut();

  if (session === undefined || (session && !role)) return <p className="attente plein-ecran">Chargement…</p>;
  if (!session) return <Connexion />;
  if (role === 'medecin') return <Medecin quitter={quitter} />;
  return <Patient quitter={quitter} />;
}

// Le logo : un rein stylisé et le nom du projet
export function Logo() {
  return (
    <div className="logo">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M20 3c5 0 9 4.5 9 11s-4 15-10 15c-3.5 0-5-2-5-4.5 0-3 2.5-3.5 2.5-6.5S13 14 13 10.5C13 6 16 3 20 3z" />
        <circle cx="7" cy="16" r="3" />
      </svg>
      <span>NéphroAlert</span>
    </div>
  );
}
