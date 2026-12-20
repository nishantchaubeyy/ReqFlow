// Unit tests for the SSRF guard (TC-05, TC-06). Fully offline: no outgoing calls.
const { ipBlocklisted, checkUrlShape, assertSafeHost } = require('../src/services/urlGuard');

describe('ipBlocklisted', () => {
  test.each([
    ['127.0.0.1', true],
    ['127.9.9.9', true],
    ['10.1.2.3', true],
    ['172.16.0.1', true],
    ['172.31.255.255', true],
    ['192.168.4.4', true],
    ['169.254.169.254', true], // cloud metadata
    ['0.0.0.0', true],
    ['100.64.1.1', true],
    ['8.8.8.8', false],
    ['93.184.216.34', false],
  ])('ipv4 %s -> %s', (ip, expected) => {
    expect(ipBlocklisted(ip)).toBe(expected);
  });

  test.each([
    ['::1', true],
    ['fc00::1', true],
    ['fd12:3456::78', true],
    ['fe80::1', true],
    ['2606:4700:4700::1111', false],
  ])('ipv6 %s -> %s', (ip, expected) => {
    expect(ipBlocklisted(ip)).toBe(expected);
  });

  test('non-IP strings are blocked', () => {
    expect(ipBlocklisted('not-an-ip')).toBe(true);
  });
});

describe('checkUrlShape', () => {
  test('rejects non-http schemes (TC-05)', () => {
    expect(() => checkUrlShape('ftp://example.com')).toThrow(/http:\/\/ or https:\/\//);
    try {
      checkUrlShape('ftp://x');
    } catch (e) {
      expect(e.code).toBe('INVALID_URL');
    }
  });

  test('rejects malformed URLs', () => {
    try {
      checkUrlShape('not a url');
      throw new Error('should have thrown');
    } catch (e) {
      expect(e.code).toBe('INVALID_URL');
    }
  });

  test('rejects embedded credentials', () => {
    expect(() => checkUrlShape('http://user:pass@example.com')).toThrow(/credentials/);
  });

  test('accepts plain https URL', () => {
    const url = checkUrlShape('https://example.com/api?x=1');
    expect(url.hostname).toBe('example.com');
  });
});

describe('assertSafeHost (no network needed for literals and localhost)', () => {
  test('blocks loopback (TC-06)', async () => {
    await expect(assertSafeHost('127.0.0.1')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  test('blocks cloud metadata address (TC-06)', async () => {
    await expect(assertSafeHost('169.254.169.254')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  test('blocks localhost hostname', async () => {
    await expect(assertSafeHost('localhost')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  test('unresolvable host -> NETWORK_ERROR, no outgoing call', async () => {
    await expect(assertSafeHost('no-such-host.invalid')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });
});
