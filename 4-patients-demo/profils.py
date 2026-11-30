# Génère les nouveaux profils de démonstration (fictifs) + le SQL d'insertion
import math, json, uuid
from datetime import date, timedelta, datetime

def dfg(cr_umol, age, sexe):  # CKD-EPI 2021
    scr = cr_umol / 88.4
    k, a = (0.7, -0.241) if sexe == 'F' else (0.9, -0.302)
    v = 142 * min(scr / k, 1) ** a * max(scr / k, 1) ** -1.200 * 0.9938 ** age
    return round(v * (1.012 if sexe == 'F' else 1))

C = dict(age=0.0267, homme=0.007, diabete=0.3034, hta=0.1289, dfg=-0.0696); B = 1.4047
def risque(age, sexe, diab, hta, d):
    z = B + C['age']*age + C['homme']*(sexe == 'H') + C['diabete']*diab + C['hta']*hta + C['dfg']*d
    return 1 / (1 + math.exp(-z))

# nom, sexe, âge, diabète, HTA, bilans [(date, créat µmol/L, RAC mg/g, HbA1c)], tension auto-mesure (sys, dia) ou None, prescriptions
P = [
 ("Youssef Ayari",   'H', 74, True,  True,  [("2025-10-14", 90, 35, 7.8), ("2026-10-20", 98, 48, 8.0)], (144, 87), ["Metformine 1000 mg", "Ramipril 5 mg"]),
 ("Riadh Mejri",     'H', 66, False, True,  [("2025-11-03", 80, 20, None), ("2026-11-10", 102, 26, None)], None, ["Amlodipine 10 mg"]),
 ("Sami Dridi",      'H', 62, True,  False, [("2026-01-12", 82, 210, 8.4), ("2026-09-28", 84, 320, 8.6)], None, ["Metformine 850 mg"]),
 ("Amel Sassi",      'F', 55, True,  True,  [("2026-08-05", 66, 18, 7.2)], (152, 94), ["Metformine 850 mg"]),
 ("Ines Ferchichi",  'F', 50, True,  False, [("2025-06-18", 62, 14, 7.0)], None, []),
 ("Tarek Bouslama",  'H', 81, False, True,  [("2025-12-02", 92, 12, None), ("2026-10-30", 95, 14, None)], (132, 78), ["Périndopril 4 mg"]),
 ("Rania Zouari",    'F', 41, True,  False, [("2026-09-15", 55, 8, 6.9)], None, []),
 ("Mouna Kefi",      'F', 48, False, True,  [("2026-07-22", 60, 9, None)], (124, 78), ["Amlodipine 5 mg"]),
 ("Hichem Jendoubi", 'H', 69, True,  True,  [("2025-11-25", 118, 95, 8.3), ("2026-05-20", 128, 130, 8.5), ("2026-11-05", 140, 150, 8.7)], (146, 88), ["Metformine 500 mg", "Diclofénac 50 mg"]),
 ("Olfa Belhadj",    'F', 58, True,  True,  [("2025-09-30", 72, 20, 7.1), ("2026-09-24", 74, 22, 7.3)], (128, 80), ["Losartan 50 mg"]),
 ("Nabil Khemiri",   'H', 45, False, True,  [("2026-06-10", 78, 10, None)], (138, 86), []),
 ("Sonia Gabsi",     'F', 70, True,  False, [("2025-10-08", 72, 25, 7.5), ("2026-10-15", 78, 28, 7.6)], None, ["Metformine 850 mg"]),
]
AINS = {"Diclofénac 50 mg", "Ibuprofène 400 mg"}

sql, resume = [], []
q = lambda s: "'" + s.replace("'", "''") + "'"
for i, (nom, sexe, age, diab, hta, bilans, tension, presc) in enumerate(P):
    pid = str(uuid.uuid5(uuid.NAMESPACE_URL, "nephroalert-demo/" + nom))
    sql.append(f"insert into patients (id, nom, age, sexe, diabete, hta) values ('{pid}', {q(nom)}, {age}, '{sexe}', {diab}, {hta});")
    for d, cr, rac, a1c in bilans:
        sql.append(f"insert into bilans_labo (patient_id, date_bilan, creatinine, dfg, rac, hba1c) values ('{pid}', '{d}', {cr}, {dfg(cr, age, sexe)}, {rac}, {a1c if a1c else 'null'});")
    if tension:
        for j in range(6):  # 6 auto-mesures, une tous les 2 jours, petite variation autour de la moyenne
            jour = datetime(2026, 11, 26, 8, 0) - timedelta(days=2*j)
            s, dd = tension[0] + (-3, 2, 4, -1, 1, -3)[j], tension[1] + (2, -1, 1, -2, 0, 0)[j]
            sql.append(f"insert into mesures_capteur (patient_id, date_mesure, systolique, diastolique) values ('{pid}', '{jour.isoformat()}+01', {s}, {dd});")
    for m in presc:
        sql.append(f"insert into prescriptions (patient_id, medicament, est_ains, date_prescription) values ('{pid}', {q(m)}, {m in AINS}, '2026-10-01');")
    der = bilans[-1]; d = dfg(der[1], age, sexe)
    r = risque(age, sexe, diab, hta, d) if d >= 60 else None
    resume.append((nom, sexe, age, ('D' if diab else '') + ('H' if hta else ''), [dfg(b[1], age, sexe) for b in bilans], der[2], None if r is None else round(r*100, 1)))

open('profils.sql', 'w').write("begin;\n" + "\n".join(sql) + "\ncommit;\n")
for r in resume: print(r)
print(len(sql), 'lignes SQL')
