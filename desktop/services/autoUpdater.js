/**
 * Service de mise à jour automatique
 * Télécharge et installe les mises à jour depuis le license-server
 */

const { app, BrowserWindow, dialog, shell } = require('electron');
const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

class AutoUpdater {
  constructor() {
    this.updateInfo = null;
    this.downloadProgress = 0;
    this.isDownloading = false;
    this.downloadPath = null;
    this.mainWindow = null;
  }

  /**
   * Définit la fenêtre principale pour les notifications
   */
  setMainWindow(window) {
    this.mainWindow = window;
  }

  /**
   * Envoie un événement à la fenêtre principale
   */
  sendToRenderer(channel, data) {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(channel, data);
    }
  }

  /**
   * Vérifie et stocke les informations de mise à jour
   */
  setUpdateInfo(info) {
    this.updateInfo = info;
  }

  /**
   * Télécharge la mise à jour
   */
  async downloadUpdate() {
    if (!this.updateInfo || !this.updateInfo.downloadUrl) {
      throw new Error('Aucune mise à jour disponible');
    }

    if (this.isDownloading) {
      throw new Error('Téléchargement déjà en cours');
    }

    this.isDownloading = true;
    this.downloadProgress = 0;

    try {
      const url = this.updateInfo.downloadUrl;
      const fileName = this.getFileNameFromUrl(url);
      this.downloadPath = path.join(os.tmpdir(), fileName);

      this.sendToRenderer('update-download-started', {
        version: this.updateInfo.version,
        fileName
      });

      await this.downloadFile(url, this.downloadPath);

      this.sendToRenderer('update-download-complete', {
        version: this.updateInfo.version,
        filePath: this.downloadPath
      });

      return this.downloadPath;
    } catch (error) {
      this.sendToRenderer('update-download-error', {
        error: error.message
      });
      throw error;
    } finally {
      this.isDownloading = false;
    }
  }

  /**
   * Extrait le nom de fichier depuis l'URL
   */
  getFileNameFromUrl(url) {
    const urlObj = new URL(url);
    const pathname = urlObj.pathname;
    let fileName = path.basename(pathname);

    // Si pas d'extension, ajouter selon la plateforme
    if (!path.extname(fileName)) {
      const platform = os.platform();
      if (platform === 'win32') {
        fileName = `RestaurantOrders-${this.updateInfo.version}-setup.exe`;
      } else if (platform === 'darwin') {
        fileName = `RestaurantOrders-${this.updateInfo.version}.dmg`;
      } else {
        fileName = `RestaurantOrders-${this.updateInfo.version}.AppImage`;
      }
    }

    return fileName;
  }

  /**
   * Télécharge un fichier avec suivi de progression
   */
  downloadFile(url, destPath) {
    return new Promise((resolve, reject) => {
      const protocol = url.startsWith('https') ? https : http;
      const file = fs.createWriteStream(destPath);

      const request = protocol.get(url, (response) => {
        // Gérer les redirections
        if (response.statusCode === 301 || response.statusCode === 302) {
          file.close();
          fs.unlinkSync(destPath);
          return this.downloadFile(response.headers.location, destPath)
            .then(resolve)
            .catch(reject);
        }

        if (response.statusCode !== 200) {
          file.close();
          fs.unlinkSync(destPath);
          reject(new Error(`Erreur HTTP: ${response.statusCode}`));
          return;
        }

        const totalSize = parseInt(response.headers['content-length'], 10);
        let downloadedSize = 0;

        response.on('data', (chunk) => {
          downloadedSize += chunk.length;

          if (totalSize) {
            this.downloadProgress = Math.round((downloadedSize / totalSize) * 100);
            this.sendToRenderer('update-download-progress', {
              progress: this.downloadProgress,
              downloaded: downloadedSize,
              total: totalSize
            });
          }
        });

        response.pipe(file);

        file.on('finish', () => {
          file.close();
          resolve(destPath);
        });
      });

      request.on('error', (error) => {
        file.close();
        fs.unlink(destPath, () => {}); // Supprimer le fichier partiel
        reject(error);
      });

      request.setTimeout(60000, () => {
        request.destroy();
        reject(new Error('Timeout de téléchargement'));
      });
    });
  }

  /**
   * Installe la mise à jour téléchargée
   */
  async installUpdate() {
    if (!this.downloadPath || !fs.existsSync(this.downloadPath)) {
      throw new Error('Aucun fichier de mise à jour trouvé');
    }

    const platform = os.platform();

    try {
      if (platform === 'win32') {
        // Windows: Lancer l'installateur NSIS
        await this.installWindows();
      } else if (platform === 'darwin') {
        // macOS: Ouvrir le DMG
        await this.installMac();
      } else {
        // Linux: Ouvrir le dossier contenant l'AppImage
        await this.installLinux();
      }
    } catch (error) {
      this.sendToRenderer('update-install-error', {
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Installation Windows (NSIS)
   */
  async installWindows() {
    return new Promise((resolve, reject) => {
      this.sendToRenderer('update-installing', {
        message: 'Lancement de l\'installateur...'
      });

      // Lancer l'installateur en mode silencieux avec mise à jour
      const installer = spawn(this.downloadPath, ['/S', '--force-run'], {
        detached: true,
        stdio: 'ignore'
      });

      installer.unref();

      // Attendre un peu puis quitter l'application
      setTimeout(() => {
        app.quit();
        resolve();
      }, 1000);
    });
  }

  /**
   * Installation macOS (DMG)
   */
  async installMac() {
    this.sendToRenderer('update-installing', {
      message: 'Ouverture du fichier d\'installation...'
    });

    // Ouvrir le DMG avec Finder
    await shell.openPath(this.downloadPath);

    // Afficher un message à l'utilisateur
    const result = await dialog.showMessageBox(this.mainWindow, {
      type: 'info',
      title: 'Installation de la mise à jour',
      message: 'Le fichier d\'installation a été ouvert.',
      detail: 'Glissez l\'application dans le dossier Applications pour terminer l\'installation, puis relancez l\'application.',
      buttons: ['OK', 'Quitter maintenant'],
      defaultId: 0
    });

    if (result.response === 1) {
      app.quit();
    }
  }

  /**
   * Installation Linux (AppImage)
   */
  async installLinux() {
    this.sendToRenderer('update-installing', {
      message: 'Préparation de la mise à jour...'
    });

    // Rendre l'AppImage exécutable
    fs.chmodSync(this.downloadPath, '755');

    // Ouvrir le dossier contenant le fichier
    await shell.showItemInFolder(this.downloadPath);

    // Afficher un message à l'utilisateur
    const result = await dialog.showMessageBox(this.mainWindow, {
      type: 'info',
      title: 'Installation de la mise à jour',
      message: 'Le fichier de mise à jour est prêt.',
      detail: `Le fichier a été téléchargé dans:\n${this.downloadPath}\n\nFermez l'application actuelle et lancez le nouveau fichier.`,
      buttons: ['OK', 'Quitter maintenant'],
      defaultId: 0
    });

    if (result.response === 1) {
      app.quit();
    }
  }

  /**
   * Télécharge et installe la mise à jour (raccourci)
   */
  async downloadAndInstall() {
    await this.downloadUpdate();
    await this.installUpdate();
  }

  /**
   * Affiche une boîte de dialogue pour proposer la mise à jour
   */
  async promptForUpdate() {
    if (!this.updateInfo) {
      return false;
    }

    const { version, releaseNotes, isMandatory } = this.updateInfo;

    const message = isMandatory
      ? `Une mise à jour obligatoire est disponible (v${version}).`
      : `Une nouvelle version est disponible (v${version}).`;

    const detail = releaseNotes
      ? `Notes de version:\n${releaseNotes}`
      : 'Voulez-vous télécharger et installer cette mise à jour?';

    const buttons = isMandatory
      ? ['Télécharger maintenant']
      : ['Télécharger', 'Plus tard'];

    const result = await dialog.showMessageBox(this.mainWindow, {
      type: 'info',
      title: 'Mise à jour disponible',
      message,
      detail,
      buttons,
      defaultId: 0,
      cancelId: isMandatory ? -1 : 1
    });

    if (result.response === 0) {
      try {
        await this.downloadAndInstall();
        return true;
      } catch (error) {
        await dialog.showMessageBox(this.mainWindow, {
          type: 'error',
          title: 'Erreur de mise à jour',
          message: 'Impossible de télécharger la mise à jour.',
          detail: error.message
        });
        return false;
      }
    }

    return false;
  }

  /**
   * Nettoie les fichiers temporaires
   */
  cleanup() {
    if (this.downloadPath && fs.existsSync(this.downloadPath)) {
      try {
        fs.unlinkSync(this.downloadPath);
      } catch (error) {
        console.error('Erreur nettoyage fichier update:', error);
      }
    }
  }
}

// Export singleton
module.exports = new AutoUpdater();
