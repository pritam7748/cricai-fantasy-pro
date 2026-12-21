/**
 * Cricket live data provider adapter placeholder.
 *
 * Out of the box, CricLive runs with the low-latency WebSocket
 * MatchEngine simulator (`PROVIDER_MODE=simulator`).
 *
 * To connect real-world live cricket data later (e.g., CricketData.org / CricAPI),
 * set `PROVIDER_MODE=live` and `CRICKET_API_KEY=...` in `.env`, then fetch from the
 * server on a smart cached interval and broadcast updates over Socket.IO via `match:update`.
 */

export const getProviderMode = () => process.env.PROVIDER_MODE || 'simulator';
