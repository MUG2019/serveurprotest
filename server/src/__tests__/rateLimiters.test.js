/**
 * Tests pour les rate limiters
 */

const { generalLimiter, loginLimiter, sensitiveLimiter } = require('../config/rateLimiters');

describe('Rate Limiters', () => {
  describe('Configuration', () => {
    it('devrait exporter generalLimiter', () => {
      expect(generalLimiter).toBeDefined();
      expect(typeof generalLimiter).toBe('function');
    });

    it('devrait exporter loginLimiter', () => {
      expect(loginLimiter).toBeDefined();
      expect(typeof loginLimiter).toBe('function');
    });

    it('devrait exporter sensitiveLimiter', () => {
      expect(sensitiveLimiter).toBeDefined();
      expect(typeof sensitiveLimiter).toBe('function');
    });
  });

  describe('Middleware behavior', () => {
    let mockReq, mockRes, mockNext;

    beforeEach(() => {
      mockReq = {
        ip: '127.0.0.1',
        headers: {},
        path: '/test'
      };
      mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
        setHeader: jest.fn()
      };
      mockNext = jest.fn();
    });

    it('generalLimiter devrait être un middleware valide', async () => {
      // Le rate limiter est un middleware Express, il devrait appeler next()
      // ou retourner une réponse 429
      expect(generalLimiter.length).toBeGreaterThanOrEqual(2); // Minimum (req, res) ou (req, res, next)
    });
  });
});
