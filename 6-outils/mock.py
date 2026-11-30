import json, uuid, runpy, sys
sys.argv=['x']
ns = runpy.run_path('profils.py')
P, dfg = ns['P'], ns['dfg']
pats, bil, mes, pre = [], [], [], []
from datetime import datetime, timedelta
for nom, sexe, age, diab, hta, bilans, tension, presc in P:
    pid = str(uuid.uuid5(uuid.NAMESPACE_URL, "nephroalert-demo/" + nom))
    pats.append(dict(id=pid, nom=nom, age=age, sexe=sexe, diabete=diab, hta=hta, user_id=None))
    for d, cr, rac, a1c in bilans:
        bil.append(dict(id=str(uuid.uuid4()), patient_id=pid, date_bilan=d, creatinine=cr, dfg=dfg(cr, age, sexe), rac=rac, hba1c=a1c))
    if tension:
        for j in range(6):
            mes.append(dict(id=str(uuid.uuid4()), patient_id=pid, date_mesure=(datetime(2026,11,26,8)-timedelta(days=2*j)).isoformat(), systolique=tension[0], diastolique=tension[1], glycemie=None))
    for m in presc:
        pre.append(dict(id=str(uuid.uuid4()), patient_id=pid, medicament=m, est_ains=m in ns['AINS'], date_prescription='2026-10-01'))
json.dump(dict(patients=sorted(pats,key=lambda p:p['nom']), bilans_labo=bil, mesures_capteur=mes, prescriptions=pre), open('/tmp/mock.json','w'))
