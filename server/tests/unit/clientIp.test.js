import { describe, expect, it } from 'vitest';
import { clientIp } from '../../src/lib/clientIp.js';

const req = (forwarded) => ({ socket: { remoteAddress: '10.0.0.1' }, headers: forwarded ? { 'x-forwarded-for': forwarded } : {} });

describe('the address a connection is counted against', () => {
  it('ignores the forwarded header unless a proxy is trusted', () => {
    expect(clientIp(req('6.6.6.6'), 0)).toBe('10.0.0.1');
  });

  it('takes the entry the trusted proxy added, not one the client wrote', () => {
    expect(clientIp(req('6.6.6.6, 203.0.113.7'), 1)).toBe('203.0.113.7');
  });

  it('copes with a missing or short header', () => {
    expect(clientIp(req(), 1)).toBe('10.0.0.1');
    expect(clientIp(req('203.0.113.7'), 2)).toBe('203.0.113.7');
  });
});
