// horloge.js : faire « suivre l'heure » à toute l'application.
// Sans ça, React ne recalcule l'écran que quand une donnée change : un rendez-vous reste « à venir »
// après son heure, un créneau passé reste cliquable, « questionnaire à remplir » n'apparaît pas…
// tant qu'on ne recharge pas la page.
import { createElement, useEffect, useRef, useState } from 'react';

// Recalcule l'écran au début de chaque minute, et quand on revient sur l'onglet ou dans l'APK.
// auRetour (facultatif) : appelé quand l'app revient au premier plan ou quand la date change
//   -> on y met rafraichir(), pour recharger les données (le temps réel a pu être coupé en veille).
export function useMaintenant(auRetour) {
  const [maintenant, setMaintenant] = useState(() => new Date());
  const rappel = useRef(auRetour);
  useEffect(() => { rappel.current = auRetour; });

  useEffect(() => {
    let jour = new Date().toDateString();
    let minuteur;

    const tic = () => {
      const d = new Date();
      setMaintenant(d);
      // Passage de minuit : les analyses (« bilan en retard », prises du jour…) dépendent de la date
      if (d.toDateString() !== jour) { jour = d.toDateString(); rappel.current?.(); }
      // Prochain tic pile au début de la minute suivante, pour que l'horloge ne soit jamais en retard
      minuteur = setTimeout(tic, 60000 - (d.getSeconds() * 1000 + d.getMilliseconds()));
    };
    minuteur = setTimeout(tic, 60000 - (new Date().getSeconds() * 1000 + new Date().getMilliseconds()));

    // Retour sur l'onglet / l'APK, ou retour du réseau : on remet l'heure et on recharge
    const retour = () => {
      if (document.visibilityState !== 'visible') return;
      clearTimeout(minuteur);
      tic();
      rappel.current?.();
    };
    document.addEventListener('visibilitychange', retour);
    window.addEventListener('online', retour);
    return () => {
      clearTimeout(minuteur);
      document.removeEventListener('visibilitychange', retour);
      window.removeEventListener('online', retour);
    };
  }, []);

  return maintenant;
}

// L'horloge de l'en-tête : « ven. 4 déc. · 21:45 ». La langue est celle de l'écran (fr ou ar).
export function Horloge() {
  const maintenant = useMaintenant();
  const ref = useRef(null);
  const [locale, setLocale] = useState('fr-FR');
  // On lit la langue de l'écran (attribut lang posé par Coquille) à chaque tic de l'horloge
  useEffect(() => {
    const lang = ref.current?.closest('[lang]')?.getAttribute('lang');
    setLocale(lang === 'ar' ? 'ar-TN' : 'fr-FR');
  }, [maintenant]);
  const date = maintenant.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
  const heure = maintenant.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  return createElement('time', { ref, className: 'horloge', dateTime: maintenant.toISOString() }, `${date} · ${heure}`);
}
