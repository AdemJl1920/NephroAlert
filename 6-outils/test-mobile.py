import json, uuid, sys, asyncio, time
from playwright.sync_api import sync_playwright

REF = 'VOTRE_REF_SUPABASE'  # identifiant du projet, dans l'URL Supabase
data = json.load(open('/tmp/mock.json'))
UID = '11111111-1111-1111-1111-111111111111'
store = {**data, 'medecins': [{'user_id': UID}], 'alertes': [], 'rappels': [], 'consentements': [], 'demandes_donnees': []}
role = sys.argv[1] if len(sys.argv) > 1 else 'medecin'
if role == 'patient':
    store['medecins'] = []
    store['patients'] = [dict(store['patients'][0], user_id=UID)]
    store['consentements'] = [{'id': 'c1', 'patient_id': store['patients'][0]['id'], 'version': '1.0'}]

def route(r):
    req = r.request
    table = req.url.split('/rest/v1/')[1].split('?')[0]
    if req.method == 'GET':
        return r.fulfill(status=200, content_type='application/json', body=json.dumps(store.get(table, [])))
    if req.method == 'POST':
        rows = json.loads(req.post_data); rows = rows if isinstance(rows, list) else [rows]
        for x in rows:
            x.setdefault('id', str(uuid.uuid4())); x.setdefault('statut', 'en_attente')
            x.setdefault('created_at', '2026-11-28T08:00:00Z'); x.setdefault('envoye_le', '2026-11-28T08:00:00Z')
        store.setdefault(table, []).extend(rows)
        return r.fulfill(status=201, body='')
    return r.fulfill(status=204, body='')

session = {'access_token': 'x', 'refresh_token': 'y', 'token_type': 'bearer', 'expires_in': 3600,
           'expires_at': int(time.time()) + 3600, 'user': {'id': UID, 'aud': 'authenticated', 'role': 'authenticated', 'email': 'demo@x.tn'}}
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 375, 'height': 760}, device_scale_factor=2, is_mobile=True, has_touch=True)
    ctx.add_init_script(f"localStorage.setItem('sb-{REF}-auth-token', {json.dumps(json.dumps(session))});")
    page = ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.route('**/rest/v1/**', route)
    page.route('**/realtime/**', lambda r: r.abort())
    page.goto('http://localhost:4173/')
    out = '/home/claude/test-mobile/'
    if role == 'patient':
        page.wait_for_timeout(2500); page.screenshot(path=out + 'patient.png', full_page=True)
        page.click('text=عربي'); page.wait_for_timeout(500); page.screenshot(path=out + 'patient-ar.png', full_page=True)
    else:
        page.wait_for_selector('h1:has-text("Tableau de bord")'); page.wait_for_timeout(1500)
        page.screenshot(path=out + '1-tableau.png', full_page=True)
        page.click('.burger'); page.wait_for_timeout(400); page.screenshot(path=out + '2-menu.png')
        page.click('nav >> text=Patients à risque'); page.wait_for_timeout(500); page.screenshot(path=out + '3-liste.png', full_page=True)
        page.click('.ligne >> nth=0'); page.wait_for_timeout(800); page.screenshot(path=out + '4-fiche.png', full_page=True)
        for v, f in [('Journal des décisions', '5-journal'), ('Rappels aux patients', '6-rappels'), ('Import du laboratoire', '7-import'), ('Évaluation du modèle', '8-eval'), ('Règles cliniques', '9-regles'), ('Cohorte Tawam', '10-cohorte')]:
            page.click('.burger'); page.wait_for_timeout(300); page.click(f'nav >> text={v}'); page.wait_for_timeout(600)
            page.screenshot(path=out + f + '.png', full_page=True)
        w = page.evaluate('document.documentElement.scrollWidth')
        print('scrollWidth', w)
    print('errors', errs)
    b.close()
