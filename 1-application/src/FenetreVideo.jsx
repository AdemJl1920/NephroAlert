// FenetreVideo.jsx : la fenêtre de téléconsultation, ouverte par-dessus la page
// Utilisée côté médecin (EchangesMedecin.jsx) et côté patient (EchangesPatient.jsx)
// Les textes viennent de l'appelant (français pour le médecin, français/arabe pour le patient)
import { useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import { Teleconsultation } from './teleconsult';
import { Icone } from './Icones';
import './teleconsultation.css';

export const TEXTES_VIDEO_MEDECIN = {
  titre: 'Téléconsultation', rejoindre: 'Rejoindre la consultation', micro: 'Micro', camera: 'Caméra',
  raccrocher: 'Raccrocher', fermer: 'Fermer', vous: 'Vous',
  etats: {
    pret: 'Cliquez sur « Rejoindre » : le navigateur va demander la caméra et le micro.',
    attente: 'En attente du patient…',
    connexion: 'Connexion…',
    connecte: 'Connecté',
    instable: 'Connexion instable…',
    echec: 'Échec de connexion : le réseau bloque l’appel direct (serveur TURN nécessaire).',
    parti: 'Le patient s’est déconnecté. L’appel reprendra à son retour.',
    raccroche: 'Le patient a raccroché.',
    termine: 'Appel terminé.',
    refus: 'Caméra ou micro refusés : autorisez-les dans le navigateur (icône à gauche de l’adresse).',
    erreur: 'Impossible de démarrer la caméra ou le micro.',
    canal: 'Salle inaccessible : rendez-vous non confirmé, ou règles d’accès (SQL 11) pas encore installées.',
  },
  note: 'La vidéo passe directement entre les deux appareils, chiffrée. Prototype de démonstration.',
};

export const TEXTES_VIDEO_PATIENT = {
  fr: {
    titre: 'Téléconsultation', rejoindre: 'Rejoindre la consultation', micro: 'Micro', camera: 'Caméra',
    raccrocher: 'Raccrocher', fermer: 'Fermer', vous: 'Vous',
    etats: {
      pret: 'Appuyez sur « Rejoindre » : le téléphone ou l’ordinateur va demander la caméra et le micro.',
      attente: 'En attente de votre médecin…', connexion: 'Connexion…', connecte: 'Connecté',
      instable: 'Connexion instable…', echec: 'Échec de connexion : votre réseau bloque l’appel. Essayez un autre réseau (wifi).',
      parti: 'Le médecin s’est déconnecté. L’appel reprendra à son retour.', raccroche: 'Le médecin a raccroché.',
      termine: 'Appel terminé.', refus: 'Caméra ou micro refusés : autorisez-les dans les réglages du navigateur.',
      erreur: 'Impossible de démarrer la caméra ou le micro.', canal: 'Salle vidéo inaccessible pour le moment.',
    },
    note: 'La vidéo passe directement entre votre appareil et celui du médecin, chiffrée. Prototype de démonstration.',
  },
  ar: {
    titre: 'استشارة عن بُعد', rejoindre: 'الانضمام إلى الاستشارة', micro: 'الميكروفون', camera: 'الكاميرا',
    raccrocher: 'إنهاء المكالمة', fermer: 'إغلاق', vous: 'أنت',
    etats: {
      pret: 'اضغط على «الانضمام»: سيطلب الجهاز الإذن باستعمال الكاميرا والميكروفون.',
      attente: 'في انتظار طبيبك…', connexion: 'جارٍ الاتصال…', connecte: 'متّصل',
      instable: 'الاتصال غير مستقر…', echec: 'تعذّر الاتصال: شبكتك تمنع المكالمة. جرّب شبكة أخرى (واي فاي).',
      parti: 'انقطع اتصال الطبيب. ستُستأنف المكالمة عند عودته.', raccroche: 'أنهى الطبيب المكالمة.',
      termine: 'انتهت المكالمة.', refus: 'تمّ رفض الكاميرا أو الميكروفون: اسمح بهما في إعدادات المتصفّح.',
      erreur: 'تعذّر تشغيل الكاميرا أو الميكروفون.', canal: 'غرفة الفيديو غير متاحة حاليًا.',
    },
    note: 'يمرّ الفيديو مباشرة بين جهازك وجهاز الطبيب، وهو مشفّر. نموذج أوّلي للعرض.',
  },
};

export function FenetreVideo({ rdvId, role, titre, t, onFermer }) {
  const videoLocale = useRef(null);
  const videoDistante = useRef(null);
  const appel = useRef(null);
  const [etat, setEtat] = useState('pret');
  const [micro, setMicro] = useState(true);
  const [camera, setCamera] = useState(true);
  const [enCours, setEnCours] = useState(false); // un appel est ouvert (caméra allumée)

  // Si la fenêtre disparaît (changement d'onglet, déconnexion), on raccroche proprement
  useEffect(() => () => { appel.current?.raccrocher(); }, []);

  async function rejoindre() {
    const { data: { user } } = await supabase.auth.getUser();
    const tc = new Teleconsultation({
      supabase, rdvId, role, userId: user.id,
      localVideo: videoLocale.current, remoteVideo: videoDistante.current, onEtat: setEtat,
    });
    appel.current = tc;
    setEnCours(true);
    setEtat('connexion');
    try {
      await tc.demarrer();
    } catch (e) {
      console.error(e);
      await tc.raccrocher();
      appel.current = null;
      setEnCours(false);
      setEtat(e.name === 'NotAllowedError' ? 'refus' : 'erreur');
    }
  }

  async function raccrocher() {
    await appel.current?.raccrocher();
    appel.current = null;
    setEnCours(false);
    setMicro(true); setCamera(true);
  }

  async function fermer() {
    await raccrocher();
    onFermer();
  }

  const couleur = etat === 'connecte' ? 'ok' : ['echec', 'refus', 'erreur', 'canal'].includes(etat) ? 'ko' : '';

  return (
    <div className="voile-video" role="dialog" aria-modal="true" aria-label={t.titre}>
      <div className="fenetre-video">
        <header>
          <h2><Icone nom="telephone" taille={18} /> {t.titre}{titre ? ` · ${titre}` : ''}</h2>
          <button className="fermer-video" onClick={fermer} aria-label={t.fermer}>×</button>
        </header>

        <div className="ecrans">
          <video ref={videoDistante} className="video-distante" autoPlay playsInline />
          <video ref={videoLocale} className="video-locale" autoPlay playsInline muted aria-label={t.vous} />
        </div>

        <p className={`etat-video ${couleur}`} role="status">{t.etats[etat]}</p>

        <div className="commandes-video">
          {!enCours ? (
            <button className="plein" onClick={rejoindre}>{t.rejoindre}</button>
          ) : (
            <>
              <button className={micro ? '' : 'coupe'} onClick={() => setMicro(appel.current.basculerMicro())}>{t.micro}</button>
              <button className={camera ? '' : 'coupe'} onClick={() => setCamera(appel.current.basculerCamera())}>{t.camera}</button>
              <button className="raccrocher" onClick={raccrocher}>{t.raccrocher}</button>
            </>
          )}
        </div>
        <small className="note">{t.note}</small>
      </div>
    </div>
  );
}
