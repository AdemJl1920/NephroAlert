// Aidant.jsx : l'espace de l'aidant familial (lot D)
// L'aidant voit SEULEMENT le patient qui l'a désigné (règles RLS du fichier 10) : tension, médicaments, rendez-vous.
// Il peut cocher « pris » ou « oublié » à la place du patient. Il ne voit ni les bilans, ni les messages.
// Le patient peut lui retirer l'accès à tout moment (Mon profil > Mes aidants).
import { useEffect, useState } from 'react';
import { chargerTout, noterPrise, jourLocal } from './donnees';
import { TEXTES } from './textesPatient';
import { useEnvoi, etatRdv } from './EchangesPatient';
import { CourbeTension, cibles, auDessus, momentsDe } from './Patient';
import { Coquille, EnTete } from './Coquille';
import { Icone } from './Icones';
import { useMaintenant } from './horloge';
import './patient.css';

const PLUS = {
  fr: {
    accompagnez: nom => `Vous accompagnez ${nom}`, sousTitre: 'Tension, médicaments et rendez-vous',
    espaceAidant: 'Espace aidant', piedAidant: 'Yaqadha · Espace aidant',
    prisesDuJour: 'Médicaments du jour', cocherPour: 'Vous pouvez cocher les prises à sa place.',
    tensions: 'Dernières tensions', rdvAVenir: 'Rendez-vous', aucunAcces: 'Aucun patient ne vous a donné accès, ou l\'accès a été retiré.',
    limite: 'En tant qu\'aidant, vous ne voyez ni les analyses ni les messages du médecin.',
  },
  ar: {
    accompagnez: nom => `أنت ترافق ${nom}`, sousTitre: 'ضغط الدم والأدوية والمواعيد',
    espaceAidant: 'فضاء المرافق', piedAidant: 'يقظة · فضاء المرافق',
    prisesDuJour: 'أدوية اليوم', cocherPour: 'يمكنك تسجيل تناول الأدوية بدلًا منه.',
    tensions: 'آخر قياسات الضغط', rdvAVenir: 'المواعيد', aucunAcces: 'لم يمنحك أي مريض حق الاطلاع، أو تم سحبه.',
    limite: 'بصفتك مرافقًا، لا ترى التحاليل ولا رسائل الطبيب.',
  },
};

export default function Aidant({ quitter }) {
  const [patients, setPatients] = useState(null);
  const [erreur, setErreur] = useState('');
  const [langue, setLangue] = useState(() => { try { return localStorage.getItem('langue') || 'fr'; } catch { return 'fr'; } });
  const t = { ...TEXTES[langue], ...PLUS[langue] };

  async function rafraichir() { try { setPatients(await chargerTout()); } catch (e) { setErreur(e.message); } }
  useEffect(() => { rafraichir(); }, []);
  // L'écran suit l'heure : recalcul chaque minute, rechargement au retour dans l'app et à minuit
  useMaintenant(rafraichir);
  function changerLangue(l) { setLangue(l); try { localStorage.setItem('langue', l); } catch { /* rien */ } }

  const p = patients?.[0];
  const langues = (
    <div className="langues" role="group">
      <button className={langue === 'fr' ? 'actif' : ''} onClick={() => changerLangue('fr')} lang="fr">FR</button>
      <button className={langue === 'ar' ? 'actif' : ''} onClick={() => changerLangue('ar')} lang="ar">عربي</button>
    </div>
  );

  return (
    <Coquille espace="aidant" menu={[{ id: 'suivi', libelle: t.navAccueil, icone: 'maison', actif: true, aller: () => {} }]}
      dir={langue === 'ar' ? 'rtl' : 'ltr'} lang={langue}
      enTete={<EnTete titre={p ? t.accompagnez(p.nom.split(' ')[0]) : t.espaceAidant} sousTitre={t.sousTitre} avant={langues}
        utilisateur={{ nom: t.espaceAidant, role: p?.nom ?? '', couleur: 'teal' }} />}
      pied={<><span>{t.piedAidant}</span><small>{t.slogan}</small>
        <button onClick={quitter}><Icone nom="sortie" taille={18} /> {t.deconnexion}</button></>}>
      {erreur && <p className="erreur">{t.erreurBase} {erreur}</p>}
      {!erreur && !patients && <p className="attente">{t.chargement}</p>}
      {patients && !p && <p className="vide">{t.aucunAcces}</p>}
      {p && <Suivi t={t} p={p} rafraichir={rafraichir} langue={langue} />}
    </Coquille>
  );
}

function Suivi({ t, p, rafraichir, langue }) {
  const envoi = useEnvoi(t);
  const aujourdhui = jourLocal();
  const seuils = cibles(p);
  const mesures = [...p.mesures].filter(m => m.systolique && m.diastolique).sort((a, b) => new Date(b.date_mesure) - new Date(a.date_mesure));
  const rdv = p.rendezVous.filter(r => ['demande', 'confirme'].includes(etatRdv(r)));
  const date = d => new Date(d).toLocaleDateString(langue === 'ar' ? 'ar-TN' : 'fr-FR');
  const dateHeure = d => new Date(d).toLocaleString(t.locale, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="page-patient">
      <div className="grille-patient">
        <section className="carte-patient">
          <h2><Icone nom="pilule" /> {t.prisesDuJour}</h2>
          <small>{t.cocherPour}</small>
          {p.prescriptions.length === 0 && <p className="vide">{t.aucunMedicament}</p>}
          <ul className="prises">
            {p.prescriptions.flatMap(pr => momentsDe(pr).map(moment => {
              const prise = p.prises.find(x => x.prescription_id === pr.id && x.jour === aujourdhui && x.moment === moment);
              const noter = statut => envoi.essayer(async () => { await noterPrise(p.id, pr.id, moment, statut); await rafraichir(); });
              return (
                <li key={`${pr.id}-${moment}`} className={prise ? `prise ${prise.statut}` : 'prise'}>
                  <span className="prise-moment">{t.moments[moment]}</span>
                  <strong>{pr.medicament}</strong>
                  <span className="prise-boutons">
                    <button disabled={envoi.enCours} className={prise?.statut === 'pris' ? 'plein' : ''} onClick={() => noter('pris')}><Icone nom="coche" taille={16} /> {t.pris}</button>
                    <button disabled={envoi.enCours} className={prise?.statut === 'oublie' ? 'oublie-choisi' : ''} onClick={() => noter('oublie')}>{t.oublie}</button>
                  </span>
                </li>
              );
            }))}
          </ul>
          {envoi.erreur && <p className="erreur" role="alert">{envoi.erreur}</p>}
        </section>

        <section className="carte-patient">
          <h2><Icone nom="calendrier" /> {t.rdvAVenir}</h2>
          {rdv.length === 0 && <p className="vide">{t.aucunRdv}</p>}
          <ul className="liste-rdv">
            {rdv.map(r => (
              <li key={r.id} className={`rdv ${etatRdv(r)}`}>
                <div className="rdv-tete">
                  <i className={`pastille-statut ${etatRdv(r) === 'confirme' ? 'teal' : 'ambre'}`}>{t.statutRdv[etatRdv(r)]}</i>
                  <span className="rdv-type">{t.typeRdv[r.type]}</span>
                </div>
                <strong>{r.motif}</strong>
                {r.date_rdv && <p className="rdv-date">{dateHeure(r.date_rdv)}</p>}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="carte-patient">
        <h2><Icone nom="coeur" /> {t.tensions}</h2>
        {mesures.length === 0 && <p className="vide">{t.aucuneMesure}</p>}
        <ul className="historique">
          {mesures.slice(0, 5).map(m => (
            <li key={m.id}>
              <span>{date(m.date_mesure)}</span>
              <b dir="ltr">{m.systolique}/{m.diastolique}</b>
              <i className={`pastille-statut ${auDessus(m, seuils) ? 'ambre' : 'teal'}`}>{auDessus(m, seuils) ? t.auDessus : t.dansObjectif}</i>
            </li>
          ))}
        </ul>
        {mesures.length > 1 && <CourbeTension t={t} mesures={mesures} seuils={seuils} />}
        <small>{t.objectifTension(seuils.systolique_max, seuils.diastolique_max)}</small>
      </section>
      <small className="note centre">{t.limite}</small>
    </div>
  );
}
