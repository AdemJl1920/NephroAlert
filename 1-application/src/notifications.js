// notifications.js : les notifications du téléphone, au même endroit pour toute l'application.
// - Dans l'APK (Capacitor), on passe par le plugin officiel @capacitor/local-notifications :
//   la WebView Android ne connaît pas l'API Notification du navigateur.
//   Une notification PROGRAMMÉE (rappel de prise) est confiée à Android : elle sonne même application fermée.
// - Dans le navigateur (site, PWA), on garde l'API Notification du navigateur.
// Limite assumée : un message du médecin n'est notifié que si l'application tourne (ouverte ou en arrière-plan).
// Le notifier application fermée demanderait des notifications « push » (Firebase) : écarté pour le prototype.
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const natif = Capacitor.isNativePlatform();

// 'accordee' | 'refusee' | 'a-demander'
export async function etatPermission() {
  if (natif) {
    const { display } = await LocalNotifications.checkPermissions();
    return display === 'granted' ? 'accordee' : display === 'denied' ? 'refusee' : 'a-demander';
  }
  if (typeof Notification === 'undefined') return 'refusee';
  return Notification.permission === 'granted' ? 'accordee' : Notification.permission === 'denied' ? 'refusee' : 'a-demander';
}

// Affiche la demande d'autorisation du système ; renvoie true si elle est accordée.
// (Android 13 et plus la demande ; Android 12 et moins l'accordent d'office.)
export async function demanderPermission() {
  if (natif) {
    const { display } = await LocalNotifications.requestPermissions();
    return display === 'granted';
  }
  if (typeof Notification === 'undefined') return false;
  return (await Notification.requestPermission()) === 'granted';
}

// Un identifiant différent pour chaque notification immédiate (Android exige un entier)
let prochainId = 1000 + (Date.now() % 100000);

// Notification immédiate (nouveau message, rendez-vous confirmé…)
export async function notifier(titre, corps) {
  try {
    if (natif) {
      await LocalNotifications.schedule({ notifications: [{ id: prochainId++, title: titre, body: corps }] });
    } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
      // Dans le navigateur, seulement si l'onglet est caché : sinon l'annonce dans la page suffit
      new Notification(titre, { body: corps, icon: '/icone-192.png' });
    }
  } catch { /* notification refusée ou impossible : l'annonce dans l'application reste */ }
}

// Rappel quotidien à heure fixe, confié à Android (APK seulement) : il sonne même application fermée.
// id fixe : reprogrammer avec le même id remplace l'ancien rappel au lieu de l'ajouter.
export async function programmerChaqueJour(id, heure, titre, corps) {
  if (!natif) return false;
  await LocalNotifications.schedule({
    notifications: [{ id, title: titre, body: corps, schedule: { on: { hour: heure, minute: 0 }, allowWhileIdle: true } }],
  });
  return true;
}

export async function annuler(ids) {
  if (natif && ids.length) await LocalNotifications.cancel({ notifications: ids.map(id => ({ id })) });
}

export const estNatif = natif;
