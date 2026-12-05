// synchro.js : rattraper ce que le temps réel a manqué.
// Le temps réel de Supabase ne renvoie JAMAIS les événements perdus pendant une coupure.
// Or sur téléphone la connexion coupe souvent : écran verrouillé, application en arrière-plan,
// réseau mobile qui décroche. Un message envoyé à ce moment-là n'arriverait qu'au prochain rechargement.
// Deux parades, utilisées par tous les espaces qui écoutent la base :
//   1. recharger les données à chaque (re)connexion du canal temps réel ;
//   2. recharger quand l'application revient au premier plan ou que le réseau revient.
import { useEffect, useRef } from 'react';

// À passer à .subscribe(...) : Supabase appelle cette fonction avec l'état du canal.
// 'SUBSCRIBED' arrive à la première connexion ET après chaque reconnexion automatique.
export const rechargerSiConnecte = recharger => statut => {
  if (statut === 'SUBSCRIBED') recharger();
};

// Recharge quand l'écran redevient visible (retour dans l'application, téléphone déverrouillé)
// ou quand le réseau revient. Marche dans le navigateur, la PWA et l'APK (WebView Android).
export function useRetourAuPremierPlan(recharger) {
  const derniere = useRef(recharger);
  useEffect(() => { derniere.current = recharger; });
  useEffect(() => {
    const auRetour = () => { if (document.visibilityState === 'visible') derniere.current(); };
    document.addEventListener('visibilitychange', auRetour);
    window.addEventListener('online', auRetour);
    return () => {
      document.removeEventListener('visibilitychange', auRetour);
      window.removeEventListener('online', auRetour);
    };
  }, []);
}
