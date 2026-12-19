// Test de charge (§19.1) : temps de réponse API sous 300 ms au 95e centile.
// k6 run -e BASE=http://localhost:8080 -e TOKEN=... infra/k6/load.js
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  scenarios: {
    lecture: { executor: 'ramping-vus', startVUs: 0, stages: [{ duration: '30s', target: 50 }, { duration: '1m', target: 200 }, { duration: '30s', target: 0 }] },
  },
  thresholds: {
    http_req_duration: ['p(95)<300'],
    http_req_failed: ['rate<0.01'],
  },
};

const BASE = __ENV.BASE || 'http://localhost:8080';
const headers = { Authorization: `Bearer ${__ENV.TOKEN || ''}`, 'Content-Type': 'application/json' };

export default function () {
  const r1 = http.get(`${BASE}/api/v1/charter/current/`);
  check(r1, { 'charte 200': (r) => r.status === 200 });
  if (__ENV.TOKEN) {
    const r2 = http.get(`${BASE}/api/v1/channels/`, { headers });
    check(r2, { 'canaux 200': (r) => r.status === 200 });
  }
  sleep(1);
}
