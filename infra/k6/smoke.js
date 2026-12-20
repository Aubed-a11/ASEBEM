// Fumée rapide exécutée en CI après le démarrage de la pile.
// Les réponses 401 (identifiants refusés) et 429 (limite de débit) sont des comportements attendus.
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = { vus: 5, duration: '20s', thresholds: { http_req_failed: ['rate<0.05'], http_req_duration: ['p(95)<800'] } };

http.setResponseCallback(http.expectedStatuses(200, 401, 429));

export default function () {
  const BASE = __ENV.BASE || 'http://localhost:8080';
  check(http.get(`${BASE}/api/v1/charter/current/`), { 'charte disponible': (r) => r.status === 200 });
  check(http.post(`${BASE}/api/v1/auth/login/`, JSON.stringify({ matricule: 'ASEBEM-2099-9999', password: 'x' }), { headers: { 'Content-Type': 'application/json' } }),
    { 'erreur générique ou limite de débit': (r) => r.status === 401 || r.status === 429 });
  sleep(1);
}
