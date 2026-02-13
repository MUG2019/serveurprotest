/**
 * Preload script - Bridge securise entre le renderer et le main process
 */

const { contextBridge, ipcRenderer } = require('electron');

// Exposer les APIs au renderer de maniere securisee
contextBridge.exposeInMainWorld('electronAPI', {
  // Informations systeme
  getSystemInfo: () => ipcRenderer.invoke('get-system-info'),

  // Controle du serveur
  startServer: () => ipcRenderer.invoke('start-server'),
  stopServer: () => ipcRenderer.invoke('stop-server'),
  restartServer: () => ipcRenderer.invoke('restart-server'),
  getServerStatus: () => ipcRenderer.invoke('get-server-status'),

  // Configuration
  setPort: (port) => ipcRenderer.invoke('set-port', port),
  openDataFolder: () => ipcRenderer.invoke('open-data-folder'),

  // Application
  quitApp: () => ipcRenderer.invoke('quit-app'),

  // === License API ===
  // Valider une licence
  validateLicense: (licenseKey) => ipcRenderer.invoke('validate-license', licenseKey),

  // Obtenir la licence actuelle
  getCurrentLicense: () => ipcRenderer.invoke('get-current-license'),

  // Vérifier si une licence existe
  hasLicense: () => ipcRenderer.invoke('has-license'),

  // Obtenir le hardware ID
  getHardwareId: () => ipcRenderer.invoke('get-hardware-id'),

  // Effacer la licence (pour debug ou changement)
  clearLicense: () => ipcRenderer.invoke('clear-license'),

  // Synchroniser les stats
  syncStats: () => ipcRenderer.invoke('sync-stats'),

  // Vérifier les mises à jour
  checkForUpdates: () => ipcRenderer.invoke('check-for-updates'),

  // Télécharger la mise à jour
  downloadUpdate: () => ipcRenderer.invoke('download-update'),

  // Installer la mise à jour
  installUpdate: () => ipcRenderer.invoke('install-update'),

  // Télécharger et installer en une seule opération
  downloadAndInstallUpdate: () => ipcRenderer.invoke('download-and-install-update'),

  // Afficher le dialogue de mise à jour
  promptForUpdate: () => ipcRenderer.invoke('prompt-for-update'),

  // === Événements ===
  onServerStarted: (callback) => {
    ipcRenderer.on('server-started', (event, data) => callback(data));
  },
  onServerStopped: (callback) => {
    ipcRenderer.on('server-stopped', () => callback());
  },
  onServerLog: (callback) => {
    ipcRenderer.on('server-log', (event, message) => callback(message));
  },
  onServerError: (callback) => {
    ipcRenderer.on('server-error', (event, error) => callback(error));
  },

  // Événements de licence
  onLicenseRequired: (callback) => {
    ipcRenderer.on('license-required', () => callback());
  },
  onLicenseValidated: (callback) => {
    ipcRenderer.on('license-validated', (event, data) => callback(data));
  },
  onLicenseError: (callback) => {
    ipcRenderer.on('license-error', (event, error) => callback(error));
  },
  onUpdateAvailable: (callback) => {
    ipcRenderer.on('update-available', (event, data) => callback(data));
  },
  onUpdateDownloadStarted: (callback) => {
    ipcRenderer.on('update-download-started', (event, data) => callback(data));
  },
  onUpdateDownloadProgress: (callback) => {
    ipcRenderer.on('update-download-progress', (event, data) => callback(data));
  },
  onUpdateDownloadComplete: (callback) => {
    ipcRenderer.on('update-download-complete', (event, data) => callback(data));
  },
  onUpdateDownloadError: (callback) => {
    ipcRenderer.on('update-download-error', (event, data) => callback(data));
  },
  onUpdateInstalling: (callback) => {
    ipcRenderer.on('update-installing', (event, data) => callback(data));
  },
  onUpdateInstallError: (callback) => {
    ipcRenderer.on('update-install-error', (event, data) => callback(data));
  },

  // Cleanup des listeners
  removeAllListeners: (channel) => {
    ipcRenderer.removeAllListeners(channel);
  }
});
