// FenetreVideo.jsx : la téléconsultation, en trois temps comme dans le cours de télémédecine
//   AVANT (pré-acte)  : patient → information + consentement + lieu + contact d'urgence
//                       médecin → se présente (n° d'inscription), vérifie l'éligibilité (critères d'exclusion)
//                       les deux → test caméra/micro ; la salle n'ouvre qu'une fois les deux validés (SQL 12)
//   PENDANT (acte)    : vidéo chiffrée non enregistrée, identité du patient vérifiée, bouton urgence 190
//   APRÈS (post-acte) : médecin → compte-rendu + suivi, partagé avec le patient ; patient → évaluation
import { useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import { Teleconsultation } from './teleconsult';
import { Icone } from './Icones';
import {
  CRITERES_ELIGIBILITE, lireDossier, suivreDossier, contexteMedecin, validerEligibilite,
  majDossierMedecin, consentir, evaluer,
} from './dossierTeleconsultation';
import './teleconsultation.css';

const ETATS_COMMUNS = {
  attente: 'En attente de l’autre participant…', connexion: 'Connexion…', connecte: 'Connecté',
  instable: 'Connexion instable…', termine: 'Appel terminé.',
  erreur: 'Impossible de démarrer la caméra ou le micro.',
};

export const TEXTES_VIDEO_MEDECIN = {
  titre: 'Téléconsultation', rejoindre: 'Ouvrir la séance', micro: 'Micro', camera: 'Caméra',
  raccrocher: 'Terminer la séance', fermer: 'Fermer', vous: 'Vous', tester: 'Tester ma caméra et mon micro',
  urgence: 'Urgence : SAMU 190', nonEnregistree: 'Séance non enregistrée · chiffrée de bout en bout',
  etats: {
    ...ETATS_COMMUNS, pret: '', attente: 'En attente du patient…',
    echec: 'Échec de connexion : le réseau bloque l’appel direct (serveur TURN nécessaire).',
    parti: 'Le patient s’est déconnecté. L’appel reprendra à son retour.', raccroche: 'Le patient a raccroché.',
    refus: 'Caméra ou micro refusés : autorisez-les dans le navigateur (icône à gauche de l’adresse).',
    canal: 'Salle fermée : le consentement du patient et votre validation sont nécessaires.',
    double: 'Vous êtes déjà connecté dans un autre onglet : une seule session par participant.',
  },
  note: 'Cadre : décret 2022-318 et arrêté du 13 juin 2024 (consentement, plateforme sécurisée, examen préalable).',
};

export const TEXTES_VIDEO_PATIENT = {
  fr: {
    titre: 'Téléconsultation', rejoindre: 'Rejoindre la consultation', micro: 'Micro', camera: 'Caméra',
    raccrocher: 'Raccrocher', fermer: 'Fermer', vous: 'Vous', tester: 'Tester ma caméra et mon micro',
    urgence: 'Urgence : appeler le 190', nonEnregistree: 'Séance non enregistrée · chiffrée de bout en bout',
    avant: 'Avant la consultation', infos: [
      'La consultation se fait en vidéo, en direct, avec votre médecin. Elle n’est pas enregistrée.',
      'La vidéo passe directement entre vos deux appareils, chiffrée. Aucune intelligence artificielle ne donne d’avis ni ne prescrit.',
      'Votre médecin peut décider qu’un examen au cabinet est nécessaire.',
      'En cas de coupure, votre médecin vous rappelle ou vous propose un autre créneau.',
      'Installez-vous dans un endroit calme et privé. Une personne de confiance peut rester avec vous.',
      'Vous pouvez refuser : fermez cette fenêtre et annulez le rendez-vous.',
    ],
    lieu: 'Où êtes-vous en ce moment ? (ville, adresse)', lieuAide: 'Pour vous envoyer des secours en cas d’urgence.',
    contact: 'Contact d’urgence (nom et téléphone)', accepte: 'J’ai lu ces informations et j’accepte la téléconsultation.',
    consentir: 'Donner mon consentement', consenti: 'Consentement enregistré',
    attenteMedecin: 'Votre médecin prépare la séance. Le bouton s’activera dès qu’il est prêt.',
    medecin: 'Votre médecin', inscription: 'N° d’inscription', nonRenseigne: 'non renseigné',
    apres: 'Votre avis sur la séance', noteLabel: 'Note', qualite: 'Image et son',
    avertissement: 'La vidéo passe directement entre votre appareil et celui du médecin, chiffrée. Prototype de démonstration.',
    qualites: { bonne: 'Bons', moyenne: 'Moyens', mauvaise: 'Mauvais' }, commentaire: 'Un commentaire (facultatif)',
    envoyer: 'Envoyer mon avis', merci: 'Merci pour votre avis.',
    compteRendu: 'Compte-rendu du médecin', conclusion: 'Conclusion', conduite: 'Conseils', suiviTitre: 'Suite',
    suivi: { aucun: 'Pas de suivi particulier', teleconsultation: 'Nouvelle téléconsultation', presentiel: 'Consultation au cabinet', urgence: 'Se rendre aux urgences' },
    erreurEnvoi: 'L’envoi a échoué. Réessayez.',
    etats: {
      ...ETATS_COMMUNS, pret: '', attente: 'En attente de votre médecin…',
      echec: 'Échec de connexion : votre réseau bloque l’appel. Essayez un autre réseau (wifi).',
      parti: 'Le médecin s’est déconnecté. L’appel reprendra à son retour.', raccroche: 'Le médecin a raccroché.',
      refus: 'Caméra ou micro refusés : autorisez-les dans les réglages du navigateur.',
      canal: 'La salle n’est pas encore ouverte.',
      double: 'Vous êtes déjà connecté sur un autre écran : une seule connexion à la fois.',
    },
  },
  ar: {
    titre: 'استشارة عن بُعد', rejoindre: 'الانضمام إلى الاستشارة', micro: 'الميكروفون', camera: 'الكاميرا',
    raccrocher: 'إنهاء المكالمة', fermer: 'إغلاق', vous: 'أنت', tester: 'تجربة الكاميرا والميكروفون',
    urgence: 'حالة طارئة: اتصل بالرقم 190', nonEnregistree: 'الجلسة غير مسجّلة · مشفّرة من طرف إلى طرف',
    avant: 'قبل الاستشارة', infos: [
      'تتمّ الاستشارة بالفيديو مباشرة مع طبيبك، ولا يتمّ تسجيلها.',
      'يمرّ الفيديو مباشرة بين جهازيكما وهو مشفّر. لا يقدّم أيّ ذكاء اصطناعي رأيًا طبيًا ولا يصف دواءً.',
      'قد يقرّر طبيبك أنّ الفحص في العيادة ضروري.',
      'إذا انقطع الاتصال، يعيد طبيبك الاتصال بك أو يقترح موعدًا آخر.',
      'اجلس في مكان هادئ وخاص. يمكن لشخص تثق به أن يبقى معك.',
      'يمكنك الرفض: أغلق هذه النافذة وألغِ الموعد.',
    ],
    lieu: 'أين أنت الآن؟ (المدينة، العنوان)', lieuAide: 'لإرسال الإسعاف إليك في حالة الطوارئ.',
    contact: 'شخص يُتّصل به في حالة الطوارئ (الاسم والهاتف)', accepte: 'قرأت هذه المعلومات وأوافق على الاستشارة عن بُعد.',
    consentir: 'تقديم موافقتي', consenti: 'تمّ تسجيل موافقتك',
    attenteMedecin: 'طبيبك يحضّر الجلسة. سيُفعَّل الزرّ عندما يكون جاهزًا.',
    medecin: 'طبيبك', inscription: 'رقم التسجيل', nonRenseigne: 'غير مُدخل',
    apres: 'رأيك في الجلسة', noteLabel: 'التقييم', qualite: 'الصورة والصوت',
    avertissement: 'يمرّ الفيديو مباشرة بين جهازك وجهاز الطبيب، وهو مشفّر. نموذج أوّلي للعرض.',
    qualites: { bonne: 'جيّدان', moyenne: 'متوسّطان', mauvaise: 'سيّئان' }, commentaire: 'تعليق (اختياري)',
    envoyer: 'إرسال رأيي', merci: 'شكرًا على رأيك.',
    compteRendu: 'تقرير الطبيب', conclusion: 'الخلاصة', conduite: 'النصائح', suiviTitre: 'المتابعة',
    suivi: { aucun: 'لا متابعة خاصة', teleconsultation: 'استشارة أخرى عن بُعد', presentiel: 'استشارة في العيادة', urgence: 'التوجّه إلى الطوارئ' },
    erreurEnvoi: 'تعذّر الإرسال. حاول مرّة أخرى.',
    etats: {
      pret: '', attente: 'في انتظار طبيبك…', connexion: 'جارٍ الاتصال…', connecte: 'متّصل',
      instable: 'الاتصال غير مستقر…', termine: 'انتهت المكالمة.', erreur: 'تعذّر تشغيل الكاميرا أو الميكروفون.',
      echec: 'تعذّر الاتصال: شبكتك تمنع المكالمة. جرّب شبكة أخرى (واي فاي).',
      parti: 'انقطع اتصال الطبيب. ستُستأنف المكالمة عند عودته.', raccroche: 'أنهى الطبيب المكالمة.',
      refus: 'تمّ رفض الكاميرا أو الميكروفون: اسمح بهما في إعدادات المتصفّح.',
      canal: 'الغرفة غير مفتوحة بعد.', double: 'أنت متّصل بالفعل من شاشة أخرى: اتصال واحد فقط في كلّ مرّة.',
    },
  },
};

const SUIVIS = { aucun: 'Pas de suivi particulier', teleconsultation: 'Nouvelle téléconsultation', presentiel: 'Consultation au cabinet (conversion en présentiel)', urgence: 'Orientation vers les urgences' };
const heure = d => new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function FenetreVideo({ rdvId, role, titre, t, onFermer }) {
  const medecin = role === 'medecin';
  const videoLocale = useRef(null);
  const videoDistante = useRef(null);
  const appel = useRef(null);
  const fluxTest = useRef(null);
  const debutNote = useRef(false);
  const [phase, setPhase] = useState('avant');
  const [dossier, setDossier] = useState(null);
  const [ctx, setCtx] = useState(null);          // côté médecin : patient, rendez-vous, médecin, type de consultation
  const [etat, setEtat] = useState('pret');
  const [micro, setMicro] = useState(true);
  const [camera, setCamera] = useState(true);
  const [erreur, setErreur] = useState('');

  // Charger le dossier, puis le suivre en direct (consentement, validation, compte-rendu)
  useEffect(() => {
    lireDossier(rdvId).then(setDossier).catch(e => setErreur(e.message));
    if (medecin) contexteMedecin(rdvId).then(setCtx).catch(e => setErreur(e.message));
    const arreter = suivreDossier(rdvId, ligne => setDossier(d => ({ ...d, ...ligne })));
    return () => {
      arreter();
      appel.current?.raccrocher();
      fluxTest.current?.getTracks().forEach(p => p.stop());
    };
  }, [rdvId, medecin]);

  const pretPatient = !!dossier?.consentement_le;
  const pretMedecin = !!dossier?.eligibilite_le;

  function quandEtat(code) {
    setEtat(code);
    // Traçabilité : l'heure de début de l'acte, notée une fois par le médecin
    if (code === 'connecte' && medecin && !debutNote.current) {
      debutNote.current = true;
      if (!dossier?.debut_le) majDossierMedecin(rdvId, { debut_le: new Date().toISOString() }).catch(console.error);
    }
  }

  async function testerCamera() {
    try {
      fluxTest.current = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      videoLocale.current.srcObject = fluxTest.current;
      setEtat('pret'); setErreur('');
    } catch (e) {
      setEtat(e.name === 'NotAllowedError' ? 'refus' : 'erreur');
    }
  }

  async function rejoindre() {
    fluxTest.current?.getTracks().forEach(p => p.stop()); fluxTest.current = null;
    const { data: { user } } = await supabase.auth.getUser();
    const tc = new Teleconsultation({
      supabase, rdvId, role, userId: user.id,
      localVideo: videoLocale.current, remoteVideo: videoDistante.current, onEtat: quandEtat,
    });
    appel.current = tc;
    setPhase('pendant'); setEtat('connexion');
    try {
      await tc.demarrer();
    } catch (e) {
      console.error(e);
      await tc.raccrocher();
      appel.current = null;
      setPhase('avant');
      setEtat(e.name === 'NotAllowedError' ? 'refus' : 'erreur');
    }
  }

  async function raccrocher() {
    await appel.current?.raccrocher();
    appel.current = null;
    setMicro(true); setCamera(true);
    if (medecin && debutNote.current) majDossierMedecin(rdvId, { fin_le: new Date().toISOString() }).catch(console.error);
    setPhase('apres');
  }

  async function fermer() {
    if (appel.current) await raccrocher();
    onFermer();
  }

  const couleur = etat === 'connecte' ? 'ok' : ['echec', 'refus', 'erreur', 'canal', 'double'].includes(etat) ? 'ko' : '';

  return (
    <div className="voile-video" role="dialog" aria-modal="true" aria-label={t.titre}>
      <div className="fenetre-video">
        <header>
          <h2><Icone nom="telephone" taille={18} /> {t.titre}{titre ? ` · ${titre}` : ''}</h2>
          <a className="bouton-urgence" href="tel:190">{t.urgence}</a>
          <button className="fermer-video" onClick={fermer} aria-label={t.fermer}>×</button>
        </header>

        <ol className="etapes-tc">
          {(medecin ? ['Avant (pré-acte)', 'Pendant (acte)', 'Après (post-acte)'] : null)?.map((e, i) => (
            <li key={e} className={['avant', 'pendant', 'apres'][i] === phase ? 'active' : ''}>{e}</li>
          ))}
        </ol>

        {phase === 'avant' && (medecin
          ? <AvantMedecin ctx={ctx} dossier={dossier} />
          : <AvantPatient rdvId={rdvId} dossier={dossier} t={t} />)}

        {/* Les vidéos restent dans la page pendant tout le pré-acte (test caméra) et l'acte */}
        <div className={`ecrans ${phase === 'apres' ? 'cache' : ''} ${phase === 'avant' ? 'petit' : ''}`}>
          <video ref={videoDistante} className="video-distante" autoPlay playsInline />
          <video ref={videoLocale} className="video-locale" autoPlay playsInline muted aria-label={t.vous} />
          {phase === 'pendant' && <span className="badge-securite">{t.nonEnregistree}</span>}
        </div>

        {phase === 'pendant' && (medecin
          ? <PendantMedecin rdvId={rdvId} ctx={ctx} dossier={dossier} />
          : <IdentiteMedecin dossier={dossier} t={t} />)}

        {phase !== 'apres' && t.etats[etat] && <p className={`etat-video ${couleur}`} role="status">{t.etats[etat]}</p>}

        {phase === 'avant' && (
          <div className="commandes-video">
            <button onClick={testerCamera}>{t.tester}</button>
            <button className="plein" onClick={rejoindre} disabled={!pretPatient || !pretMedecin}>{t.rejoindre}</button>
            {medecin && !pretPatient && <small>En attente du consentement du patient.</small>}
            {medecin && pretPatient && !pretMedecin && <small>Validez l’éligibilité pour ouvrir la séance.</small>}
            {!medecin && pretPatient && !pretMedecin && <small>{t.attenteMedecin}</small>}
          </div>
        )}

        {phase === 'pendant' && (
          <div className="commandes-video">
            <button className={micro ? '' : 'coupe'} onClick={() => setMicro(appel.current.basculerMicro())}>{t.micro}</button>
            <button className={camera ? '' : 'coupe'} onClick={() => setCamera(appel.current.basculerCamera())}>{t.camera}</button>
            <button className="raccrocher" onClick={raccrocher}>{t.raccrocher}</button>
          </div>
        )}

        {phase === 'apres' && (medecin
          ? <ApresMedecin rdvId={rdvId} dossier={dossier} onReprendre={rejoindre} />
          : <ApresPatient rdvId={rdvId} dossier={dossier} t={t} onReprendre={rejoindre} />)}

        {erreur && <p className="erreur">{erreur}</p>}
        {medecin && <small className="note">{t.note}</small>}
      </div>
    </div>
  );
}

// ---------- AVANT, côté patient : information + consentement libre et éclairé ----------
function AvantPatient({ rdvId, dossier, t }) {
  const [lieu, setLieu] = useState('');
  const [contact, setContact] = useState('');
  const [accepte, setAccepte] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState('');
  useEffect(() => {
    if (dossier?.lieu_patient) setLieu(dossier.lieu_patient);
    if (dossier?.contact_urgence) setContact(dossier.contact_urgence);
  }, [dossier?.lieu_patient, dossier?.contact_urgence]);

  async function envoyer(e) {
    e.preventDefault();
    setEnCours(true); setErreur('');
    try { await consentir(rdvId, lieu.trim(), contact.trim()); }
    catch (err) { console.error(err); setErreur(t.erreurEnvoi); }
    finally { setEnCours(false); }
  }

  return (
    <section className="bloc-tc">
      <h3>{t.avant}</h3>
      <ul className="infos-tc">{t.infos.map(i => <li key={i}>{i}</li>)}</ul>
      <form className="form-tc" onSubmit={envoyer}>
        <label>{t.lieu}<input value={lieu} onChange={e => setLieu(e.target.value)} maxLength={200} required /><small>{t.lieuAide}</small></label>
        <label>{t.contact}<input value={contact} onChange={e => setContact(e.target.value)} maxLength={100} required /></label>
        <label className="case"><input type="checkbox" checked={accepte} onChange={e => setAccepte(e.target.checked)} /> {t.accepte}</label>
        <button className="plein" disabled={!accepte || enCours}>{t.consentir}</button>
        {dossier?.consentement_le && <p className="ok-tc"><Icone nom="coche" taille={16} /> {t.consenti} · {new Date(dossier.consentement_le).toLocaleString(t === TEXTES_VIDEO_PATIENT.ar ? 'ar-TN' : 'fr-FR')}</p>}
        {erreur && <p className="erreur">{erreur}</p>}
      </form>
    </section>
  );
}

// ---------- AVANT, côté médecin : se présenter, identifier le patient, vérifier l'éligibilité ----------
function AvantMedecin({ ctx, dossier }) {
  const [cases, setCases] = useState({});
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState('');
  useEffect(() => { if (dossier?.eligibilite) setCases(dossier.eligibilite); }, [dossier?.eligibilite]);
  if (!ctx) return <p className="vide">Chargement du dossier…</p>;

  const toutCoche = CRITERES_ELIGIBILITE.every(([cle]) => cases[cle]);
  async function valider() {
    setEnCours(true); setErreur('');
    try { await validerEligibilite(ctx, cases); }
    catch (e) { setErreur(e.message); }
    finally { setEnCours(false); }
  }

  return (
    <section className="bloc-tc grille-tc">
      <div>
        <h3>Vous vous présentez</h3>
        <p><b>Dr {ctx.medecin?.nom || '—'}</b><br />N° d’inscription : {ctx.medecin?.numero_inscription || <i>à renseigner (table medecins)</i>}</p>
        <h3>Patient</h3>
        <p><b>{ctx.patient?.nom}</b> · {ctx.patient?.age} ans · {ctx.patient?.sexe}<br />Motif : {ctx.rdv.motif}</p>
        <p className={`pastille-statut ${ctx.typeConsultation === 'suivi' ? 'teal' : 'violet'}`}>
          {ctx.typeConsultation === 'suivi' ? 'Consultation de suivi (moins de 6 mois)' : 'Première consultation (ou plus de 6 mois)'}
        </p>
        <small className="note">
          Prescription à distance : {ctx.typeConsultation === 'suivi' ? 'listes O, A et B' : 'liste O seulement'} ; jamais la liste interdite.
          Sans diagnostic, pas de prescription.
        </small>
        <h3>Consentement du patient</h3>
        {dossier?.consentement_le
          ? <p className="ok-tc"><Icone nom="coche" taille={16} /> Donné le {heure(dossier.consentement_le)}<br />Lieu : {dossier.lieu_patient}<br />Contact d’urgence : {dossier.contact_urgence || '—'}</p>
          : <p className="vide">Pas encore donné : le patient le donne en ouvrant la consultation.</p>}
      </div>
      <div>
        <h3>Éligibilité (critères d’exclusion)</h3>
        {CRITERES_ELIGIBILITE.map(([cle, texte]) => (
          <label key={cle} className="case">
            <input type="checkbox" checked={!!cases[cle]} onChange={e => setCases(c => ({ ...c, [cle]: e.target.checked }))} /> {texte}
          </label>
        ))}
        {!toutCoche && <small className="note">Un critère manque : proposez plutôt une consultation au cabinet.</small>}
        <button className="plein" disabled={!toutCoche || enCours} onClick={valider}>Valider l’éligibilité</button>
        {dossier?.eligibilite_le && <p className="ok-tc"><Icone nom="coche" taille={16} /> Validée le {heure(dossier.eligibilite_le)}</p>}
        {erreur && <p className="erreur">{erreur}</p>}
      </div>
    </section>
  );
}

// ---------- PENDANT, côté médecin : identifier le patient et savoir où il est ----------
function PendantMedecin({ rdvId, ctx, dossier }) {
  return (
    <section className="bloc-tc bandeau-tc">
      <span><b>Patient :</b> {ctx?.patient?.nom} · {ctx?.patient?.age} ans · <b>Lieu :</b> {dossier?.lieu_patient || '—'} · <b>Contact d’urgence :</b> {dossier?.contact_urgence || '—'}</span>
      {dossier?.identite_verifiee_le
        ? <span className="ok-tc"><Icone nom="coche" taille={16} /> Identité vérifiée</span>
        : <button onClick={() => majDossierMedecin(rdvId, { identite_verifiee_le: new Date().toISOString() })}>
            Identité vérifiée (nom, âge, pièce d’identité montrée)
          </button>}
    </section>
  );
}

// ---------- PENDANT, côté patient : le médecin s'est présenté ----------
function IdentiteMedecin({ dossier, t }) {
  if (!dossier?.medecin_nom) return null;
  return (
    <section className="bloc-tc bandeau-tc">
      <span><b>{t.medecin} :</b> Dr {dossier.medecin_nom} · {t.inscription} : {dossier.medecin_numero || t.nonRenseigne}</span>
    </section>
  );
}

// ---------- APRÈS, côté médecin : compte-rendu et stratégie de suivi, partagés avec le patient ----------
function ApresMedecin({ rdvId, dossier, onReprendre }) {
  const [conclusion, setConclusion] = useState(dossier?.compte_rendu?.conclusion || '');
  const [conduite, setConduite] = useState(dossier?.compte_rendu?.conduite || '');
  const [suivi, setSuivi] = useState(dossier?.compte_rendu?.suivi || 'aucun');
  const [etat, setEtat] = useState('');

  async function enregistrer(e) {
    e.preventDefault();
    setEtat('envoi');
    try {
      await majDossierMedecin(rdvId, {
        compte_rendu: { conclusion: conclusion.trim(), conduite: conduite.trim(), suivi },
        compte_rendu_le: new Date().toISOString(),
      });
      setEtat('ok');
    } catch (err) { setEtat(err.message); }
  }

  return (
    <section className="bloc-tc">
      <h3>Compte-rendu de la séance</h3>
      <p className="note">
        Début : {dossier?.debut_le ? heure(dossier.debut_le) : '—'} · Fin : {dossier?.fin_le ? heure(dossier.fin_le) : '—'} ·
        Identité vérifiée : {dossier?.identite_verifiee_le ? 'oui' : 'non'}
      </p>
      <form className="form-tc" onSubmit={enregistrer}>
        <label>Conclusion<textarea rows={3} maxLength={1000} value={conclusion} onChange={e => setConclusion(e.target.value)} required /></label>
        <label>Conduite à tenir (conseils, éducation à la santé)<textarea rows={3} maxLength={1000} value={conduite} onChange={e => setConduite(e.target.value)} /></label>
        <label>Suivi
          <select value={suivi} onChange={e => setSuivi(e.target.value)}>
            {Object.entries(SUIVIS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <small className="note">Une ordonnance se rédige dans l’onglet Ordonnance (prescription électronique, sans IA).</small>
        <div className="commandes-video">
          <button className="plein" disabled={!conclusion.trim() || etat === 'envoi'}>Enregistrer et partager avec le patient</button>
          <button type="button" onClick={onReprendre}>Reprendre l’appel</button>
        </div>
        {etat === 'ok' && <p className="ok-tc"><Icone nom="coche" taille={16} /> Compte-rendu partagé avec le patient.</p>}
        {etat && etat !== 'ok' && etat !== 'envoi' && <p className="erreur">{etat}</p>}
      </form>
      {dossier?.evaluation_le && (
        <p className="note">Avis du patient : {dossier.satisfaction}/5 · image et son : {dossier.qualite_technique}{dossier.evaluation_commentaire ? ` · « ${dossier.evaluation_commentaire} »` : ''}</p>
      )}
    </section>
  );
}

// ---------- APRÈS, côté patient : évaluer la séance, lire le compte-rendu ----------
function ApresPatient({ rdvId, dossier, t, onReprendre }) {
  const [note, setNote] = useState(0);
  const [qualite, setQualite] = useState('bonne');
  const [commentaire, setCommentaire] = useState('');
  const [etat, setEtat] = useState(dossier?.evaluation_le ? 'ok' : '');

  async function envoyer(e) {
    e.preventDefault();
    setEtat('envoi');
    try { await evaluer(rdvId, note, qualite, commentaire); setEtat('ok'); }
    catch (err) { console.error(err); setEtat('erreur'); }
  }

  return (
    <section className="bloc-tc">
      <CompteRendu dossier={dossier} t={t} />
      <h3>{t.apres}</h3>
      {etat === 'ok' ? <p className="ok-tc"><Icone nom="coche" taille={16} /> {t.merci}</p> : (
        <form className="form-tc" onSubmit={envoyer}>
          <div className="etoiles" role="radiogroup" aria-label={t.noteLabel}>
            {[1, 2, 3, 4, 5].map(n => (
              <button type="button" key={n} className={n <= note ? 'pleine' : ''} onClick={() => setNote(n)} aria-label={`${n}/5`}>★</button>
            ))}
          </div>
          <label>{t.qualite}
            <select value={qualite} onChange={e => setQualite(e.target.value)}>
              {Object.entries(t.qualites).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label>{t.commentaire}<input value={commentaire} onChange={e => setCommentaire(e.target.value)} maxLength={300} /></label>
          <button className="plein" disabled={!note || etat === 'envoi'}>{t.envoyer}</button>
          {etat === 'erreur' && <p className="erreur">{t.erreurEnvoi}</p>}
        </form>
      )}
      <div className="commandes-video"><button onClick={onReprendre}>{t.rejoindre}</button></div>
    </section>
  );
}

// ---------- Le compte-rendu, tel que le patient le voit ----------
function CompteRendu({ dossier, t }) {
  const cr = dossier?.compte_rendu;
  if (!cr) return null;
  return (
    <div className="compte-rendu-tc">
      <h3>{t.compteRendu}{dossier.medecin_nom ? ` · Dr ${dossier.medecin_nom}` : ''}</h3>
      <p><b>{t.conclusion} :</b> {cr.conclusion}</p>
      {cr.conduite && <p><b>{t.conduite} :</b> {cr.conduite}</p>}
      <p><b>{t.suiviTitre} :</b> {t.suivi[cr.suivi] || cr.suivi}</p>
    </div>
  );
}

// ---------- Dans « Mes rendez-vous » : le compte-rendu d'une téléconsultation passée ----------
export function CompteRenduVideo({ rdvId, t }) {
  const [dossier, setDossier] = useState(null);
  useEffect(() => { lireDossier(rdvId).then(setDossier).catch(() => {}); }, [rdvId]);
  return <CompteRendu dossier={dossier} t={t} />;
}
