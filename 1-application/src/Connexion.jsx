import { useState } from 'react';
import { supabase } from './supabase';
import { Logo } from './App';
import { Icone } from './Icones';
import './connexion.css';

// Comptes fictifs : boutons de remplissage affichés SEULEMENT en local (npm run dev).
// Dans la version en ligne (npm run build), import.meta.env.DEV vaut false : la liste est vide
// et le mot de passe n'est même pas copié dans le code envoyé au navigateur.
const MOT_DE_PASSE_DEMO = import.meta.env.DEV ? 'Nephro2026!' : '';
const COMPTES = !import.meta.env.DEV ? [] : [
  ['Médecin', 'medecin@nephroalert.demo'],
  ['Ali Ben Salah', 'ali@nephroalert.demo'],
  ['Fatma Trabelsi', 'fatma@nephroalert.demo'],
  ['Hedi Mansour', 'hedi@nephroalert.demo'],
  ['Salma Jaziri', 'salma@nephroalert.demo'],
  // Lot D : les comptes du réseau de soins
  ['Pharmacie', 'pharmacie@nephroalert.demo'],
  ['Néphrologue', 'nephrologue@nephroalert.demo'],
  ['Aidant de Fatma', 'aidant@nephroalert.demo'],
];

export default function Connexion() {
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [voirMdp, setVoirMdp] = useState(false);   // afficher le mot de passe en clair
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);

  async function connecter(e) {
    e.preventDefault();
    setErreur(''); setEnvoi(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password: motDePasse });
    setEnvoi(false);
    if (error) setErreur('E-mail ou mot de passe incorrect.');
    // En cas de succès, App.jsx est prévenu tout seul et affiche le bon espace.
  }

  return (
    <div className="accueil">
      <section className="accueil-marque">
        <Logo />
        <h1>Prévenir la maladie rénale avant qu'elle s'installe.</h1>
        <p>
          Yaqadha repère les patients diabétiques et hypertendus à risque,
          rappelle les dépistages et propose des alertes que le médecin valide.
        </p>
        <small>Prototype de démonstration. Tous les patients sont fictifs.</small>

        {/* Le même message en arabe, écrit de droite à gauche */}
        <div className="accueil-ar" dir="rtl" lang="ar">
          <h2>الوقاية من أمراض الكلى قبل أن تستفحل.</h2>
          <p>
            يرصد تطبيق يقظة مرضى السكري وارتفاع ضغط الدم المعرّضين للخطر،
            ويذكّر بمواعيد الفحوص، ويقترح تنبيهات يصادق عليها الطبيب.
          </p>
          <small>نموذج تجريبي للعرض. جميع المرضى افتراضيون.</small>
        </div>
      </section>

      <section className="accueil-choix">
        <form className="connexion" onSubmit={connecter}>
          <h2>Se connecter</h2>
          <label htmlFor="email">E-mail</label>
          <input id="email" type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required />
          <label htmlFor="mdp">Mot de passe</label>
          <div className="champ-mdp">
            <input id="mdp" type={voirMdp ? 'text' : 'password'} autoComplete="current-password" value={motDePasse} onChange={e => setMotDePasse(e.target.value)} required />
            <button type="button" className="voir-mdp" onClick={() => setVoirMdp(!voirMdp)}
              aria-label={voirMdp ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} aria-pressed={voirMdp}
              title={voirMdp ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}>
              <Icone nom={voirMdp ? 'oeilBarre' : 'oeil'} taille={18} />
            </button>
          </div>
          {erreur && <p className="erreur">{erreur}</p>}
          <button className="plein large" disabled={envoi}>{envoi ? 'Connexion…' : 'Se connecter'}</button>
        </form>

        {COMPTES.length > 0 && <div className="comptes-demo">
          <p>Comptes de démonstration : cliquez pour remplir le formulaire.</p>
          <div>
            {COMPTES.map(([nom, adresse]) => (
              <button key={adresse} type="button" onClick={() => { setEmail(adresse); setMotDePasse(MOT_DE_PASSE_DEMO); setErreur(''); }}>
                {nom}
              </button>
            ))}
          </div>
        </div>}
      </section>
    </div>
  );
}
