// Test de charge k6 du service d'analyse.
//
// Le service doit être lancé avec une IA simulée pour ne pas consommer le quota Gemini :
//   LLM_BACKEND=fake REQUIRE_AUTH=false RATE_LIMIT_PER_HOUR=0 uvicorn app.main:app --port 8000
//
// Lancer :  k6 run loadtest/k6-analyze-text.js
// Autre adresse :  k6 run -e BASE_URL=https://mon-service.example loadtest/k6-analyze-text.js
//
// Ce test mesure le service lui-même (réception, validation, garde-fous, sérialisation),
// pas la vitesse de Gemini.
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8000';
const TRANSCRIPT = open('../tests/data/reunion_exemple.txt');

export const options = {
  stages: [
    { duration: '20s', target: 20 }, // montée en charge
    { duration: '40s', target: 20 }, // palier
    { duration: '10s', target: 0 }, // descente
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'], // moins de 1 % d'erreurs
    http_req_duration: ['p(95)<500'], // 95 % des réponses en moins de 500 ms
  },
};

export default function () {
  const payload = JSON.stringify({ transcription: TRANSCRIPT, date_reunion: '2026-12-03' });
  const response = http.post(`${BASE_URL}/analyze/text`, payload, {
    headers: { 'Content-Type': 'application/json' },
  });

  check(response, {
    'statut 200': (r) => r.status === 200,
    'tâches extraites': (r) => r.json('analyse.taches').length === 3,
    'aucun élément rejeté': (r) => r.json('elements_rejetes') === 0,
  });

  sleep(0.2);
}
