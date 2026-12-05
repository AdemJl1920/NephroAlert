// Patient.jsx : l'espace patient (sur téléphone, installable comme une application)
// Le patient voit ses mesures, ses messages et son prochain bilan. Jamais son stade ni son diagnostic.
// Même cadre que l'espace médecin (Coquille.jsx), avec une barre violette et quatre pages :
// Accueil, Mes mesures, Mes médicaments, Mes résultats, Mon questionnaire, Rendez-vous, Messages, Mon profil.
import { useEffect, useRef, useState } from 'react';
import { chargerTout, ajouterMesure, ajouterValeur, accepterConsentement, noterPrise, envoyerQuestionnaire, jourLocal, VERSION_CONSENTEMENT } from './donnees';
import { useEnvoi, Conversation, RendezVous, Renouvellement, prochainRdv } from './EchangesPatient';
import { MesOrdonnances, MaPharmacie, MesAidants } from './ReseauPatient';
import SEUILS_DEFAUT from './seuilsDefaut.json';
import { prochainBilan } from './clinique';
import { supabase } from './supabase';
import { rechargerSiConnecte, useRetourAuPremierPlan } from './synchro';
import { notifier, etatPermission, demanderPermission, programmerChaqueJour, annuler, estNatif } from './notifications';
import { TEXTES } from './textesPatient';
import { Coquille, EnTete, Avatar, enTransition } from './Coquille';
import { Icone } from './Icones';
import { useMaintenant } from './horloge';
import './patient.css';
import './figma.css';

// La langue choisie est gardée sur le téléphone pour la prochaine visite
function langueDeDepart() {
  try { return localStorage.getItem('langue') === 'ar' ? 'ar' : 'fr'; } catch { return 'fr'; }
}

export default function Patient({ quitter }) {
  const [patients, setPatients] = useState(null);
  const [erreur, setErreur] = useState('');
  const [langue, setLangue] = useState(langueDeDepart);
  const [annonce, setAnnonce] = useState('');
  const [page, setPage] = useState('accueil');
  const installation = useInstallation();
  const t = TEXTES[langue];
  const rappelsPrise = useRappelsPrise(patients?.[0], t);

  async function rafraichir() {
    try {
      // La base ne renvoie que le dossier du compte connecté (règles RLS)
      setPatients(await chargerTout());
    } catch (e) { setErreur(e.message); }
  }
  useEffect(() => { rafraichir(); }, []);
  // L'écran suit l'heure : recalcul chaque minute, rechargement au retour dans l'app et à minuit
  useMaintenant(rafraichir);

  // Temps réel : un rappel envoyé par le médecin apparaît tout de suite
  const derniers = useRef({ rafraichir, t });
  useEffect(() => { derniers.current = { rafraichir, t }; });
  useEffect(() => {
    const canal = supabase.channel('messages-patient')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'rappels' }, ({ new: r }) => {
        const t = derniers.current.t;
        setAnnonce(t.nouveauMessage);
        // Notification du téléphone : le texte du message, ou le rappel rédigé (bilan, tension)
        notifier(t.nouveauMessage, r.type === 'message' ? r.detail : (t.rappel[r.type]?.(r.detail) ?? ''));
        derniers.current.rafraichir();
      })
      // Lot C : le médecin a confirmé un rendez-vous ou décidé d'un renouvellement
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'rendez_vous' }, () => {
        setAnnonce(derniers.current.t.rdvMisAJour);
        notifier('Yaqadha', derniers.current.t.rdvMisAJour);
        derniers.current.rafraichir();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'demandes_renouvellement' }, () => {
        setAnnonce(derniers.current.t.renouvMisAJour);
        notifier('Yaqadha', derniers.current.t.renouvMisAJour);
        derniers.current.rafraichir();
      })
      // À chaque (re)connexion, on recharge : un message envoyé pendant une coupure n'est jamais renvoyé
      .subscribe(rechargerSiConnecte(() => derniers.current.rafraichir()));
    return () => { supabase.removeChannel(canal); };
  }, []);
  useRetourAuPremierPlan(rafraichir); // téléphone déverrouillé, retour dans l'application : on recharge
  // Dans l'APK, on demande tout de suite l'autorisation d'afficher des notifications (Android 13 et plus)
  useEffect(() => { if (estNatif) demanderPermission(); }, []);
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
  // Lot D : il faut avoir accepté la version en cours (2.0), pas seulement une ancienne
  const aConsenti = moi && moi.consentements.some(c => c.version === VERSION_CONSENTEMENT);
  const nonLus = moi ? moi.rappels.filter(r => !r.lu_le).length : 0;
  const aller = p => enTransition(() => { setPage(p); window.scrollTo(0, 0); });
  const date = d => new Date(d).toLocaleDateString(langue === 'ar' ? 'ar-TN' : 'fr-FR');

  // Tant que le consentement n'est pas donné, les onglets restent fermés (sauf le profil, pour se déconnecter)
  const onglet = (id, libelle, icone, nombre) => ({ id, libelle, icone, nombre, actif: page === id, aller: () => aller(id) });
  const menu = aConsenti
    ? [onglet('accueil', t.navAccueil, 'maison'), onglet('mesures', t.navMesures, 'activite'),
      onglet('medicaments', t.navMedicaments, 'pilule'), onglet('resultats', t.navResultats, 'journal'),
      onglet('questionnaire', t.navQuestionnaire, 'coche', questionnaireDu(moi) ? 1 : 0),
      onglet('rdv', t.navRdv, 'calendrier'),
      onglet('messages', t.navMessages, 'message', nonLus), onglet('profil', t.navProfil, 'utilisateur')]
    : [];

  // Le bouton de langue, dans l'en-tête
  const langues = (
    <div className="langues" role="group" aria-label={t.langueTitre}>
      <button className={langue === 'fr' ? 'actif' : ''} onClick={() => changerLangue('fr')} lang="fr">FR</button>
      <button className={langue === 'ar' ? 'actif' : ''} onClick={() => changerLangue('ar')} lang="ar">عربي</button>
    </div>
  );
  const prenom = moi?.nom.split(' ')[0] ?? '';
  const titres = {
    accueil: [`${t.bonjour} ${prenom}`, t.sousTitreAccueil],
    mesures: [t.navMesures, t.sousTitreMesures],
    medicaments: [t.navMedicaments, t.sousTitreMedicaments],
    resultats: [t.navResultats, t.sousTitreResultats],
    questionnaire: [t.navQuestionnaire, t.sousTitreQuestionnaire],
    rdv: [t.navRdv, t.sousTitreRdv],
    messages: [t.messagesTitre, t.sousTitreMessages],
    profil: [t.navProfil, t.sousTitreProfil],
  };
  const [titre, sousTitre] = aConsenti ? titres[page] : [t.consentTitre, ''];
  const enTete = (
    <EnTete titre={titre} sousTitre={sousTitre} avant={langues}
      boutons={aConsenti ? [{ icone: 'message', libelle: t.navMessages, nombre: nonLus, action: () => aller('messages') }] : []}
      utilisateur={moi && { nom: moi.nom, role: t.espacePatient, couleur: 'teal' }} />
  );

  return (
    <Coquille espace="patient" menu={menu} enTete={enTete} annonce={annonce}
      dir={langue === 'ar' ? 'rtl' : 'ltr'} lang={langue}
      pied={<><span>{t.piedEspace}</span><small>{t.slogan}</small>
        <button onClick={quitter}><Icone nom="sortie" taille={18} /> {t.deconnexion}</button></>}>
      {erreur && <p className="erreur">{t.erreurBase} {erreur}</p>}
      {!erreur && !patients && <p className="attente">{t.chargement}</p>}
      {patients && !moi && <p className="erreur">{t.aucunDossier}</p>}

      {moi && !aConsenti && <Consentement t={t} patient={moi} rafraichir={rafraichir} />}
      {aConsenti && page === 'accueil' && <Accueil t={t} moi={moi} date={date} aller={aller} nonLus={nonLus} />}
      {aConsenti && page === 'mesures' && <Mesures t={t} moi={moi} date={date} rafraichir={rafraichir} />}
      {aConsenti && page === 'medicaments' && <Medicaments t={t} moi={moi} date={date} rafraichir={rafraichir} rappels={rappelsPrise} />}
      {aConsenti && page === 'resultats' && <Resultats t={t} moi={moi} date={date} />}
      {aConsenti && page === 'questionnaire' && <Questionnaire t={t} moi={moi} date={date} rafraichir={rafraichir} />}
      {aConsenti && page === 'rdv' && <RendezVous t={t} moi={moi} rafraichir={rafraichir} />}
      {aConsenti && page === 'messages' && <Conversation t={t} moi={moi} rafraichir={rafraichir} />}
      {aConsenti && page === 'profil' && (
        <Profil t={t} moi={moi} date={date} rafraichir={rafraichir} langue={langue} changerLangue={changerLangue} installation={installation} quitter={quitter} />
      )}
    </Coquille>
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
    <div className="page-patient etroite">
      <section className="carte-patient consentement">
        {patient.consentements.length > 0 && <p className="message"><strong>{t.consentNouveau}</strong></p>}
        {t.consentTexte.map(p => <p key={p}>{p}</p>)}
        <label className="case">
          <input type="checkbox" checked={coche} onChange={e => setCoche(e.target.checked)} />
          <span>{t.consentCase}</span>
        </label>
        <button className="plein large" disabled={!coche} onClick={accepter}>{t.consentBouton}</button>
      </section>
    </div>
  );
}

// Ce que le patient a le droit de savoir : ses mesures et son dépistage. Jamais le stade ni le diagnostic.
function etat(moi) {
  const types = moi.analyse.alertes.map(a => a.type);
  const dernierBilan = [...moi.bilans].sort((a, b) => new Date(a.date_bilan) - new Date(b.date_bilan)).at(-1);
  const prochain = prochainBilan(dernierBilan);
  // Les mesures de tension seulement (les lignes de glycémie ou de poids n'ont pas de tension)
  const recentes = [...moi.mesures].sort((a, b) => new Date(b.date_mesure) - new Date(a.date_mesure));
  const mesures = recentes.filter(m => m.systolique && m.diastolique);
  return {
    tensionHaute: types.includes('hta_non_controlee'),
    bilanAFaire: types.includes('depistage_retard') || prochain.enRetard,
    prochain, mesures, derniere: mesures[0],
    glycemies: recentes.filter(m => m.glycemie != null),
    poids: recentes.filter(m => m.poids != null),
    seuils: cibles(moi),
  };
}
// Les cibles du patient : réglées par son médecin, sinon les valeurs par défaut (seuilsDefaut.json)
export const cibles = moi => ({ ...SEUILS_DEFAUT, ...(moi.seuils ?? {}) });
export const auDessus = (m, s) => m.systolique >= s.systolique_max || m.diastolique >= s.diastolique_max;
// Le questionnaire est à remplir s'il n'y en a jamais eu, ou si le dernier date de plus de 7 jours
const JOUR = 24 * 60 * 60 * 1000;
const questionnaireDu = moi => !moi?.questionnaires?.length || Date.now() - new Date(moi.questionnaires[0].rempli_le) > 7 * JOUR;

// ---------- Accueil (maquette Figma) : une alerte sur les mesures, et les quatre cartes de mesures ----------
function AlerteMesure({ titre, detail, action, calme }) {
  const Balise = action ? 'button' : 'div';
  return (
    <Balise className={calme ? 'fg-alerte-mesure calme' : 'fg-alerte-mesure'} onClick={action}>
      <i className="fg-carre ambre"><Icone nom={calme ? 'coche' : 'cloche'} taille={18} /></i>
      <span><b>{titre}</b><small>{detail}</small></span>
    </Balise>
  );
}

// Tension, glycémie, poids, créatinine : la dernière valeur et une pastille.
// La créatinine n'est pas interprétée pour le patient (pas de DFG, pas de stade) : seulement « Dernier résultat ».
function cartesMesures({ t, moi, date }) {
  const { derniere, glycemies, poids, seuils } = etat(moi);
  const bilan = [...moi.bilans].sort((a, b) => new Date(a.date_bilan) - new Date(b.date_bilan)).at(-1);
  const g = glycemies[0], p0 = poids[0], p1 = poids[1];
  const nombre = v => String(v).replace('.', ',');
  return [
    { titre: t.tensionCourt, icone: 'coeur', unite: 'mmHg',
      valeur: derniere ? `${derniere.systolique}/${derniere.diastolique}` : '—',
      pastille: derniere ? (auDessus(derniere, seuils) ? [t.auDessus, 'ambre'] : [t.dansObjectif, 'vert']) : [t.aucuneValeur, 'gris'] },
    { titre: t.glycemieCourt, icone: 'goutte', unite: 'g/L',
      valeur: g ? nombre(g.glycemie) : '—',
      pastille: g ? (Number(g.glycemie) > Number(seuils.glycemie_max) ? [t.auDessus, 'ambre'] : [t.dansNorme, 'vert']) : [t.aucuneValeur, 'gris'] },
    { titre: t.poidsCourt, icone: 'balance', unite: 'kg',
      valeur: p0 ? nombre(p0.poids) : '—',
      pastille: p0 ? (p1 && Math.abs(p0.poids - p1.poids) >= 1 ? [t.enVariation, 'ambre'] : [t.stable, 'vert']) : [t.aucuneValeur, 'gris'] },
    { titre: t.creatinineCourt, icone: 'journal', unite: 'µmol/L',
      valeur: bilan?.creatinine ?? '—',
      pastille: bilan ? [`${t.dernierResultat} · ${date(bilan.date_bilan)}`, 'lilas'] : [t.aucuneValeur, 'gris'] },
  ];
}

// ---------- Page Accueil : l'essentiel en un coup d'œil ----------
function Accueil({ t, moi, date, aller, nonLus }) {
  const { tensionHaute, bilanAFaire, prochain } = etat(moi);
  return (
    <div className="page-patient">
      {/* Le bandeau violet : la prochaine action à faire */}
      <section className="bandeau-action">
        <i className="kpi-icone"><Icone nom="horloge" taille={26} /></i>
        <div>
          <small>{t.prochainTitre}</small>
          <strong>{prochain.enRetard ? t.prochainMaintenant : <>{t.prochainAvant} {date(prochain.date)}</>}</strong>
        </div>
        <button onClick={() => aller('mesures')}><Icone nom="activite" taille={18} /> {t.mesurerMaintenant}</button>
      </section>

      {/* Les quatre cartes de mesures, comme la maquette Figma */}
      <div className="fg-mini-kpis">
        {cartesMesures({ t, moi, date }).map(c => (
          <div key={c.titre} className="fg-carte fg-mini">
            <span className="fg-mini-titre"><i className="fg-carre violet"><Icone nom={c.icone} taille={18} /></i>{c.titre}</span>
            <p dir="ltr"><b>{c.valeur}</b> <small>{c.unite}</small></p>
            {c.pastille && <span className={`fg-pastille ${c.pastille[1]}`}>{c.pastille[0]}</span>}
          </div>
        ))}
      </div>

      <div className="fg-accueil">
        <div className="colonne">
          <section className="fg-carte fg-alertes-patient">
            <h2>{t.alertesMesures}</h2>
            {tensionHaute && <AlerteMesure titre={t.tensionHauteT} detail={`${t.medecinInforme} · ${t.tensionHauteS}`} />}
            {bilanAFaire && <AlerteMesure titre={t.bilanT} detail={t.bilanS} />}
            {questionnaireDu(moi) && <AlerteMesure titre={t.questionnaireAFaire} detail={`${t.repondre} →`} action={() => aller('questionnaire')} />}
            {!tensionHaute && !bilanAFaire && !questionnaireDu(moi) && <AlerteMesure calme titre={t.calmeT} detail={t.calmeS} />}
            <p className="fg-info"><Icone nom="utilisateur" taille={16} /> {t.alertesInfo}</p>
          </section>

          <section className="carte-patient prochain">
            <h2><Icone nom="calendrier" /> {t.prochainTitre}</h2>
            <p className={prochain.enRetard ? 'prochain-date retard' : 'prochain-date'}>
              {prochain.enRetard ? t.prochainMaintenant : <>{t.prochainAvant} <b>{date(prochain.date)}</b></>}
            </p>
            <small>{t.prochainDetail(prochain.parAn)}</small>
          </section>
        </div>

        <div className="colonne">
          <section className="fg-carte fg-medecin">
            <h2>{t.messagesTitre} {nonLus > 0 && <i className="pastille-statut violet">{nonLus} {t.nouveau}</i>}</h2>
            <div className="fg-medecin-qui">
              <Avatar nom="Médecin traitant" couleur="teal" rond />
              <span><b>{t.medecinTraitant}</b><small>Yaqadha</small></span>
            </div>
            <button className="fg-rdv" onClick={() => aller('rdv')}>
              <Icone nom="calendrier" taille={18} />
              <span>
                <small>{t.prochainRdv}</small>
                <b>{prochainRdv(moi) ? new Date(prochainRdv(moi).date_rdv).toLocaleString(t.locale, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : t.aucunRdv}</b>
              </span>
            </button>
            {moi.rappels.slice(0, 1).map(r => <p key={r.id} className="apercu-message">{t.rappel[r.type](r.detail)}</p>)}
            <button className="fg-bouton-contour plein-largeur" onClick={() => aller('messages')}><Icone nom="message" taille={16} /> {t.envoyerMessage}</button>
          </section>

          <section className="fg-carte fg-conseils">
            <h2>{t.conseilsJour}</h2>
            <ul>
              {t.conseils.map(([titre, texte], i) => (
                <li key={titre}><i className="fg-carre vert"><Icone nom={['goutte', 'coeur', 'pilule'][i % 3]} taille={18} /></i><span><b>{titre}</b> {texte}</span></li>
              ))}
            </ul>
          </section>
        </div>
      </div>
      <small className="note centre">{t.prototype}</small>
    </div>
  );
}

// ---------- Page Mes mesures : trois onglets (tension, glycémie, poids) ----------
function Mesures({ t, moi, date, rafraichir }) {
  const [onglet, setOnglet] = useState('tension');
  return (
    <div className="page-patient">
      <div className="onglets" role="tablist">
        {[['tension', t.ongletTension, 'coeur'], ['glycemie', t.ongletGlycemie, 'goutte'], ['poids', t.ongletPoids, 'balance']].map(([id, libelle, icone]) => (
          <button key={id} role="tab" aria-selected={onglet === id} className={onglet === id ? 'actif' : ''}
            onClick={() => enTransition(() => setOnglet(id))}>
            <Icone nom={icone} taille={18} /> {libelle}
          </button>
        ))}
      </div>
      {onglet === 'tension' && <MesuresTension t={t} moi={moi} date={date} rafraichir={rafraichir} />}
      {onglet === 'glycemie' && <MesuresValeur t={t} moi={moi} date={date} rafraichir={rafraichir} champ="glycemie" />}
      {onglet === 'poids' && <MesuresValeur t={t} moi={moi} date={date} rafraichir={rafraichir} champ="poids" />}
    </div>
  );
}

function MesuresTension({ t, moi, date, rafraichir }) {
  const [sys, setSys] = useState('');
  const [dia, setDia] = useState('');
  const { mesures, derniere, seuils } = etat(moi);

  async function envoyer(s, d) { await ajouterMesure(moi.id, s, d); setSys(''); setDia(''); await rafraichir(); }
  // Biocapteur simulé : une mesure tirée au hasard, comme si le tensiomètre l'envoyait
  const simuler = () => envoyer(130 + Math.round(Math.random() * 30), 80 + Math.round(Math.random() * 18));

  return (
    <>
      <div className="grille-patient">
        <section className="tension">
          <h2>{t.maTension}</h2>
          <div className="tension-valeur" dir="ltr">
            {derniere ? <>{derniere.systolique}<span>/</span>{derniere.diastolique}</> : '—'}
            <small>{derniere ? `${t.mesureeLe} ${date(derniere.date_mesure)}` : t.aucuneMesure}</small>
          </div>
          <small className="note">{t.objectifTension(seuils.systolique_max, seuils.diastolique_max)}</small>
          <button className="plein large" onClick={simuler}>{t.recevoir}</button>
          <small className="note">{t.capteurSimule}</small>
          <form onSubmit={e => { e.preventDefault(); envoyer(Number(sys), Number(dia)); }}>
            <label>{t.saisirMain}</label>
            <input type="number" min="60" max="260" placeholder={t.systolique} value={sys} onChange={e => setSys(e.target.value)} required />
            <input type="number" min="30" max="160" placeholder={t.diastolique} value={dia} onChange={e => setDia(e.target.value)} required />
            <button>{t.enregistrer}</button>
          </form>
        </section>

        <section className="carte-patient">
          <h2>{t.historiqueTitre}</h2>
          {mesures.length === 0 && <p className="vide">{t.aucuneMesure}</p>}
          <ul className="historique">
            {mesures.slice(0, 8).map(m => (
              <li key={m.id}>
                <span>{date(m.date_mesure)}</span>
                <b dir="ltr">{m.systolique}/{m.diastolique}</b>
                <i className={`pastille-statut ${auDessus(m, seuils) ? 'ambre' : 'teal'}`}>{auDessus(m, seuils) ? t.auDessus : t.dansObjectif}</i>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {mesures.length > 1 && (
        <section className="carte-patient">
          <CourbeTension t={t} mesures={mesures.slice(0, 14).reverse()} seuils={seuils} />
        </section>
      )}
    </>
  );
}

// Glycémie (g/L, à jeun) ou poids (kg) : une valeur par mesure, saisie à la main
function MesuresValeur({ t, moi, date, rafraichir, champ }) {
  const [valeur, setValeur] = useState('');
  const { glycemies, poids, seuils } = etat(moi);
  const liste = champ === 'glycemie' ? glycemies : poids;
  const unite = champ === 'glycemie' ? 'g/L' : 'kg';
  const seuil = champ === 'glycemie' ? Number(seuils.glycemie_max) : null; // le poids n'a pas de seuil d'alerte
  const derniere = liste[0];
  const virgule = n => String(n).replace('.', ',');

  const envoi = useEnvoi(t);
  function envoyer(e) {
    e.preventDefault();
    envoi.essayer(async () => {
      await ajouterValeur(moi.id, champ, Number(valeur.replace(',', '.')));
      setValeur('');
      await rafraichir();
    });
  }

  return (
    <>
      <div className="grille-patient">
        <section className="tension">
          <h2>{champ === 'glycemie' ? t.glycemieTitre : t.poidsTitre}</h2>
          <div className="tension-valeur" dir="ltr">
            {derniere ? virgule(derniere[champ]) : '—'} <span className="unite">{unite}</span>
            <small>{derniere ? `${t.mesureeLe} ${date(derniere.date_mesure)}` : t.aucuneMesure}</small>
          </div>
          {seuil && <small className="note">{t.objectifGlycemie(virgule(seuil))}</small>}
          <form onSubmit={envoyer}>
            <label>{champ === 'glycemie' ? t.saisirGlycemie : t.saisirPoids}</label>
            <input type="text" inputMode="decimal" pattern="[0-9]+([.,][0-9]+)?" value={valeur}
              onChange={e => setValeur(e.target.value)} placeholder={unite} required />
            <button className="plein" disabled={envoi.enCours}>{t.enregistrer}</button>
          </form>
          {envoi.erreur && <p className="erreur" role="alert">{envoi.erreur}</p>}
        </section>
        <section className="carte-patient">
          <h2>{t.historiqueTitre}</h2>
          {liste.length === 0 && <p className="vide">{t.aucuneMesure}</p>}
          <ul className="historique">
            {liste.slice(0, 8).map(m => (
              <li key={m.id}>
                <span>{date(m.date_mesure)}</span>
                <b dir="ltr">{virgule(m[champ])} {unite}</b>
                {seuil && <i className={`pastille-statut ${m[champ] >= seuil ? 'ambre' : 'teal'}`}>{m[champ] >= seuil ? t.auDessus : t.dansObjectif}</i>}
              </li>
            ))}
          </ul>
        </section>
      </div>
      {liste.length > 1 && (
        <section className="carte-patient">
          <CourbeSimple mesures={liste.slice(0, 14).reverse()} champ={champ} seuil={seuil} titre={champ === 'glycemie' ? t.glycemieTitre : t.poidsTitre} />
        </section>
      )}
    </>
  );
}

// ---------- Page Mes médicaments : les traitements, les prises du jour, l'observance ----------
const MOMENTS = ['matin', 'midi', 'soir'];
export const momentsDe = pr => (pr.moments?.length ? pr.moments : ['matin']); // sans précision du médecin : le matin

function Medicaments({ t, moi, date, rafraichir, rappels }) {
  const aujourdhui = jourLocal();
  const priseDuJour = (pr, moment) => moi.prises.find(p => p.prescription_id === pr.id && p.jour === aujourdhui && p.moment === moment);
  const { erreur, enCours, essayer } = useEnvoi(t);
  const noter = (pr, moment, statut) => essayer(async () => { await noterPrise(moi.id, pr.id, moment, statut); await rafraichir(); });
  const observance = moi.analyse.faits.observancePourcent;

  return (
    <div className="page-patient">
      {moi.prescriptions.length === 0 && <section className="carte-patient"><p className="vide">{t.aucunMedicament}</p></section>}
      {moi.prescriptions.length > 0 && (
        <section className="carte-patient">
          <h2><Icone nom="calendrier" /> {t.aujourdhui}</h2>
          {observance != null && <small>{t.observance7j(observance)}</small>}
          <ul className="prises">
            {moi.prescriptions.flatMap(pr => momentsDe(pr).map(moment => {
              const prise = priseDuJour(pr, moment);
              return (
                <li key={`${pr.id}-${moment}`} className={prise ? `prise ${prise.statut}` : 'prise'}>
                  <span className="prise-moment">{t.moments[moment]}</span>
                  <strong>{pr.medicament}</strong>
                  <span className="prise-boutons">
                    <button type="button" disabled={enCours} className={prise?.statut === 'pris' ? 'plein' : ''} onClick={() => noter(pr, moment, 'pris')}>
                      <Icone nom="coche" taille={16} /> {t.pris}
                    </button>
                    <button type="button" disabled={enCours} className={prise?.statut === 'oublie' ? 'oublie-choisi' : ''} onClick={() => noter(pr, moment, 'oublie')}>{t.oublie}</button>
                  </span>
                </li>
              );
            }))}
          </ul>
          {erreur && <p className="erreur" role="alert">{erreur}</p>}
        </section>
      )}
      {moi.prescriptions.length > 0 && <Renouvellement t={t} moi={moi} rafraichir={rafraichir} date={date} />}
      <MesOrdonnances t={t} moi={moi} date={date} />
      <section className="carte-patient">
        <h2><Icone nom="cloche" /> {t.rappelsTitre}</h2>
        <small>{t.rappelsTexte}</small>
        {rappels.etat === 'actif' && <i className="pastille-statut teal">{t.rappelsActifs}</i>}
        {rappels.etat === 'refuse' && <i className="pastille-statut gris">{t.rappelsRefuses}</i>}
        {rappels.etat === 'eteint' && <button className="plein" onClick={rappels.activer}>{t.activerRappels}</button>}
      </section>
    </div>
  );
}

// Les rappels de prise, à 8 h, 13 h et 20 h :
// - dans l'APK, confiés à Android (notifications programmées chaque jour) : ils sonnent même application fermée ;
// - dans le navigateur, des minuteurs qui ne marchent que tant que la page est ouverte.
const HEURES = { matin: 8, midi: 13, soir: 20 };
const ID_PRISE = { matin: 801, midi: 802, soir: 803 }; // ids fixes : reprogrammer remplace au lieu d'ajouter
function useRappelsPrise(moi, t) {
  const [permission, setPermission] = useState('a-demander');
  useEffect(() => { etatPermission().then(setPermission); }, []);
  const [choisi, setChoisi] = useState(() => { try { return localStorage.getItem('rappelsPrise') === 'oui'; } catch { return false; } });
  const etat = permission === 'refusee' ? 'refuse' : choisi && permission === 'accordee' ? 'actif' : 'eteint';

  useEffect(() => {
    if (etat !== 'actif' || !moi?.prescriptions.length) return;
    // Pour chaque moment de la journée, les médicaments à prendre
    const parMoment = MOMENTS.map(moment => [moment, moi.prescriptions.filter(pr => momentsDe(pr).includes(moment)).map(pr => pr.medicament)]);
    if (estNatif) {
      (async () => {
        await annuler(Object.values(ID_PRISE));
        for (const [moment, noms] of parMoment) {
          if (noms.length) await programmerChaqueJour(ID_PRISE[moment], HEURES[moment], t.notifTitre, t.notifCorps(noms.join(', ')));
        }
      })().catch(() => { /* programmation impossible : le patient garde la liste dans l'application */ });
      return;
    }
    const minuteurs = parMoment.map(([moment, noms]) => {
      const heure = new Date(); heure.setHours(HEURES[moment], 0, 0, 0);
      const attente = heure - Date.now();
      if (attente <= 0 || !noms.length || typeof Notification === 'undefined') return null;
      return setTimeout(() => new Notification(t.notifTitre, { body: t.notifCorps(noms.join(', ')), icon: '/icone-192.png' }), attente);
    });
    return () => minuteurs.forEach(m => m && clearTimeout(m));
  }, [etat, moi, t]);

  async function activer() {
    const accordee = await demanderPermission();
    setPermission(accordee ? 'accordee' : 'refusee');
    try { localStorage.setItem('rappelsPrise', accordee ? 'oui' : 'non'); } catch { /* stockage indisponible */ }
    setChoisi(accordee);
  }
  return { etat, activer };
}

// ---------- Page Mes résultats : créatinine et albumine urinaire, sans interprétation ----------
// Choix du projet : le patient voit ses valeurs, mais pas le DFG ni le stade (ils valent un diagnostic).
function Resultats({ t, moi, date }) {
  const bilans = [...moi.bilans].sort((a, b) => new Date(b.date_bilan) - new Date(a.date_bilan));
  return (
    <div className="page-patient etroite">
      <section className="carte-patient">
        {bilans.length === 0 && <p className="vide">{t.aucunResultat}</p>}
        {bilans.length > 0 && (
          <table className="resultats">
            <thead><tr><th>{t.dateCol}</th><th>{t.creatinine}</th><th>{t.rac}</th></tr></thead>
            <tbody>
              {bilans.map(b => (
                <tr key={b.id ?? b.date_bilan}>
                  <td>{date(b.date_bilan)}</td>
                  <td dir="ltr">{b.creatinine ?? '—'} µmol/L</td>
                  <td dir="ltr">{b.rac ?? '—'} mg/g</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <small className="note">{t.resultatsNote}</small>
      </section>
    </div>
  );
}

// ---------- Page Mon questionnaire : 6 questions oui/non, une fois par semaine ----------
function Questionnaire({ t, moi, date, rafraichir }) {
  const [reponses, setReponses] = useState({});
  const [erreur, setErreur] = useState('');
  const envoi = useEnvoi(t);
  const dernier = moi.questionnaires[0];
  const questions = Object.entries(t.questions);

  async function envoyer(e) {
    e.preventDefault();
    if (questions.some(([cle]) => reponses[cle] === undefined)) { setErreur(t.repondreTout); return; }
    await envoi.essayer(async () => {
      await envoyerQuestionnaire(moi.id, reponses);
      setReponses({});
      await rafraichir();
    });
  }

  if (!questionnaireDu(moi)) {
    const prochain = new Date(new Date(dernier.rempli_le).getTime() + 7 * JOUR);
    return (
      <div className="page-patient etroite">
        <div className="message calme"><strong>{t.questionnaireMerci(date(dernier.rempli_le))}</strong><span>{t.questionnaireProchain(date(prochain))}</span></div>
      </div>
    );
  }
  return (
    <form className="page-patient etroite questionnaire" onSubmit={envoyer}>
      {questions.map(([cle, question]) => (
        <fieldset key={cle} className="carte-patient question">
          <legend>{question}</legend>
          <div className="oui-non">
            {[[true, t.oui], [false, t.non]].map(([valeur, libelle]) => (
              <label key={libelle} className={reponses[cle] === valeur ? 'choisi' : ''}>
                <input type="radio" name={cle} checked={reponses[cle] === valeur}
                  onChange={() => { setReponses({ ...reponses, [cle]: valeur }); setErreur(''); }} />
                {libelle}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      {(erreur || envoi.erreur) && <p className="erreur" role="alert">{erreur || envoi.erreur}</p>}
      <button className="plein large" disabled={envoi.enCours}>{t.envoyerReponses}</button>
    </form>
  );
}

// ---------- Page Mon profil : identité, langue, application, consentement ----------
function Profil({ t, moi, date, langue, changerLangue, installation, quitter, rafraichir }) {
  const consentement = moi.consentements.find(c => c.version === VERSION_CONSENTEMENT);
  return (
    <div className="page-patient etroite">
      <section className="carte-patient">
        <h2><Icone nom="utilisateur" /> {t.monDossier}</h2>
        <p className="profil-nom">{moi.nom}</p>
        <small>{moi.age} {t.ans}</small>
      </section>
      <MaPharmacie t={t} moi={moi} rafraichir={rafraichir} />
      <MesAidants t={t} moi={moi} date={date} rafraichir={rafraichir} />
      <section className="carte-patient">
        <h2><Icone nom="globe" /> {t.langueTitre}</h2>
        <div className="langues grandes" role="group" aria-label={t.langueTitre}>
          <button className={langue === 'fr' ? 'actif' : ''} onClick={() => changerLangue('fr')} lang="fr">Français</button>
          <button className={langue === 'ar' ? 'actif' : ''} onClick={() => changerLangue('ar')} lang="ar">العربية</button>
        </div>
      </section>
      {installation && (
        <section className="carte-patient">
          <h2><Icone nom="telephone" /> {t.applicationTitre}</h2>
          <button className="installer" onClick={installation}>{t.installer}</button>
        </section>
      )}
      <section className="carte-patient">
        <h2><Icone nom="bouclier" /> {t.consentTitre}</h2>
        {consentement && <p>{t.consentDonne(date(consentement.accepte_le))}</p>}
        <small>{t.consentTexte[1]}</small>
      </section>
      <button className="large" onClick={quitter}><Icone nom="sortie" taille={18} /> {t.deconnexion}</button>
      <small className="note centre">{t.prototype}</small>
    </div>
  );
}

// ---------- Courbe des tensions : la bande au-dessus de 135/85 est teintée ----------
// Dates de l'axe en chiffres (jj/mm) : lisibles dans les deux langues, sans problème de sens d'écriture
const jourMois = d => new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });

export function CourbeTension({ t, mesures, seuils }) {
  const S = seuils.systolique_max, D = seuils.diastolique_max;
  const L = 480, H = 200, g = 34, d = 12, h = 14, b = 26;
  const min = 60, max = 180;
  const x = i => g + (i * (L - g - d)) / Math.max(mesures.length - 1, 1);
  const y = v => h + ((max - Math.min(Math.max(v, min), max)) / (max - min)) * (H - h - b);
  const trace = cle => mesures.map((m, i) => `${x(i)},${y(m[cle])}`).join(' ');
  return (
    <figure className="courbe-tension">
      <figcaption>{t.courbeTitre} · <span>{t.objectifTension(S, D)}</span></figcaption>
      <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label={t.courbeTitre} dir="ltr">
        <rect x={g} y={y(max)} width={L - g - d} height={y(S) - y(max)} className="zone-haute" />
        {[80, 120, 160].map(v => (
          <g key={v}>
            <line x1={g} x2={L - d} y1={y(v)} y2={y(v)} className="grille" />
            <text x={g - 6} y={y(v) + 4} textAnchor="end" className="axe">{v}</text>
          </g>
        ))}
        <line x1={g} x2={L - d} y1={y(S)} y2={y(S)} className="seuil" />
        <line x1={g} x2={L - d} y1={y(D)} y2={y(D)} className="seuil" />
        <polyline points={trace('systolique')} className="trace sys" />
        <polyline points={trace('diastolique')} className="trace dia" />
        {mesures.map((m, i) => (
          <g key={m.id}>
            <circle cx={x(i)} cy={y(m.systolique)} r="3.5" className={m.systolique >= S ? 'point haut' : 'point'} />
            <circle cx={x(i)} cy={y(m.diastolique)} r="3.5" className={m.diastolique >= D ? 'point haut' : 'point'} />
          </g>
        ))}
        <text x={g} y={H - 6} className="axe">{jourMois(mesures[0].date_mesure)}</text>
        <text x={L - d} y={H - 6} textAnchor="end" className="axe">{jourMois(mesures.at(-1).date_mesure)}</text>
      </svg>
    </figure>
  );
}

// ---------- Courbe d'une seule valeur (glycémie ou poids), avec le seuil s'il y en a un ----------
function CourbeSimple({ mesures, champ, seuil, titre }) {
  const L = 480, H = 200, g = 40, d = 12, h = 14, b = 26;
  const valeurs = mesures.map(m => Number(m[champ]));
  const bas = Math.min(...valeurs, seuil ?? Infinity), haut = Math.max(...valeurs, seuil ?? -Infinity);
  const marge = (haut - bas) * 0.2 || 1;
  const min = bas - marge, max = haut + marge;
  const x = i => g + (i * (L - g - d)) / Math.max(mesures.length - 1, 1);
  const y = v => h + ((max - v) / (max - min)) * (H - h - b);
  const graduations = [min + (max - min) * 0.2, (min + max) / 2, max - (max - min) * 0.2];
  const arrondi = v => (champ === 'glycemie' ? v.toFixed(2) : v.toFixed(1)).replace('.', ',');
  return (
    <figure className="courbe-tension">
      <figcaption>{titre}</figcaption>
      <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label={titre} dir="ltr">
        {seuil && <rect x={g} y={y(max)} width={L - g - d} height={y(seuil) - y(max)} className="zone-haute" />}
        {graduations.map(v => (
          <g key={v}>
            <line x1={g} x2={L - d} y1={y(v)} y2={y(v)} className="grille" />
            <text x={g - 6} y={y(v) + 4} textAnchor="end" className="axe">{arrondi(v)}</text>
          </g>
        ))}
        {seuil && <line x1={g} x2={L - d} y1={y(seuil)} y2={y(seuil)} className="seuil" />}
        <polyline points={valeurs.map((v, i) => `${x(i)},${y(v)}`).join(' ')} className="trace sys" />
        {valeurs.map((v, i) => <circle key={mesures[i].id ?? i} cx={x(i)} cy={y(v)} r="3.5" className={seuil && v >= seuil ? 'point haut' : 'point'} />)}
        <text x={g} y={H - 6} className="axe">{jourMois(mesures[0].date_mesure)}</text>
        <text x={L - d} y={H - 6} textAnchor="end" className="axe">{jourMois(mesures.at(-1).date_mesure)}</text>
      </svg>
    </figure>
  );
}
