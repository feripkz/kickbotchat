import test from 'node:test';
import assert from 'node:assert/strict';
import { findRewardMapping, normalizeRewardRedemption } from '../src/reward-sounds.js';

test('normaliza canjes con identificador y título', () => {
  assert.deepEqual(normalizeRewardRedemption({
    reward: { id: 42, title: 'Alerta épica' },
    redemption_id: 'redeem-1',
  }), {
    id: '42',
    title: 'Alerta épica',
    redemptionId: 'redeem-1',
    raw: {
      reward: { id: 42, title: 'Alerta épica' },
      redemption_id: 'redeem-1',
    },
  });
});

test('prioriza el identificador antes que el título', () => {
  const mappings = [
    { rewardId: '99', rewardTitle: 'Otra', audioId: 'audio-99' },
    { rewardId: '42', rewardTitle: 'Alerta épica', audioId: 'audio-42' },
  ];
  assert.equal(findRewardMapping(mappings, { id: '42', title: 'Otra' })?.audioId, 'audio-42');
});

test('usa el título sin distinguir mayúsculas cuando falta el identificador', () => {
  const mappings = [
    { rewardId: '42', rewardTitle: 'Alerta épica', audioId: 'audio-42' },
  ];
  assert.equal(findRewardMapping(mappings, { id: '', title: 'ALERTA ÉPICA' })?.audioId, 'audio-42');
});

test('rechaza eventos sin recompensa reconocible', () => {
  assert.equal(normalizeRewardRedemption({ message: 'evento desconocido' }), null);
});
