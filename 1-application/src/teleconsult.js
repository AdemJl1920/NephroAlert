// teleconsult.js : la téléconsultation vidéo 1 médecin ↔ 1 patient
// - La vidéo passe DIRECTEMENT entre les deux navigateurs (WebRTC, chiffrée DTLS-SRTP)
// - Supabase Realtime sert seulement à la « signalisation » (offre, réponse, candidats ICE)
// - Le canal est PRIVÉ : seuls le médecin et le patient du rendez-vous y entrent
//   (règles RLS sur realtime.messages, fichier 2-base-de-donnees/11_teleconsultation_webrtc.sql)
//
// La classe ne connaît pas React : elle reçoit deux balises <video> et signale son état
// par onEtat(code). Codes : attente, connexion, connecte, instable, echec, parti, raccroche, termine, canal, double

// STUN : aide chaque navigateur à découvrir son adresse publique (gratuit, Google)
// TURN : relais quand le réseau bloque la connexion directe (4G, wifi d'école…) — facultatif,
//        rempli seulement si les variables VITE_TURN_* existent dans .env / Vercel
const ICE_SERVERS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
if (import.meta.env.VITE_TURN_URL) {
  ICE_SERVERS.push({
    urls: import.meta.env.VITE_TURN_URL.split(',').map(u => u.trim()),
    username: import.meta.env.VITE_TURN_USERNAME,
    credential: import.meta.env.VITE_TURN_CREDENTIAL,
  });
}

export class Teleconsultation {
  constructor({ supabase, rdvId, role, userId, localVideo, remoteVideo, onEtat }) {
    this.supabase = supabase;
    this.rdvId = rdvId;          // id du rendez-vous : même valeur côté médecin et patient = même salle
    this.role = role;            // 'medecin' ou 'patient'
    this.userId = userId;
    this.localVideo = localVideo;
    this.remoteVideo = remoteVideo;
    this.onEtat = onEtat || (() => {});
    this.candidatsEnAttente = [];
    this.offreEnvoyee = false;
    this.autreEtaitLa = false;
    this.termine = false;
  }

  // ---------- 1. Démarrer : caméra, connexion P2P, canal privé ----------
  async demarrer() {
    this.flux = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    this.localVideo.srcObject = this.flux;
    this.pc = this.#nouvelleConnexion();

    await this.supabase.realtime.setAuth(); // le canal privé vérifie le jeton de l'utilisateur connecté
    this.canal = this.supabase.channel(`consult-${this.rdvId}`, {
      config: { private: true, broadcast: { self: false }, presence: { key: this.userId } },
    });

    this.canal
      .on('broadcast', { event: 'signal' }, ({ payload }) => this.#recevoir(payload))
      .on('presence', { event: 'sync' }, () => this.#presence())
      .subscribe(async (statut) => {
        if (statut === 'SUBSCRIBED') {
          await this.canal.track({ role: this.role });
          this.onEtat('attente');
        } else if (statut === 'CHANNEL_ERROR' || statut === 'TIMED_OUT') {
          this.onEtat('canal'); // accès refusé (SQL 11 pas lancé, rendez-vous non confirmé…) ou réseau
        }
      });
  }

  // ---------- 2. La connexion pair-à-pair ----------
  #nouvelleConnexion() {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.flux.getTracks().forEach(piste => pc.addTrack(piste, this.flux));

    pc.onicecandidate = (e) => {
      if (e.candidate) this.#envoyer({ type: 'candidat', candidat: e.candidate.toJSON() });
    };
    pc.ontrack = (e) => { this.remoteVideo.srcObject = e.streams[0]; };
    pc.onconnectionstatechange = () => {
      if (this.termine || pc !== this.pc) return; // une ancienne connexion qui se ferme : on l'ignore
      const codes = { connecting: 'connexion', connected: 'connecte', disconnected: 'instable', failed: 'echec' };
      if (codes[pc.connectionState]) this.onEtat(codes[pc.connectionState]);
    };
    return pc;
  }

  // ---------- 3. Qui est dans la salle ? ----------
  #presence() {
    // Une seule session par participant (cours : « ouvrir la session une seule fois par intervenant »)
    if ((this.canal.presenceState()[this.userId] || []).length > 1) this.onEtat('double');
    const roles = Object.values(this.canal.presenceState()).flat().map(p => p.role);
    const autreRole = this.role === 'medecin' ? 'patient' : 'medecin';
    const autreLa = roles.includes(autreRole);

    if (!autreLa && this.autreEtaitLa) {
      this.onEtat('parti');
      this.#reinitialiser();
    }
    this.autreEtaitLa = autreLa;

    // Règle simple : c'est toujours le médecin qui lance l'appel (les deux offres ne se croisent jamais)
    if (autreLa && this.role === 'medecin' && !this.offreEnvoyee) this.#faireOffre();
  }

  async #faireOffre() {
    this.offreEnvoyee = true;
    const offre = await this.pc.createOffer();
    await this.pc.setLocalDescription(offre);
    this.#envoyer({ type: 'offre', sdp: this.pc.localDescription.toJSON() });
  }

  // ---------- 4. Les messages de signalisation ----------
  async #recevoir(msg) {
    if (msg.de === this.userId || this.termine) return;
    try {
      switch (msg.type) {
        case 'offre': {
          if (this.role !== 'patient') return;
          if (this.pc.signalingState !== 'stable') this.#reinitialiser(); // le médecin relance l'appel
          await this.pc.setRemoteDescription(msg.sdp);
          await this.#viderCandidats();
          const reponse = await this.pc.createAnswer();
          await this.pc.setLocalDescription(reponse);
          this.#envoyer({ type: 'reponse', sdp: this.pc.localDescription.toJSON() });
          break;
        }
        case 'reponse':
          if (this.role !== 'medecin' || this.pc.signalingState !== 'have-local-offer') return;
          await this.pc.setRemoteDescription(msg.sdp);
          await this.#viderCandidats();
          break;
        case 'candidat':
          // Un candidat peut arriver avant l'offre / la réponse : on le garde de côté
          if (this.pc.remoteDescription) await this.pc.addIceCandidate(msg.candidat);
          else this.candidatsEnAttente.push(msg.candidat);
          break;
        case 'raccroche':
          this.onEtat('raccroche');
          this.#reinitialiser();
          break;
      }
    } catch (e) {
      console.error('Téléconsultation, signalisation :', e);
    }
  }

  async #viderCandidats() {
    for (const c of this.candidatsEnAttente) await this.pc.addIceCandidate(c);
    this.candidatsEnAttente = [];
  }

  // L'autre est parti : on prépare une connexion neuve, l'appel reprend quand il revient
  #reinitialiser() {
    this.pc?.close();
    this.remoteVideo.srcObject = null;
    this.candidatsEnAttente = [];
    this.offreEnvoyee = false;
    this.pc = this.#nouvelleConnexion();
  }

  #envoyer(payload) {
    this.canal?.send({ type: 'broadcast', event: 'signal', payload: { ...payload, de: this.userId } });
  }

  // ---------- 5. Les boutons ----------
  basculerMicro() {
    const piste = this.flux?.getAudioTracks()[0];
    if (piste) piste.enabled = !piste.enabled;
    return piste ? piste.enabled : false;
  }

  basculerCamera() {
    const piste = this.flux?.getVideoTracks()[0];
    if (piste) piste.enabled = !piste.enabled;
    return piste ? piste.enabled : false;
  }

  async raccrocher() {
    if (this.termine) return;
    this.termine = true;
    this.#envoyer({ type: 'raccroche' });
    this.pc?.close();
    this.flux?.getTracks().forEach(piste => piste.stop()); // le voyant de la caméra s'éteint
    if (this.canal) await this.supabase.removeChannel(this.canal);
    this.localVideo.srcObject = null;
    this.remoteVideo.srcObject = null;
    this.onEtat('termine');
  }
}
