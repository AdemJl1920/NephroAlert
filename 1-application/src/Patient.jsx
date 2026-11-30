// Patient.jsx : l'espace patient (sur téléphone, installable comme une application)
// Le patient voit ses mesures, ses messages et son prochain bilan. Jamais son stade ni son diagnostic.
import { useEffect, useRef, useState } from 'react';
import { Logo } from './App';
import { chargerTout, ajouterMesure, marquerLus, accepterConsentement } from './donnees';
import { prochainBilan } from './clinique';
import { supabase } from './supabase';
import { TEXTES } from './textesPatient';
import './patient.css';

// La langue choisie est gardée sur le téléphone pour la prochaine visite
function langueDeDepart() {
  try { return localStorage.getItem('langue') === 'ar' ? 'ar' : 'fr'; } catch { return 'fr'; }
}

export default function Patient({ quitter }) {
  const [patients, setPatients] = useState(null);
  const [erreur, setErreur] = useState('');
  const [langue, setLangue] = useState(langueDeDepart);
  const [annonce, setAnnonce] = useState('');
  const installation = useInstallation();
  const t = TEXTES[langue];

  async function rafraichir() {
    try {
      // La base ne renvoie que le dossier du compte connecté (règles RLS)
      setPatients(await chargerTout());
    } catch (e) { setErreur(e.message); }
  }
  useEffect(() => { rafraichir(); }, []);

  // Temps réel : un rappel envoyé par le médecin apparaît tout de suite
  const derniers = useRef({ rafraichir, t });
  useEffect(() => { derniers.current = { rafraichir, t }; });
  useEffect(() => {
    const canal = supabase.channel('messages-patient')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'rappels' }, () => {
        setAnnonce(derniers.current.t.nouveauMessage);
        derniers.current.rafraichir();
      })
      .subscribe();
    return () => { supabase.removeChannel(canal); };
  }, []);
  useEffect(() => {
    if (!annonce) return;
    const minuteur = setTimeout(() => setAnnonce(''), 5000);
    return () => clearTimeout(minuteur);
  }, [annonce]);

  function changerLangue(l) {
    setLangue(l);
    try { localStorage.setItem('langue', l); } catch { /* stockage indisponible : la langue vaut pour cette visite */ }
  }

  const moi = patients?.[0];

  return (
    <div className="carnet" dir={langue === 'ar' ? 'rtl' : 'ltr'} lang={langue}>
      <header className="carnet-barre">
        <Logo />
        <div className="carnet-actions">
          <div className="langues" role="group" aria-label="Langue">
            <button className={langue === 'fr' ? 'actif' : ''} onClick={() => changerLangue('fr')}>FR</button>
            <button className={langue === 'ar' ? 'actif' : ''} onClick={() => changerLangue('ar')} lang="ar">عربي</button>
          </div>
          <button onClick={quitter}>{t.deconnexion}</button>
        </div>
      </header>

      {erreur && <p className="erreur">{t.erreurBase} {erreur}</p>}
      {!erreur && !patients && <p className="attente">{t.chargement}</p>}
      {patients && !moi && <p className="erreur">{t.aucunDossier}</p>}

      {moi && moi.consentements.length === 0 && <Consentement t={t} patient={moi} rafraichir={rafraichir} />}
      {moi && moi.consentements.length > 0 && (
        <Carnet t={t} langue={langue} moi={moi} rafraichir={rafraichir} installation={installation} />
      )}
      {annonce && <div className="annonce" role="status">{annonce}</div>}
    </div>
  );
}

// ---------- Installation sur le téléphone (PWA) ----------
// Chrome propose l'installation via l'événement « beforeinstallprompt » : on le garde pour un bouton.
function useInstallation() {
  const [invite, setInvite] = useState(null);
  useEffect(() => {
    const garder = e => { e.preventDefault(); setInvite(e); };
    window.addEventListener('beforeinstallprompt', garder);
    return () => window.removeEventListener('beforeinstallprompt', garder);
  }, []);
  if (!invite) return null;
  return async () => { invite.prompt(); await invite.userChoice; setInvite(null); };
}

// ---------- Consentement : demandé une seule fois, avant tout ----------
function Consentement({ t, patient, rafraichir }) {
  const [coche, setCoche] = useState(false);
  async function accepter() { await accepterConsentement(patient.id); await rafraichir(); }
  return (
    <main>
      <section className="carte-patient consentement">
        <h1>{t.consentTitre}</h1>
        {t.consentTexte.map(p => <p key={p}>{p}</p>)}
        <label className="case">
          <input type="checkbox" checked={coche} onChange={e => setCoche(e.target.checked)} />
          <span>{t.consentCase}</span>
        </label>
        <button className="plein large" disabled={!coche} onClick={accepter}>{t.consentBouton}</button>
      </section>
    </main>
  );
}

// ---------- Le carnet du patient ----------
function Carnet({ t, langue, moi, rafraichir, installation }) {
  const [sys, setSys] = useState('');
  const [dia, setDia] = useState('');
  const date = d => new Date(d).toLocaleDateString(langue === 'ar' ? 'ar-TN' : 'fr-FR');

  // Le patient voit seulement ce qui concerne ses mesures et son dépistage. Jamais le stade ni le diagnostic.
  const types = moi.analyse.alertes.map(a => a.type);
  const tensionHaute = types.includes('hta_non_controlee');
  const dernierBilan = [...moi.bilans].sort((a, b) => new Date(a.date_bilan) - new Date(b.date_bilan)).at(-1);
  const prochain = prochainBilan(dernierBilan);
  const bilanAFaire = types.includes('depistage_retard') || prochain.enRetard;
  const mesures = [...moi.mesures].sort((a, b) => new Date(b.date_mesure) - new Date(a.date_mesure));
  const derniere = mesures[0];

  async function envoyer(s, d) { await ajouterMesure(moi.id, s, d); setSys(''); setDia(''); await rafraichir(); }
  // Biocapteur simulé : une mesure tirée au hasard, comme si le tensiomètre l'envoyait
  const simuler = () => envoyer(130 + Math.round(Math.random() * 30), 80 + Math.round(Math.random() * 18));

  return (
    <main>
      <h1>{t.bonjour} {moi.nom.split(' ')[0]}</h1>
      {installation && <button className="installer" onClick={installation}>{t.installer}</button>}

      <Messages t={t} date={date} rappels={moi.rappels} rafraichir={rafraichir} />

      {tensionHaute && (
        <div className="message urgent"><strong>{t.tensionHauteT}</strong><span>{t.tensionHauteS}</span></div>
      )}
      {bilanAFaire && (
        <div className="message"><strong>{t.bilanT}</strong><span>{t.bilanS}</span></div>
      )}
      {!tensionHaute && !bilanAFaire && (
        <div className="message calme"><strong>{t.calmeT}</strong><span>{t.calmeS}</span></div>
      )}

      <section className="carte-patient prochain">
        <h2>{t.prochainTitre}</h2>
        <p className={prochain.enRetard ? 'prochain-date retard' : 'prochain-date'}>
          {prochain.enRetard ? t.prochainMaintenant : <>{t.prochainAvant} <b>{date(prochain.date)}</b></>}
        </p>
        <small>{t.prochainDetail(prochain.parAn)}</small>
      </section>

      <section className="tension">
        <h2>{t.maTension}</h2>
        <div className="tension-valeur" dir="ltr">
          {derniere ? <>{derniere.systolique}<span>/</span>{derniere.diastolique}</> : '—'}
          <small>{derniere ? `${t.mesureeLe} ${date(derniere.date_mesure)}` : t.aucuneMesure}</small>
        </div>

        <button className="plein large" onClick={simuler}>{t.recevoir}</button>
        <small className="note">{t.capteurSimule}</small>

        <form onSubmit={e => { e.preventDefault(); envoyer(Number(sys), Number(dia)); }}>
          <label>{t.saisirMain}</label>
          <input type="number" placeholder={t.systolique} value={sys} onChange={e => setSys(e.target.value)} required />
          <input type="number" placeholder={t.diastolique} value={dia} onChange={e => setDia(e.target.value)} required />
          <button>{t.enregistrer}</button>
        </form>

        {mesures.length > 1 && <CourbeTension t={t} mesures={mesures.slice(0, 14).reverse()} />}
      </section>

      <section className="conseils">
        <h2>{t.conseilsTitre}</h2>
        <ul>{t.conseils.map(([titre, texte]) => <li key={titre}><b>{titre}</b> {texte}</li>)}</ul>
      </section>

      <small className="note centre">{t.prototype}</small>
    </main>
  );
}

// ---------- Messages du médecin (rappels) ----------
function Messages({ t, date, rappels, rafraichir }) {
  if (!rappels.length) return null;
  const nonLus = rappels.filter(r => !r.lu_le);
  async function lire() { await marquerLus(nonLus.map(r => r.id)); await rafraichir(); }
  return (
    <section className="carte-patient messages">
      <h2>{t.messagesTitre}</h2>
      <ul>
        {rappels.slice(0, 4).map(r => (
          <li key={r.id} className={r.lu_le ? '' : 'non-lu'}>
            {!r.lu_le && <em>{t.nouveau}</em>}
            <span>{t.rappel[r.type](r.detail)}</span>
            <small>{date(r.envoye_le)}</small>
          </li>
        ))}
      </ul>
      {nonLus.length > 0 && <button onClick={lire}>{t.lu}</button>}
    </section>
  );
}

// ---------- Courbe des tensions : la bande au-dessus de 135/85 est teintée ----------
// Dates de l'axe en chiffres (jj/mm) : lisibles dans les deux langues, sans problème de sens d'écriture
const jourMois = d => new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });

function CourbeTension({ t, mesures }) {
  const L = 480, H = 200, g = 34, d = 12, h = 14, b = 26;
  const min = 60, max = 180;
  const x = i => g + (i * (L - g - d)) / Math.max(mesures.length - 1, 1);
  const y = v => h + ((max - Math.min(Math.max(v, min), max)) / (max - min)) * (H - h - b);
  const trace = cle => mesures.map((m, i) => `${x(i)},${y(m[cle])}`).join(' ');
  return (
    <figure className="courbe-tension">
      <figcaption>{t.courbeTitre} · <span>{t.objectif}</span></figcaption>
      <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label={t.courbeTitre} dir="ltr">
        <rect x={g} y={y(max)} width={L - g - d} height={y(135) - y(max)} className="zone-haute" />
        {[80, 120, 160].map(v => (
          <g key={v}>
            <line x1={g} x2={L - d} y1={y(v)} y2={y(v)} className="grille" />
            <text x={g - 6} y={y(v) + 4} textAnchor="end" className="axe">{v}</text>
          </g>
        ))}
        <line x1={g} x2={L - d} y1={y(135)} y2={y(135)} className="seuil" />
        <line x1={g} x2={L - d} y1={y(85)} y2={y(85)} className="seuil" />
        <polyline points={trace('systolique')} className="trace sys" />
        <polyline points={trace('diastolique')} className="trace dia" />
        {mesures.map((m, i) => (
          <g key={m.id}>
            <circle cx={x(i)} cy={y(m.systolique)} r="3.5" className={m.systolique >= 135 ? 'point haut' : 'point'} />
            <circle cx={x(i)} cy={y(m.diastolique)} r="3.5" className={m.diastolique >= 85 ? 'point haut' : 'point'} />
          </g>
        ))}
        <text x={g} y={H - 6} className="axe">{jourMois(mesures[0].date_mesure)}</text>
        <text x={L - d} y={H - 6} textAnchor="end" className="axe">{jourMois(mesures.at(-1).date_mesure)}</text>
      </svg>
    </figure>
  );
}
