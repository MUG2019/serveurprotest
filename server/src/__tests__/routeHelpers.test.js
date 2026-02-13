/**
 * Tests pour les utilitaires de routes
 */

const { asyncHandler, sendSuccess, sendError, notFoundCheck } = require('../utils/routeHelpers');

describe('Route Helpers', () => {
  describe('sendSuccess', () => {
    let mockRes;

    beforeEach(() => {
      mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
    });

    it('devrait envoyer une réponse de succès avec status 200 par défaut', () => {
      const data = { id: 1, name: 'Test' };
      sendSuccess(mockRes, data);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: data
      });
    });

    it('devrait permettre un status personnalisé', () => {
      sendSuccess(mockRes, { created: true }, 201);

      expect(mockRes.status).toHaveBeenCalledWith(201);
    });
  });

  describe('sendError', () => {
    let mockRes;

    beforeEach(() => {
      mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
    });

    it('devrait envoyer une erreur avec status 500 par défaut', () => {
      sendError(mockRes, 'Erreur interne');

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        error: 'Erreur interne'
      });
    });

    it('devrait permettre un status personnalisé', () => {
      sendError(mockRes, 'Non trouvé', 404);

      expect(mockRes.status).toHaveBeenCalledWith(404);
    });

    it('devrait inclure les données supplémentaires', () => {
      sendError(mockRes, 'Erreur validation', 400, { fields: ['email'] });

      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        error: 'Erreur validation',
        fields: ['email']
      });
    });
  });

  describe('notFoundCheck', () => {
    let mockRes;

    beforeEach(() => {
      mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
    });

    it('devrait retourner true si data existe', () => {
      const check = notFoundCheck('Table');
      const result = check({ id: 1 }, mockRes);

      expect(result).toBe(true);
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it('devrait retourner false et envoyer 404 si data est null', () => {
      const check = notFoundCheck('Table');
      const result = check(null, mockRes);

      expect(result).toBe(false);
      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        error: 'Table introuvable'
      });
    });

    it('devrait retourner false et envoyer 404 si data est undefined', () => {
      const check = notFoundCheck('Commande');
      const result = check(undefined, mockRes);

      expect(result).toBe(false);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Commande introuvable'
        })
      );
    });
  });

  describe('asyncHandler', () => {
    it('devrait exécuter une fonction async réussie', async () => {
      const handler = asyncHandler(async (req, res) => {
        res.json({ success: true });
      });

      const mockReq = {};
      const mockRes = { json: jest.fn() };
      const mockNext = jest.fn();

      await handler(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({ success: true });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('devrait passer les erreurs à next', async () => {
      const error = new Error('Test error');
      const handler = asyncHandler(async () => {
        throw error;
      });

      const mockReq = {};
      const mockRes = {};
      const mockNext = jest.fn();

      await handler(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });
});
