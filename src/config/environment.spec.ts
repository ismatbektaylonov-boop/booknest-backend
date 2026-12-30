import { randomBytes } from 'node:crypto';
import { validateEnvironment } from './environment.js';

describe('environment configuration', () => {
  it('uses the development defaults and parses the port', () => {
    expect(validateEnvironment({})).toMatchObject({
      NODE_ENV: 'development',
      PORT: 7005,
      CORS_ORIGIN: 'http://localhost:7006',
      MAX_STAY_NIGHTS: 30,
      BOOKING_HOLD_MINUTES: 15,
      MONGODB_URI: '',
    });
    expect(validateEnvironment({ PORT: '7100' }).PORT).toBe(7100);
  });
  it('validates the maximum stay configuration', () => {
    expect(validateEnvironment({ MAX_STAY_NIGHTS: '45' }).MAX_STAY_NIGHTS).toBe(
      45,
    );
    expect(() => validateEnvironment({ MAX_STAY_NIGHTS: '0' })).toThrow(
      'MAX_STAY_NIGHTS',
    );
    expect(() => validateEnvironment({ MAX_STAY_NIGHTS: '366' })).toThrow(
      'MAX_STAY_NIGHTS',
    );
  });
  it('validates the booking hold duration', () => {
    expect(
      validateEnvironment({ BOOKING_HOLD_MINUTES: '20' }).BOOKING_HOLD_MINUTES,
    ).toBe(20);
    expect(() => validateEnvironment({ BOOKING_HOLD_MINUTES: '61' })).toThrow(
      'BOOKING_HOLD_MINUTES',
    );
    expect(() => validateEnvironment({ BOOKING_HOLD_MINUTES: '0' })).toThrow(
      'BOOKING_HOLD_MINUTES',
    );
  });
  it('rejects invalid settings without disclosing their values', () => {
    expect(() => validateEnvironment({ PORT: 'not-a-port' })).toThrow('PORT');
    expect(() =>
      validateEnvironment({ MONGODB_URI: 'secret-invalid-uri' }),
    ).toThrow('MONGODB_URI');
    try {
      validateEnvironment({ MONGODB_URI: 'secret-invalid-uri' });
    } catch (error) {
      expect(String(error)).not.toContain('secret-invalid-uri');
    }
  });
  it('requires distinct strong secrets when authentication is configured', () => {
    const secret = randomBytes(32).toString('base64');
    expect(() =>
      validateEnvironment({ MONGODB_URI: 'mongodb://localhost' }),
    ).toThrow('JWT_ACCESS_SECRET');
    expect(() =>
      validateEnvironment({
        JWT_ACCESS_SECRET: secret,
        JWT_REFRESH_SECRET: secret,
      }),
    ).toThrow('JWT_REFRESH_SECRET');
    expect(() =>
      validateEnvironment({
        JWT_ACCESS_SECRET: 'short',
        JWT_REFRESH_SECRET: secret,
      }),
    ).toThrow('JWT_ACCESS_SECRET');
    expect(
      validateEnvironment({
        JWT_ACCESS_SECRET: secret,
        JWT_REFRESH_SECRET: randomBytes(32).toString('base64'),
      }),
    ).toMatchObject({
      JWT_ACCESS_EXPIRES_IN: '15m',
      JWT_REFRESH_EXPIRES_IN: '7d',
    });
  });
});
