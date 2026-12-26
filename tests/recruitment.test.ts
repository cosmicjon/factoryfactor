import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/initialState';
import { reducer } from '../src/game/reducer';
import { ROLE_MODELS } from '../src/game/content';
import { RECRUITMENT_CHANNELS } from '../src/game/candidates';

for (const role of [undefined, ...ROLE_MODELS.map(r => r.roleId)]) {
  for (const {channel, cost} of RECRUITMENT_CHANNELS) {
    const s = createInitialState();
    s.tutorialCompleted = true;
    s.reputation = 100;
    Reflect.deleteProperty(s, 'recruitment');
    Reflect.deleteProperty(s, 'hiredCandidateIds');
    const action = {type:'SEARCH_CANDIDATES', channel, role} as const;
    const next = reducer(s, action);
    assert.equal(next.recruitment.lastChannel, channel);
    assert.equal(next.cash,s.cash);
    assert.equal(next.closing?.cycles.recrutamento.cost??0,cost);
    assert.ok(next.candidates.every(c => !role || c.role === role));
    assert.equal(reducer(next, action).cash, next.cash);
    if (role === 'gestorRH' && channel === 'recepcao') {
      const candidateId = next.candidates[0].id;
      assert.ok(reducer(next, {type:'HIRE', candidateId}).hiredCandidateIds.includes(candidateId));
    }
  }
}
console.log('24 buscas concluídas');
