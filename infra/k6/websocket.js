// Charge WebSocket (§19.1) : 1 000 connexions simultanées. Chaque VU obtient un ticket à usage unique.
import http from 'k6/http';
import ws from 'k6/ws';
import { check } from 'k6';

export const options = { vus: 1000, duration: '2m' };

export default function () {
  const BASE = __ENV.BASE || 'http://localhost:8080';
  const WS = __ENV.WS || 'ws://localhost:8080/ws/';
  const t = http.post(`${BASE}/api/v1/realtime/ticket/`, null, { headers: { Authorization: `Bearer ${__ENV.TOKEN}` } });
  const ticket = t.json('ticket');
  const res = ws.connect(`${WS}?ticket=${ticket}`, {}, (socket) => {
    socket.on('open', () => socket.send(JSON.stringify({ type: 'subscribe', data: { channel_id: __ENV.CHANNEL } })));
    socket.setTimeout(() => socket.close(), 60000);
  });
  check(res, { 'connexion 101': (r) => r && r.status === 101 });
}
