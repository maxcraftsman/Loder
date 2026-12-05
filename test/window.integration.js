const WebSocket = require('ws');
const base = process.env.GAME_WS || 'ws://127.0.0.1:3000/ws';

function connect(url) {
  const ws = new WebSocket(url), queue = [], waiters = [];
  ws.on('message', raw => {
    const value = JSON.parse(raw);
    const i = waiters.findIndex(w => w.type === value.type);
    if (i >= 0) waiters.splice(i, 1)[0].resolve(value);
    else queue.push(value);
  });
  return {
    ws,
    opened: new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); }),
    next(type, timeout = 3000) {
      const i = queue.findIndex(value => value.type === type);
      if (i >= 0) return Promise.resolve(queue.splice(i, 1)[0]);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`timeout: ${type}`)), timeout);
        waiters.push({ type, resolve: value => { clearTimeout(timer); resolve(value); } });
      });
    }
  };
}

(async () => {
  const a = connect(`${base}?mode=coop`);
  await a.opened;
  const wa = await a.next('welcome');
  const b = connect(`${base}?mode=coop&room=${wa.room}`);
  await b.opened;
  await b.next('welcome');

  let state;
  for (let i = 0; i < 7; i++) {
    a.ws.send(JSON.stringify({ type: 'input', input: { yaw: 0, right: true } }));
    b.ws.send(JSON.stringify({ type: 'input', input: { yaw: 0 } }));
    state = await a.next('state');
  }
  for (let i = 0; i < 100; i++) {
    a.ws.send(JSON.stringify({ type: 'input', input: { yaw: 0, up: true, run: true } }));
    b.ws.send(JSON.stringify({ type: 'input', input: { yaw: 0 } }));
    state = await a.next('state');
    const player = state.state.players.find(value => value.id === wa.id);
    if (Math.hypot(player.x - 13, player.z - 6) <= 2.1) break;
  }

  let player = state.state.players.find(value => value.id === wa.id);
  if (Math.hypot(player.x - 13, player.z - 6) > 2.25) {
    throw new Error(`player failed to reach north window: ${player.x},${player.z}`);
  }

  a.ws.send(JSON.stringify({ type: 'input', input: { yaw: 0, interact: true, aimWindow: 'north' } }));
  state = await a.next('state');
  if (state.state.windows.find(value => value.id === 'north').open !== true) {
    throw new Error('north window did not open');
  }

  a.ws.send(JSON.stringify({ type: 'input', input: { yaw: 0, interact: false } }));
  await a.next('state');
  a.ws.send(JSON.stringify({ type: 'input', input: { yaw: 0, interact: true, aimWindow: 'north' } }));
  state = await a.next('state');
  if (state.state.windows.find(value => value.id === 'north').open !== false) {
    throw new Error('north window did not close');
  }

  a.ws.close();
  b.ws.close();
  console.log('network window open/close OK');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
