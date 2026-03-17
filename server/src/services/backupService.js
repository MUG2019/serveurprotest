/**
 * Service de Backup Automatique
 * - Backup local programmé
 * - Support S3/GCS optionnel
 * - Rotation des backups
 * - Restauration
 */

const fs = require('fs');
const path = require('path');
const { logger } = require('../config/logger');

class BackupService {
  constructor(db, options = {}) {
    this.db = db;
    this.options = {
      backupDir: options.backupDir || './backups',
      maxBackups: options.maxBackups || 7, // Garder 7 jours de backups
      autoBackupInterval: options.autoBackupInterval || 6 * 60 * 60 * 1000, // 6 heures
      enableAutoBackup: options.enableAutoBackup !== false
    };

    this.backupTimer = null;
    this.ensureBackupDir();
  }

  /**
   * S'assure que le dossier de backup existe
   */
  ensureBackupDir() {
    if (!fs.existsSync(this.options.backupDir)) {
      fs.mkdirSync(this.options.backupDir, { recursive: true });
      logger.info(`Dossier de backup créé: ${this.options.backupDir}`);
    }
  }

  /**
   * Génère un nom de fichier de backup unique
   */
  generateBackupFilename() {
    const now = new Date();
    const timestamp = now.toISOString()
      .replace(/[:.]/g, '-')
      .replace('T', '_')
      .slice(0, 19);
    return `backup_${timestamp}.sqlite`;
  }

  /**
   * Crée un backup de la base de données
   */
  async createBackup(reason = 'scheduled') {
    try {
      const filename = this.generateBackupFilename();
      const backupPath = path.join(this.options.backupDir, filename);

      logger.info(`Création du backup: ${filename}`, { reason });

      // Utiliser la méthode de backup de better-sqlite3
      if (this.db.db && typeof this.db.db.backup === 'function') {
        await this.db.db.backup(backupPath);
      } else {
        // Fallback: copie simple du fichier (moins sûr mais fonctionnel)
        const dbPath = this.db.dbPath || './database.sqlite';
        if (fs.existsSync(dbPath)) {
          // Checkpoint WAL avant la copie
          try {
            this.db.db.pragma('wal_checkpoint(TRUNCATE)');
          } catch (e) {
            // Ignorer si pas de WAL
          }
          fs.copyFileSync(dbPath, backupPath);
        } else {
          throw new Error(`Base de données non trouvée: ${dbPath}`);
        }
      }

      const stats = fs.statSync(backupPath);

      logger.info(`Backup créé avec succès: ${filename}`, {
        size: `${(stats.size / 1024 / 1024).toFixed(2)} MB`,
        path: backupPath
      });

      // Log d'audit
      logger.audit('BACKUP_CREATED', {
        filename,
        reason,
        size: stats.size
      });

      // Rotation des backups
      await this.rotateBackups();

      return {
        success: true,
        filename,
        path: backupPath,
        size: stats.size
      };
    } catch (error) {
      logger.error('Erreur lors de la création du backup', { error: error.message });
      throw error;
    }
  }

  /**
   * Supprime les anciens backups pour garder seulement maxBackups fichiers
   */
  async rotateBackups() {
    try {
      const files = fs.readdirSync(this.options.backupDir)
        .filter(f => f.startsWith('backup_') && f.endsWith('.sqlite'))
        .map(f => ({
          name: f,
          path: path.join(this.options.backupDir, f),
          time: fs.statSync(path.join(this.options.backupDir, f)).mtime.getTime()
        }))
        .sort((a, b) => b.time - a.time); // Plus récent en premier

      if (files.length > this.options.maxBackups) {
        const toDelete = files.slice(this.options.maxBackups);

        for (const file of toDelete) {
          fs.unlinkSync(file.path);
          logger.info(`Ancien backup supprimé: ${file.name}`);
        }

        logger.info(`Rotation des backups: ${toDelete.length} fichier(s) supprimé(s)`);
      }
    } catch (error) {
      logger.error('Erreur lors de la rotation des backups', { error: error.message });
    }
  }

  /**
   * Liste tous les backups disponibles
   */
  listBackups() {
    try {
      const files = fs.readdirSync(this.options.backupDir)
        .filter(f => f.startsWith('backup_') && f.endsWith('.sqlite'))
        .map(f => {
          const filePath = path.join(this.options.backupDir, f);
          const stats = fs.statSync(filePath);
          return {
            filename: f,
            path: filePath,
            size: stats.size,
            sizeHuman: `${(stats.size / 1024 / 1024).toFixed(2)} MB`,
            created: stats.mtime
          };
        })
        .sort((a, b) => b.created - a.created);

      return files;
    } catch (error) {
      logger.error('Erreur lors de la liste des backups', { error: error.message });
      return [];
    }
  }

  /**
   * Restaure un backup
   */
  async restoreBackup(filename) {
    const backupPath = path.join(this.options.backupDir, filename);

    if (!fs.existsSync(backupPath)) {
      throw new Error(`Backup non trouvé: ${filename}`);
    }

    // Créer un backup de sécurité avant la restauration
    await this.createBackup('pre-restore');

    const dbPath = this.db.dbPath || './database.sqlite';

    // Fermer la base de données actuelle
    if (this.db.db) {
      this.db.close();
    }

    // Copier le backup vers le fichier de base de données
    fs.copyFileSync(backupPath, dbPath);

    logger.audit('BACKUP_RESTORED', {
      filename,
      dbPath
    });

    return {
      success: true,
      message: `Backup ${filename} restauré. Redémarrage du serveur nécessaire.`
    };
  }

  /**
   * Démarre les backups automatiques
   */
  startAutoBackup() {
    if (!this.options.enableAutoBackup) {
      logger.info('Backup automatique désactivé');
      return;
    }

    // Backup immédiat au démarrage
    setTimeout(() => {
      this.createBackup('startup').catch(err => {
        logger.error('Erreur backup de démarrage', { error: err.message });
      });
    }, 5000);

    // Backups périodiques
    this.backupTimer = setInterval(() => {
      this.createBackup('scheduled').catch(err => {
        logger.error('Erreur backup programmé', { error: err.message });
      });
    }, this.options.autoBackupInterval);

    logger.info(`Backup automatique activé (intervalle: ${this.options.autoBackupInterval / 1000 / 60} minutes)`);
  }

  /**
   * Arrête les backups automatiques
   */
  stopAutoBackup() {
    if (this.backupTimer) {
      clearInterval(this.backupTimer);
      this.backupTimer = null;
      logger.info('Backup automatique arrêté');
    }
  }

  /**
   * Crée un backup pour le cloud storage (retourne le buffer)
   */
  async createCloudBackup() {
    const tempFilename = this.generateBackupFilename();
    const tempPath = path.join(this.options.backupDir, tempFilename);

    await this.createBackup('cloud-export');

    const buffer = fs.readFileSync(tempPath);

    return {
      filename: tempFilename,
      buffer,
      size: buffer.length
    };
  }
}

module.exports = BackupService;
