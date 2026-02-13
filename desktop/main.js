/**
 * Serveur Pro - Application Desktop
 * Processus principal Electron
 */

const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, dialog } = require('electron');
const path = require('path');
const { fork } = require('child_process');
const os = require('os');
const fs = require('fs');
const licenseService = require('./services/licenseService');
const autoUpdater = require('./services/autoUpdater');

// Variables globales
let mainWindow = null;
let tray = null;
let serverProcess = null;
let serverPort = 3000;
let isQuitting = false;
let externalServerRunning = false;

// Verifier si un port est deja utilise
const isPortInUse = (port) => {
  return new Promise((resolve) => {
    const net = require('net');
    const server = net.createServer();

    server.once('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        resolve(true);
      } else {
        resolve(false);
      }
    });

    server.once('listening', () => {
      server.close();
      resolve(false);
    });

    server.listen(port, '0.0.0.0');
  });
};

// Verifier si le serveur est deja en cours d'execution
const checkServerRunning = async () => {
  try {
    const http = require('http');
    return new Promise((resolve) => {
      const req = http.get(`http://localhost:${serverPort}/health`, (res) => {
        resolve(res.statusCode === 200);
      });
      req.on('error', () => resolve(false));
      req.setTimeout(2000, () => {
        req.destroy();
        resolve(false);
      });
    });
  } catch {
    return false;
  }
};

// Chemin vers le serveur
const getServerPath = () => {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'server');
  }
  return path.join(__dirname, '..', 'server');
};

// Obtenir les adresses IP locales
const getLocalIPs = () => {
  const interfaces = os.networkInterfaces();
  const addresses = [];

  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      // Ignorer les adresses IPv6 et les interfaces loopback
      if (iface.family === 'IPv4' && !iface.internal) {
        addresses.push({
          name: name,
          address: iface.address
        });
      }
    }
  }

  return addresses;
};

// Demarrer le serveur Node.js
const startServer = () => {
  return new Promise(async (resolve, reject) => {
    const serverPath = getServerPath();
    const serverFile = path.join(serverPath, 'server.js');

    console.log('Demarrage du serveur depuis:', serverFile);

    // Verifier que le fichier existe
    if (!fs.existsSync(serverFile)) {
      reject(new Error(`Fichier serveur non trouve: ${serverFile}`));
      return;
    }

    // Verifier si le port est deja utilise
    const portUsed = await isPortInUse(serverPort);
    if (portUsed) {
      console.log(`Le port ${serverPort} est deja utilise par un autre processus`);
      externalServerRunning = true;

      // Notifier l'interface que le serveur externe est detecte
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('server-started', {
          port: serverPort,
          ips: getLocalIPs(),
          external: true,
          message: 'Serveur externe detecte sur ce port'
        });
      }

      resolve();
      return;
    }

    // Demarrer le serveur comme processus enfant
    serverProcess = fork(serverFile, [], {
      cwd: serverPath,
      env: {
        ...process.env,
        PORT: serverPort,
        NODE_ENV: app.isPackaged ? 'production' : 'development'
      },
      stdio: ['pipe', 'pipe', 'pipe', 'ipc']
    });

    serverProcess.stdout.on('data', (data) => {
      const message = data.toString();
      console.log('[Server]', message);

      // Detecter quand le serveur est pret
      if (message.includes('Serveur demarr') || message.includes('listening') || message.includes('port')) {
        resolve();
      }

      // Envoyer les logs a la fenetre
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('server-log', message);
      }
    });

    serverProcess.stderr.on('data', (data) => {
      console.error('[Server Error]', data.toString());
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('server-error', data.toString());
      }
    });

    serverProcess.on('error', (error) => {
      console.error('Erreur serveur:', error);
      reject(error);
    });

    serverProcess.on('exit', (code) => {
      console.log('Serveur arrete avec code:', code);
      serverProcess = null;

      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('server-stopped');
      }
    });

    // Timeout si le serveur ne demarre pas
    setTimeout(() => {
      if (serverProcess) {
        resolve(); // Considerer comme demarre apres 5 secondes
      }
    }, 5000);
  });
};

// Arreter le serveur
const stopServer = () => {
  return new Promise((resolve) => {
    if (serverProcess) {
      console.log('Arret du serveur...');
      serverProcess.kill('SIGTERM');

      // Force kill apres 5 secondes
      const timeout = setTimeout(() => {
        if (serverProcess) {
          serverProcess.kill('SIGKILL');
        }
        resolve();
      }, 5000);

      serverProcess.on('exit', () => {
        clearTimeout(timeout);
        resolve();
      });
    } else {
      resolve();
    }
  });
};

// Creer la fenetre principale
const createWindow = () => {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
      webviewTag: true
    },
    icon: path.join(__dirname, 'assets', 'icon.png'),
    title: 'Serveur Pro',
    show: false,
    backgroundColor: '#1a1a2e'
  });

  // Charger l'interface
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  // Afficher quand pret
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // Gerer la fermeture
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();

      // Notification
      if (tray) {
        tray.displayBalloon({
          title: 'Serveur Pro',
          content: 'L\'application continue de fonctionner en arriere-plan'
        });
      }
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
};

// Creer l'icone dans la barre systeme
const createTray = () => {
  const iconPath = path.join(__dirname, 'assets', 'tray-icon.png');

  // Creer une icone par defaut si elle n'existe pas
  let icon;
  if (fs.existsSync(iconPath)) {
    icon = nativeImage.createFromPath(iconPath);
  } else {
    // Icone par defaut (16x16 vert)
    icon = nativeImage.createEmpty();
  }

  tray = new Tray(icon.resize({ width: 16, height: 16 }));

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Ouvrir',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      }
    },
    {
      label: 'Statut du serveur',
      enabled: false
    },
    { type: 'separator' },
    {
      label: 'Redemarrer le serveur',
      click: async () => {
        await stopServer();
        await startServer();
      }
    },
    { type: 'separator' },
    {
      label: 'Quitter',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);

  tray.setToolTip('Serveur Pro');
  tray.setContextMenu(contextMenu);

  tray.on('double-click', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
};

// IPC Handlers
const setupIPC = () => {
  // Obtenir les infos systeme
  ipcMain.handle('get-system-info', async () => {
    const isRunning = await checkServerRunning();
    return {
      platform: process.platform,
      hostname: os.hostname(),
      ips: getLocalIPs(),
      port: serverPort,
      serverRunning: serverProcess !== null || isRunning,
      externalServer: isRunning && serverProcess === null,
      appVersion: app.getVersion()
    };
  });

  // Demarrer le serveur
  ipcMain.handle('start-server', async () => {
    try {
      await startServer();
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  // Arreter le serveur
  ipcMain.handle('stop-server', async () => {
    try {
      await stopServer();
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  // Redemarrer le serveur
  ipcMain.handle('restart-server', async () => {
    try {
      await stopServer();
      await startServer();
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  // Obtenir le statut du serveur
  ipcMain.handle('get-server-status', async () => {
    const isRunning = await checkServerRunning();
    return {
      running: serverProcess !== null || isRunning,
      externalServer: isRunning && serverProcess === null,
      port: serverPort,
      ips: getLocalIPs()
    };
  });

  // Changer le port
  ipcMain.handle('set-port', async (event, newPort) => {
    serverPort = newPort;
    if (serverProcess) {
      await stopServer();
      await startServer();
    }
    return { success: true, port: serverPort };
  });

  // Ouvrir le dossier des donnees
  ipcMain.handle('open-data-folder', () => {
    const dataPath = getServerPath();
    require('electron').shell.openPath(dataPath);
  });

  // Quitter l'application
  ipcMain.handle('quit-app', () => {
    isQuitting = true;
    app.quit();
  });

  // === License IPC Handlers ===

  // Valider une licence
  ipcMain.handle('validate-license', async (event, licenseKey) => {
    try {
      const result = await licenseService.validateLicense(licenseKey);

      if (result.valid && mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('license-validated', result.license);
      }

      return result;
    } catch (error) {
      return { valid: false, error: 'VALIDATION_ERROR', message: error.message };
    }
  });

  // Obtenir la licence actuelle
  ipcMain.handle('get-current-license', () => {
    return licenseService.getCurrentLicense();
  });

  // Vérifier si une licence existe
  ipcMain.handle('has-license', () => {
    return licenseService.hasLicense();
  });

  // Obtenir le hardware ID
  ipcMain.handle('get-hardware-id', () => {
    return licenseService.getHardwareId();
  });

  // Effacer la licence
  ipcMain.handle('clear-license', () => {
    return licenseService.clearLicenseCache();
  });

  // Synchroniser les stats
  ipcMain.handle('sync-stats', async () => {
    try {
      // Collecter les stats depuis le serveur local
      const stats = await collectLocalStats();
      return await licenseService.syncStats(stats);
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  // Vérifier les mises à jour
  ipcMain.handle('check-for-updates', async () => {
    try {
      const update = await licenseService.checkForUpdates();

      if (update.updateAvailable) {
        // Stocker les infos de mise à jour dans l'autoUpdater
        autoUpdater.setUpdateInfo(update);

        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('update-available', update);
        }
      }

      return update;
    } catch (error) {
      return { updateAvailable: false, error: error.message };
    }
  });

  // Télécharger la mise à jour
  ipcMain.handle('download-update', async () => {
    try {
      const filePath = await autoUpdater.downloadUpdate();
      return { success: true, filePath };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  // Installer la mise à jour
  ipcMain.handle('install-update', async () => {
    try {
      await autoUpdater.installUpdate();
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  // Télécharger et installer en une seule opération
  ipcMain.handle('download-and-install-update', async () => {
    try {
      await autoUpdater.downloadAndInstall();
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  // Afficher le dialogue de mise à jour
  ipcMain.handle('prompt-for-update', async () => {
    try {
      const result = await autoUpdater.promptForUpdate();
      return { success: true, userAccepted: result };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });
};

// Collecter les statistiques locales pour la sync
const collectLocalStats = async () => {
  try {
    const serverPath = getServerPath();
    const dbPath = path.join(serverPath, 'database.sqlite');

    // Si le fichier DB n'existe pas, retourner des stats vides
    if (!fs.existsSync(dbPath)) {
      return {
        totalOrders: 0,
        totalRevenue: 0,
        totalUsers: 0,
        totalTables: 0,
        totalMenuItems: 0,
        appVersion: app.getVersion()
      };
    }

    // Utiliser better-sqlite3 pour lire les stats
    const Database = require('better-sqlite3');
    const db = new Database(dbPath, { readonly: true });

    const stats = {
      totalOrders: db.prepare('SELECT COUNT(*) as count FROM orders').get()?.count || 0,
      totalRevenue: db.prepare('SELECT COALESCE(SUM(total_amount), 0) as total FROM orders').get()?.total || 0,
      totalUsers: db.prepare('SELECT COUNT(*) as count FROM users').get()?.count || 0,
      totalTables: db.prepare('SELECT COUNT(*) as count FROM tables').get()?.count || 0,
      totalMenuItems: db.prepare('SELECT COUNT(*) as count FROM menu_items').get()?.count || 0,
      appVersion: app.getVersion()
    };

    db.close();
    return stats;
  } catch (error) {
    console.error('Erreur collecte stats:', error);
    return {
      totalOrders: 0,
      totalRevenue: 0,
      totalUsers: 0,
      totalTables: 0,
      totalMenuItems: 0,
      appVersion: app.getVersion()
    };
  }
};

// Initialisation de l'application
app.whenReady().then(async () => {
  console.log('Application Electron demarree');

  // Definir l'icone du dock sur macOS
  if (process.platform === 'darwin') {
    const iconPath = path.join(__dirname, 'assets', 'icon.png');
    if (fs.existsSync(iconPath)) {
      const dockIcon = nativeImage.createFromPath(iconPath);
      app.dock.setIcon(dockIcon);
    }
  }

  // Creer les dossiers necessaires
  const assetsPath = path.join(__dirname, 'assets');
  if (!fs.existsSync(assetsPath)) {
    fs.mkdirSync(assetsPath, { recursive: true });
  }

  // Setup IPC
  setupIPC();

  // Creer la fenetre
  createWindow();

  // Configurer l'autoUpdater avec la fenêtre principale
  autoUpdater.setMainWindow(mainWindow);

  // Creer le tray
  createTray();

  // Verifier si le serveur est deja en cours d'execution (via HTTP ou port)
  const alreadyRunning = await checkServerRunning();
  const portUsed = await isPortInUse(serverPort);

  if (alreadyRunning || portUsed) {
    console.log('Serveur deja en cours d\'execution sur le port', serverPort);
    externalServerRunning = true;

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('server-started', {
        port: serverPort,
        ips: getLocalIPs(),
        external: true
      });
    }
  } else {
    // Demarrer le serveur automatiquement
    try {
      await startServer();
      console.log('Serveur demarre avec succes');

      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('server-started', {
          port: serverPort,
          ips: getLocalIPs(),
          external: false
        });
      }
    } catch (error) {
      console.error('Erreur au demarrage du serveur:', error);

      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('server-error', error.message);
      }
    }
  }

  // macOS: recreer la fenetre si on clique sur l'icone du dock
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else if (mainWindow) {
      mainWindow.show();
    }
  });
});

// Empecher la fermeture complete sur macOS
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    // Ne pas quitter, garder en arriere-plan
  }
});

// Avant de quitter
app.on('before-quit', async () => {
  isQuitting = true;
  autoUpdater.cleanup();
  await stopServer();
});

// Gestion des erreurs non capturees
process.on('uncaughtException', (error) => {
  console.error('Erreur non capturee:', error);
  dialog.showErrorBox('Erreur', `Une erreur inattendue s'est produite:\n${error.message}`);
});
