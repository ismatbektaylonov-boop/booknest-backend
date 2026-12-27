import { validateEnvironment } from './environment.js';

describe('environment configuration', () => {
  it('uses the development defaults and parses the port', () => {
    expect(validateEnvironment({})).toEqual({ NODE_ENV: 'development', PORT: 7005, CORS_ORIGIN: 'http://localhost:7006', MONGODB_URI: '' });
    expect(validateEnvironment({ PORT: '7100' }).PORT).toBe(7100);
  });
  it('rejects invalid settings without disclosing their values', () => {
    expect(() => validateEnvironment({ PORT: 'not-a-port' })).toThrow('PORT');
    expect(() => validateEnvironment({ MONGODB_URI: 'secret-invalid-uri' })).toThrow('MONGODB_URI');
    try { validateEnvironment({ MONGODB_URI: 'secret-invalid-uri' }); } catch (error) {
      expect(String(error)).not.toContain('secret-invalid-uri');
    }
  });
});
