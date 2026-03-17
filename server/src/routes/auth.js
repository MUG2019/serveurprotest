/**
 * Routes d'authentification
 * @swagger
 * tags:
 *   name: Auth
 *   description: Authentification et gestion de session
 */

const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const {
  setRefreshTokenCookie,
  setCsrfTokenCookie,
  clearAuthCookies,
  getRefreshTokenFromCookie
} = require('../utils/cookieHelper');

module.exports = function(db, { generateToken, generateTokenPair, authenticate, authenticateRefresh, revokeToken, loginLimiter }) {

  /**
   * @swagger
   * /api/auth/login:
   *   post:
   *     summary: Connexion utilisateur
   *     tags: [Auth]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/LoginRequest'
   *     responses:
   *       200:
   *         description: Connexion réussie
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/LoginResponse'
   *       401:
   *         description: Identifiants invalides
   *       429:
   *         description: Trop de tentatives (rate limit)
   */
  router.post('/login', loginLimiter, async (req, res) => {
    try {
      const { username, password } = req.body;

      const user = db.getUserByUsername(username);
      if (!user) {
        return res.status(401).json({ success: false, error: 'Identifiants invalides' });
      }

      const isValid = await bcrypt.compare(password, user.password_hash);
      if (!isValid) {
        return res.status(401).json({ success: false, error: 'Identifiants invalides' });
      }

      if (!user.is_active) {
        return res.status(403).json({ success: false, error: 'Compte désactivé' });
      }

      // Mettre à jour last_login
      db.updateLastLogin(user.id);

      // Ne pas retourner le hash du mot de passe
      const { password_hash, ...userData } = user;

      // Générer la paire de tokens (access + refresh)
      const tokens = generateTokenPair ? generateTokenPair(userData) : {
        accessToken: generateToken(userData),
        refreshToken: null,
        expiresIn: process.env.JWT_EXPIRES_IN || '24h'
      };

      // Définir le refresh token dans un cookie httpOnly (plus sécurisé)
      if (tokens.refreshToken) {
        setRefreshTokenCookie(res, tokens.refreshToken);
      }

      // Générer un token CSRF pour les requêtes futures
      const csrfToken = setCsrfTokenCookie(res);

      // Audit log
      try {
        db.createAuditLog({
          user_id: userData.id,
          action: 'login',
          entity_type: 'user',
          entity_id: userData.id,
          new_value: { username: userData.username, role: userData.role },
          ip_address: req.ip
        });
      } catch (e) { /* ignore audit errors */ }

      res.json({
        success: true,
        data: {
          user: userData,
          token: tokens.accessToken, // Maintenir la compatibilité
          accessToken: tokens.accessToken,
          expiresIn: tokens.expiresIn,
          csrfToken // Le client doit envoyer ce token dans le header X-CSRF-Token
        }
      });
    } catch (error) {
      console.error('Erreur lors de l\'authentification:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  /**
   * @swagger
   * /api/auth/verify:
   *   get:
   *     summary: Vérifier la validité du token
   *     tags: [Auth]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Token valide
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 success:
   *                   type: boolean
   *                 data:
   *                   type: object
   *                   properties:
   *                     user:
   *                       $ref: '#/components/schemas/User'
   *                     valid:
   *                       type: boolean
   *       401:
   *         description: Token invalide ou expiré
   */
  router.get('/verify', authenticate, (req, res) => {
    res.json({
      success: true,
      data: {
        user: req.user,
        valid: true
      }
    });
  });

  /**
   * @swagger
   * /api/auth/refresh:
   *   post:
   *     summary: Rafraîchir le token JWT
   *     tags: [Auth]
   *     description: |
   *       Peut utiliser soit le cookie httpOnly (recommandé),
   *       soit le body { refreshToken } pour compatibilité mobile
   *     requestBody:
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             properties:
   *               refreshToken:
   *                 type: string
   *                 description: Refresh token (optionnel si cookie présent)
   *     responses:
   *       200:
   *         description: Nouveau token généré
   *       401:
   *         description: Token invalide ou utilisateur désactivé
   */
  router.post('/refresh', (req, res) => {
    try {
      // Essayer d'obtenir le refresh token depuis le cookie d'abord, puis du body
      const refreshToken = getRefreshTokenFromCookie(req) || req.body.refreshToken;

      if (!refreshToken) {
        return res.status(401).json({
          success: false,
          error: 'Refresh token requis',
          code: 'NO_REFRESH_TOKEN'
        });
      }

      // Vérifier le refresh token avec la fonction dédiée
      const { verifyToken } = require('../middleware/auth');
      const decoded = verifyToken(refreshToken);

      if (!decoded) {
        clearAuthCookies(res);
        return res.status(401).json({
          success: false,
          error: 'Refresh token invalide ou expiré',
          code: 'INVALID_REFRESH_TOKEN'
        });
      }

      if (decoded.type !== 'refresh') {
        return res.status(401).json({
          success: false,
          error: 'Token fourni n\'est pas un refresh token',
          code: 'WRONG_TOKEN_TYPE'
        });
      }

      // Récupérer l'utilisateur frais de la DB
      const user = db.getUserById(decoded.id);

      if (!user || !user.is_active) {
        clearAuthCookies(res);
        return res.status(401).json({
          success: false,
          error: 'Utilisateur invalide ou désactivé',
          code: 'USER_INVALID'
        });
      }

      const { password_hash, ...userData } = user;

      // Générer une nouvelle paire de tokens
      const tokens = generateTokenPair ? generateTokenPair(userData) : {
        accessToken: generateToken(userData),
        refreshToken: null,
        expiresIn: process.env.JWT_EXPIRES_IN || '24h'
      };

      // Rotation du refresh token (sécurité renforcée)
      if (tokens.refreshToken) {
        // Révoquer l'ancien refresh token
        if (revokeToken) {
          revokeToken(refreshToken, { reason: 'token_rotation' });
        }
        setRefreshTokenCookie(res, tokens.refreshToken);
      }

      // Nouveau token CSRF
      const csrfToken = setCsrfTokenCookie(res);

      res.json({
        success: true,
        data: {
          user: userData,
          token: tokens.accessToken,
          accessToken: tokens.accessToken,
          expiresIn: tokens.expiresIn,
          csrfToken
        }
      });
    } catch (error) {
      console.error('Erreur lors du refresh token:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  /**
   * @swagger
   * /api/auth/logout:
   *   post:
   *     summary: Déconnexion
   *     tags: [Auth]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Déconnexion réussie
   */
  router.post('/logout', authenticate, (req, res) => {
    try {
      // Révoquer le token actuel
      if (revokeToken && req.token) {
        revokeToken(req.token, { reason: 'logout', revokedBy: req.user.id });
      }

      // Révoquer le refresh token du cookie
      const refreshToken = getRefreshTokenFromCookie(req);
      if (revokeToken && refreshToken) {
        revokeToken(refreshToken, { reason: 'logout', revokedBy: req.user.id });
      }

      // Supprimer les cookies
      clearAuthCookies(res);

      // Audit log
      try {
        db.createAuditLog({
          user_id: req.user.id,
          action: 'logout',
          entity_type: 'user',
          entity_id: req.user.id,
          ip_address: req.ip
        });
      } catch (e) { /* ignore audit errors */ }

      res.json({
        success: true,
        message: 'Déconnexion réussie'
      });
    } catch (error) {
      console.error('Erreur lors de la déconnexion:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  /**
   * @swagger
   * /api/auth/me:
   *   get:
   *     summary: Récupérer son propre profil
   *     tags: [Auth]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Profil utilisateur
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 success:
   *                   type: boolean
   *                 data:
   *                   $ref: '#/components/schemas/User'
   *       401:
   *         description: Non authentifié
   */
  router.get('/me', authenticate, (req, res) => {
    try {
      const user = db.getUserById(req.user.id);

      if (!user) {
        return res.status(404).json({ success: false, error: 'Utilisateur non trouvé' });
      }

      const { password_hash, ...userData } = user;
      res.json({ success: true, data: userData });
    } catch (error) {
      console.error('Erreur lors de la récupération du profil:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  /**
   * @swagger
   * /api/auth/profile:
   *   patch:
   *     summary: Modifier son propre profil
   *     tags: [Auth]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             properties:
   *               full_name:
   *                 type: string
   *               email:
   *                 type: string
   *               phone:
   *                 type: string
   *     responses:
   *       200:
   *         description: Profil mis à jour
   *       400:
   *         description: Données invalides
   *       401:
   *         description: Non authentifié
   */
  router.patch('/profile', authenticate, (req, res) => {
    try {
      const { username, full_name, email, phone } = req.body;
      const allowedUpdates = {};

      // Validation du username
      if (username !== undefined) {
        if (typeof username !== 'string' || username.trim().length < 3) {
          return res.status(400).json({ success: false, error: 'Le nom d\'utilisateur doit contenir au moins 3 caractères' });
        }

        // Vérifier si le username est déjà pris par un autre utilisateur
        if (username !== req.user.username) {
          const existingUser = db.getUserByUsername(username.trim());
          if (existingUser && existingUser.id !== req.user.id) {
            return res.status(400).json({ success: false, error: 'Ce nom d\'utilisateur est déjà pris' });
          }
        }

        allowedUpdates.username = username.trim();
      }

      // Valider et filtrer les champs autorisés
      if (full_name !== undefined) {
        if (typeof full_name !== 'string' || full_name.trim().length < 2) {
          return res.status(400).json({ success: false, error: 'Le nom complet doit contenir au moins 2 caractères' });
        }
        allowedUpdates.full_name = full_name.trim();
      }

      if (email !== undefined) {
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return res.status(400).json({ success: false, error: 'Email invalide' });
        }
        allowedUpdates.email = email || null;
      }

      if (phone !== undefined) {
        allowedUpdates.phone = phone || null;
      }

      if (Object.keys(allowedUpdates).length === 0) {
        return res.status(400).json({ success: false, error: 'Aucune donnée à mettre à jour' });
      }

      const updatedUser = db.updateUser(req.user.id, allowedUpdates);
      const { password_hash, ...userData } = updatedUser;

      res.json({ success: true, data: userData, message: 'Profil mis à jour avec succès' });
    } catch (error) {
      console.error('Erreur lors de la mise à jour du profil:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  /**
   * @swagger
   * /api/auth/change-password:
   *   post:
   *     summary: Changer son mot de passe
   *     tags: [Auth]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - currentPassword
   *               - newPassword
   *             properties:
   *               currentPassword:
   *                 type: string
   *                 description: Mot de passe actuel
   *               newPassword:
   *                 type: string
   *                 description: Nouveau mot de passe (min 6 caractères)
   *     responses:
   *       200:
   *         description: Mot de passe modifié avec succès
   *       400:
   *         description: Données invalides ou mot de passe trop court
   *       401:
   *         description: Mot de passe actuel incorrect
   */
  router.post('/change-password', authenticate, async (req, res) => {
    try {
      const { currentPassword, newPassword } = req.body;

      // Validation des champs requis
      if (!currentPassword || !newPassword) {
        return res.status(400).json({ success: false, error: 'Mot de passe actuel et nouveau mot de passe requis' });
      }

      // Validation de la longueur du nouveau mot de passe
      if (newPassword.length < 6) {
        return res.status(400).json({ success: false, error: 'Le nouveau mot de passe doit contenir au moins 6 caractères' });
      }

      // Récupérer l'utilisateur avec son hash
      const user = db.getUserById(req.user.id);
      if (!user) {
        return res.status(404).json({ success: false, error: 'Utilisateur non trouvé' });
      }

      // Vérifier le mot de passe actuel
      const isValidPassword = await bcrypt.compare(currentPassword, user.password_hash);
      if (!isValidPassword) {
        return res.status(401).json({ success: false, error: 'Mot de passe actuel incorrect' });
      }

      // Hasher le nouveau mot de passe
      const newPasswordHash = await bcrypt.hash(newPassword, 10);

      // Mettre à jour le mot de passe
      db.updateUser(req.user.id, { password_hash: newPasswordHash });

      res.json({ success: true, message: 'Mot de passe modifié avec succès' });
    } catch (error) {
      console.error('Erreur lors du changement de mot de passe:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
