/**
 * Tests pour le middleware d'authentification
 */

const { generateToken, verifyToken, authenticate, authorize } = require('../middleware/auth');

describe('Auth Middleware', () => {
  const mockUser = {
    id: 'user-123',
    username: 'testuser',
    role: 'server',
    full_name: 'Test User'
  };

  describe('generateToken', () => {
    it('devrait générer un token JWT valide', () => {
      const token = generateToken(mockUser);
      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token.split('.')).toHaveLength(3); // Format JWT: header.payload.signature
    });

    it('devrait inclure les informations utilisateur dans le payload', () => {
      const token = generateToken(mockUser);
      const decoded = verifyToken(token);

      expect(decoded).toBeDefined();
      expect(decoded.id).toBe(mockUser.id);
      expect(decoded.username).toBe(mockUser.username);
      expect(decoded.role).toBe(mockUser.role);
    });
  });

  describe('verifyToken', () => {
    it('devrait vérifier un token valide', () => {
      const token = generateToken(mockUser);
      const decoded = verifyToken(token);

      expect(decoded).not.toBeNull();
      expect(decoded.id).toBe(mockUser.id);
    });

    it('devrait retourner null pour un token invalide', () => {
      const result = verifyToken('invalid-token');
      expect(result).toBeNull();
    });

    it('devrait retourner null pour un token vide', () => {
      const result = verifyToken('');
      expect(result).toBeNull();
    });
  });

  describe('authenticate middleware', () => {
    let mockReq, mockRes, mockNext;

    beforeEach(() => {
      mockReq = { headers: {} };
      mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      mockNext = jest.fn();
    });

    it('devrait rejeter sans header Authorization', () => {
      authenticate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          code: 'NO_TOKEN'
        })
      );
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('devrait rejeter avec un token invalide', () => {
      mockReq.headers.authorization = 'Bearer invalid-token';

      authenticate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          code: 'INVALID_TOKEN'
        })
      );
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('devrait accepter un token valide et ajouter user à req', () => {
      const token = generateToken(mockUser);
      mockReq.headers.authorization = `Bearer ${token}`;

      authenticate(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockReq.user).toBeDefined();
      expect(mockReq.user.id).toBe(mockUser.id);
    });
  });

  describe('authorize middleware', () => {
    let mockReq, mockRes, mockNext;

    beforeEach(() => {
      mockReq = { user: null };
      mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      mockNext = jest.fn();
    });

    it('devrait rejeter si user non authentifié', () => {
      const middleware = authorize('admin');
      middleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'NOT_AUTHENTICATED'
        })
      );
    });

    it('devrait autoriser un admin pour tout rôle', () => {
      mockReq.user = { id: '1', role: 'admin' };
      const middleware = authorize('server', 'kitchen');

      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it('devrait autoriser si le rôle correspond', () => {
      mockReq.user = { id: '1', role: 'server' };
      const middleware = authorize('server', 'kitchen');

      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it('devrait rejeter si le rôle ne correspond pas', () => {
      mockReq.user = { id: '1', role: 'stock_manager' };
      const middleware = authorize('server', 'kitchen');

      middleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'FORBIDDEN',
          required_roles: ['server', 'kitchen']
        })
      );
    });
  });
});
