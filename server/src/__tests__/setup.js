/**
 * Configuration des tests Jest
 */

// Augmenter le timeout pour les tests d'intégration
jest.setTimeout(10000);

// Variables d'environnement pour les tests
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-key-for-testing';
process.env.JWT_EXPIRES_IN = '1h';
process.env.DB_PATH = ':memory:'; // Base de données SQLite en mémoire pour les tests

// Supprimer les logs pendant les tests (optionnel)
if (process.env.SILENT_TESTS === 'true') {
  global.console = {
    ...console,
    log: jest.fn(),
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  };
}
