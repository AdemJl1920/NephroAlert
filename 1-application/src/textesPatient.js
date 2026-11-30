// textesPatient.js : tous les textes de l'espace patient, en français et en arabe.
// Le composant choisit la langue ; l'arabe s'affiche de droite à gauche (dir="rtl").

const nbBilansAr = n => (n === 1 ? 'تحليل واحد' : n === 2 ? 'تحليلين' : `${n} تحاليل`);

export const TEXTES = {
  fr: {
    deconnexion: 'Se déconnecter',
    installer: 'Installer l\'application',
    bonjour: 'Bonjour',
    chargement: 'Chargement…',
    erreurBase: 'La base ne répond pas :',
    aucunDossier: 'Aucun dossier patient n\'est associé à ce compte.',
    prototype: 'Prototype : toutes les données sont fictives.',

    tensionHauteT: 'Votre tension est élevée depuis plusieurs jours.',
    tensionHauteS: 'Contactez votre médecin pour en parler.',
    bilanT: 'Votre bilan rénal est à faire.',
    bilanS: 'Une prise de sang et une analyse d\'urine suffisent.',
    calmeT: 'Tout est à jour.',
    calmeS: 'Continuez à mesurer votre tension régulièrement.',

    prochainTitre: 'Mon prochain bilan rénal',
    prochainAvant: 'À faire avant le',
    prochainMaintenant: 'À faire dès maintenant',
    prochainDetail: n => `Prise de sang (créatinine) et analyse d'urine (albumine). Votre médecin conseille ${n} bilan${n > 1 ? 's' : ''} par an.`,

    maTension: 'Ma tension',
    mesureeLe: 'mesurée le',
    aucuneMesure: 'aucune mesure',
    recevoir: 'Recevoir la mesure du tensiomètre',
    capteurSimule: 'Capteur simulé dans ce prototype.',
    saisirMain: 'Ou saisir à la main',
    systolique: 'Systolique',
    diastolique: 'Diastolique',
    enregistrer: 'Enregistrer',
    courbeTitre: 'Mes dernières mesures',
    objectif: 'Objectif : moins de 135/85',

    messagesTitre: 'Messages de mon médecin',
    lu: 'J\'ai lu',
    nouveau: 'Nouveau',
    nouveauMessage: 'Nouveau message de votre médecin',
    rappel: {
      bilan_retard: d => `Votre bilan rénal est en retard (dernier bilan : ${d}). Merci de faire une prise de sang et une analyse d'urine.`,
      bilan_bientot: d => `Votre prochain bilan rénal est à faire avant le ${d}.`,
      tension: d => `Votre tension moyenne (${d}) est trop élevée. Prenez rendez-vous avec votre médecin.`,
      message: d => d, // message libre écrit par le médecin
    },

    conseilsTitre: 'Protéger mes reins au quotidien',
    conseils: [
      ['Moins de sel.', 'Éviter de resaler et limiter les plats industriels.'],
      ['De l\'eau, régulièrement.', 'Surtout quand il fait chaud.'],
      ['Pas d\'anti-inflammatoires sans avis médical.', 'Ibuprofène et diclofénac fatiguent les reins.'],
    ],

    consentTitre: 'Avant de commencer',
    consentTexte: [
      'NéphroAlert conserve vos mesures de tension, vos résultats d\'analyses et vos traitements pour aider votre médecin à protéger vos reins.',
      'Seuls vous et votre médecin pouvez voir ces données. Elles ne sont ni vendues ni partagées.',
      'Vous pouvez à tout moment demander à votre médecin l\'accès à votre dossier ou la suppression de vos données.',
      'Conformément à la loi tunisienne n° 2004-63 sur la protection des données à caractère personnel.',
    ],
    consentCase: 'J\'ai lu et j\'accepte',
    consentBouton: 'Continuer',
  },

  ar: {
    deconnexion: 'تسجيل الخروج',
    installer: 'تثبيت التطبيق',
    bonjour: 'مرحبا',
    chargement: 'جارٍ التحميل…',
    erreurBase: 'قاعدة البيانات لا تستجيب:',
    aucunDossier: 'لا يوجد ملف مريض مرتبط بهذا الحساب.',
    prototype: 'نموذج تجريبي: جميع البيانات وهمية.',

    tensionHauteT: 'ضغط دمك مرتفع منذ عدة أيام.',
    tensionHauteS: 'اتصل بطبيبك للحديث عن ذلك.',
    bilanT: 'حان وقت تحليل الكلى.',
    bilanS: 'يكفي تحليل دم وتحليل بول.',
    calmeT: 'كل شيء على ما يرام.',
    calmeS: 'واصل قياس ضغط دمك بانتظام.',

    prochainTitre: 'تحليل الكلى القادم',
    prochainAvant: 'يجب إجراؤه قبل',
    prochainMaintenant: 'يجب إجراؤه الآن',
    prochainDetail: n => `تحليل دم (الكرياتينين) وتحليل بول (الألبومين). ينصحك طبيبك بإجراء ${nbBilansAr(n)} في السنة.`,

    maTension: 'ضغط دمي',
    mesureeLe: 'تم قياسه يوم',
    aucuneMesure: 'لا يوجد قياس',
    recevoir: 'استلام القياس من جهاز الضغط',
    capteurSimule: 'جهاز القياس محاكى في هذا النموذج.',
    saisirMain: 'أو أدخل القياس يدويًا',
    systolique: 'الانقباضي',
    diastolique: 'الانبساطي',
    enregistrer: 'حفظ',
    courbeTitre: 'آخر قياساتي',
    objectif: 'الهدف: أقل من 135/85',

    messagesTitre: 'رسائل طبيبي',
    lu: 'قرأت الرسالة',
    nouveau: 'جديد',
    nouveauMessage: 'رسالة جديدة من طبيبك',
    rappel: {
      bilan_retard: d => `تحليل الكلى متأخر (آخر تحليل: ${d}). يرجى إجراء تحليل دم وتحليل بول.`,
      bilan_bientot: d => `يجب إجراء تحليل الكلى القادم قبل ${d}.`,
      tension: d => `متوسط ضغط دمك (${d}) مرتفع جدًا. يرجى أخذ موعد مع طبيبك.`,
      message: d => d, // message libre écrit par le médecin
    },

    conseilsTitre: 'حماية كليتيّ كل يوم',
    conseils: [
      ['ملح أقل.', 'تجنّب إضافة الملح وقلّل من الأطعمة المصنّعة.'],
      ['اشرب الماء بانتظام.', 'خاصة عندما يكون الطقس حارًا.'],
      ['لا لمضادات الالتهاب دون استشارة طبية.', 'الإيبوبروفين والديكلوفيناك يُتعبان الكلى.'],
    ],

    consentTitre: 'قبل البدء',
    consentTexte: [
      'يحتفظ NéphroAlert بقياسات ضغط دمك ونتائج تحاليلك وأدويتك لمساعدة طبيبك على حماية كليتيك.',
      'لا يطّلع على هذه البيانات أحد غيرك وغير طبيبك. لا تُباع ولا تُشارك.',
      'يمكنك في أي وقت أن تطلب من طبيبك الاطلاع على ملفك أو حذف بياناتك.',
      'وفقًا للقانون الأساسي التونسي عدد 63 لسنة 2004 المتعلق بحماية المعطيات الشخصية.',
    ],
    consentCase: 'قرأت وأوافق',
    consentBouton: 'متابعة',
  },
};
