// k6 load test for the P-088 public catalog API (read-only traffic only).
//
// Hits only public GET endpoints: catalog list, catalog filters, one random
// vehicle detail and (occasionally) /health. It never calls POST endpoints,
// chat, auth or leads, so it cannot create data or spend LLM quota.
//
// Run (from the repository root, ideally from another machine such as the CI
// runner so the app host is not measured under its own load):
//
//   docker run --rm -v "$PWD/deploy/aws/loadtest:/scripts:ro" -v /tmp/k6out:/out \
//     -e BASE_URL=https://<API_DOMAIN> -e MODE=browse \
//     grafana/k6:0.54.0 run /scripts/catalog-browse.js
//
// MODE=browse (default): 50 -> 100 concurrent visitors with 1-3 s think time.
// MODE=stress: 100 VUs, no think time, maximum throughput.
// The JSON summary is written to /out/summary.json (requires the /out mount).

import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { textSummary } from 'https://jslib.k6.io/k6-summary/0.0.4/index.js';

const BASE = __ENV.BASE_URL || 'https://example.sslip.io';
const MODE = __ENV.MODE || 'browse';

const LIST_URL = `${BASE}/api/v1/catalog/vehicles?page=1&page_size=100&include_inactive=true`;

export const options = {
  scenarios:
    MODE === 'stress'
      ? {
          stress: {
            executor: 'ramping-vus',
            stages: [
              { duration: '30s', target: 100 },
              { duration: '2m', target: 100 },
              { duration: '15s', target: 0 },
            ],
          },
        }
      : {
          browse: {
            executor: 'ramping-vus',
            startVUs: 0,
            stages: [
              { duration: '1m', target: 50 },
              { duration: '4m', target: 50 },
              { duration: '1m', target: 100 },
              { duration: '4m', target: 100 },
              { duration: '30s', target: 0 },
            ],
            gracefulRampDown: '20s',
          },
        },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{name:catalog_list}': ['p(95)<1000'],
    'http_req_duration{name:vehicle_detail}': ['p(95)<1000'],
    'http_req_duration{name:catalog_filters}': ['p(95)<1000'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

export function setup() {
  const res = http.get(LIST_URL);
  if (res.status !== 200) {
    throw new Error(`setup: ${LIST_URL} returned status ${res.status}`);
  }
  let body;
  try {
    body = res.json();
  } catch (e) {
    throw new Error(`setup: ${LIST_URL} did not return JSON`);
  }
  const ids = (body.items || []).map((item) => item.id);
  if (ids.length === 0) {
    throw new Error(`setup: ${LIST_URL} returned no vehicle ids`);
  }
  return { ids };
}

export default function (data) {
  group('visitor step', function () {
    const listRes = http.get(LIST_URL, { tags: { name: 'catalog_list' } });
    check(listRes, { 'catalog_list is 200': (r) => r.status === 200 });

    const filtersRes = http.get(`${BASE}/api/v1/catalog/filters`, {
      tags: { name: 'catalog_filters' },
    });
    check(filtersRes, { 'catalog_filters is 200': (r) => r.status === 200 });

    const randomId = data.ids[Math.floor(Math.random() * data.ids.length)];
    const detailRes = http.get(`${BASE}/api/v1/catalog/vehicles/${randomId}`, {
      tags: { name: 'vehicle_detail' },
    });
    check(detailRes, { 'vehicle_detail is 200': (r) => r.status === 200 });

    if (Math.random() < 0.1) {
      const healthRes = http.get(`${BASE}/health`, { tags: { name: 'health' } });
      check(healthRes, { 'health is 200': (r) => r.status === 200 });
    }
  });

  if (MODE === 'browse') {
    sleep(1 + Math.random() * 2);
  }
}

export function handleSummary(data) {
  return {
    stdout: textSummary(data, { indent: ' ', enableColors: false }),
    '/out/summary.json': JSON.stringify(data),
  };
}
