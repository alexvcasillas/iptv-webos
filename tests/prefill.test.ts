import { describe, expect, it } from 'vitest';
import { prefillFrom } from '../scripts/prefill';

const file = JSON.stringify({ server: 's', username: 'u', password: 'p', tvHost: '10.0.0.2' });

describe('build-time prefill', () => {
  it('is off unless IPTV_PREFILL=1', () => {
    expect(prefillFrom({}, () => file)).toBeNull();
    expect(prefillFrom({ IPTV_PREFILL: '0' }, () => file)).toBeNull();
  });
  it('takes only the login fields when enabled', () => {
    expect(prefillFrom({ IPTV_PREFILL: '1' }, () => file)).toEqual({ server: 's', username: 'u', password: 'p' });
  });
  it('is null when enabled but there is no local config', () => {
    expect(prefillFrom({ IPTV_PREFILL: '1' }, () => null)).toBeNull();
  });
});
