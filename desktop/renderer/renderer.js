/**
 * Serveur Pro - Renderer Script
 */

// Elements - License Screen
const licenseScreen = document.getElementById('licenseScreen');
const mainApp = document.getElementById('mainApp');
const licenseForm = document.getElementById('licenseForm');
const licenseKeyInput = document.getElementById('licenseKey');
const licenseError = document.getElementById('licenseError');
const hardwareIdDisplay = document.getElementById('hardwareId');
const btnActivate = document.getElementById('btnActivate');
const licenseBar = document.getElementById('licenseBar');
const licenseStatus = document.getElementById('licenseStatus');
const licenseExpiry = document.getElementById('licenseExpiry');

// Elements - Main App
const statusIndicator = document.getElementById('statusIndicator');
const statusText = document.getElementById('statusText');
const btnStartStop = document.getElementById('btnStartStop');
const btnText = document.getElementById('btnText');
const btnIcon = document.getElementById('btnIcon');
const btnRestart = document.getElementById('btnRestart');
const connectionCard = document.getElementById('connectionCard');
const serverPort = document.getElementById('serverPort');
const hostname = document.getElementById('hostname');
const ipList = document.getElementById('ipList');
const logsContainer = document.getElementById('logsContainer');
const btnClearLogs = document.getElementById('btnClearLogs');
const btnDataFolder = document.getElementById('btnDataFolder');
const btnQuit = document.getElementById('btnQuit');
const btnResetLicense = document.getElementById('btnResetLicense');
const appVersion = document.getElementById('appVersion');
const platformInfo = document.getElementById('platformInfo');
const qrCanvas = document.getElementById('qrCanvas');
const qrUrl = document.getElementById('qrUrl');

// Elements - Update Modal
const updateModal = document.getElementById('updateModal');
const updateModalTitle = document.getElementById('updateModalTitle');
const updateNotification = document.getElementById('updateNotification');
const updateProgress = document.getElementById('updateProgress');
const updateComplete = document.getElementById('updateComplete');
const updateError = document.getElementById('updateError');
const newVersion = document.getElementById('newVersion');
const releaseNotes = document.getElementById('releaseNotes');
const progressBar = document.getElementById('progressBar');
const progressPercent = document.getElementById('progressPercent');
const progressSize = document.getElementById('progressSize');
const progressStatus = document.getElementById('progressStatus');
const updateErrorMessage = document.getElementById('updateErrorMessage');
const btnLater = document.getElementById('btnLater');
const btnDownloadUpdate = document.getElementById('btnDownloadUpdate');
const btnInstallLater = document.getElementById('btnInstallLater');
const btnInstallNow = document.getElementById('btnInstallNow');
const btnCloseError = document.getElementById('btnCloseError');
const btnRetryDownload = document.getElementById('btnRetryDownload');

// State
let isServerRunning = false;
let isLoading = false;
let isExternalServer = false;
let currentLicense = null;
let currentUpdateInfo = null;

// Initialize
async function init() {
  try {
    // Get hardware ID for display
    const hwId = await window.electronAPI.getHardwareId();
    hardwareIdDisplay.textContent = hwId;

    // Check if license exists
    const hasLicense = await window.electronAPI.hasLicense();

    if (hasLicense) {
      // Validate existing license
      currentLicense = await window.electronAPI.getCurrentLicense();

      if (currentLicense && currentLicense.licenseKey) {
        const result = await window.electronAPI.validateLicense(currentLicense.licenseKey);

        if (result.valid) {
          showMainApp(result.license || result);
        } else {
          showLicenseScreen(result.message || 'Licence invalide');
        }
      } else {
        showLicenseScreen();
      }
    } else {
      showLicenseScreen();
    }

    // Setup event listeners
    setupLicenseListeners();
  } catch (error) {
    console.error('Erreur d\'initialisation:', error);
    showLicenseScreen('Erreur: ' + error.message);
  }
}

// Setup license form listeners
function setupLicenseListeners() {
  licenseForm.addEventListener('submit', handleLicenseSubmit);

  // Format license key as user types
  licenseKeyInput.addEventListener('input', (e) => {
    let value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    let formatted = '';

    for (let i = 0; i < value.length && i < 16; i++) {
      if (i > 0 && i % 4 === 0) {
        formatted += '-';
      }
      formatted += value[i];
    }

    e.target.value = formatted;
  });
}

// Handle license form submission
async function handleLicenseSubmit(e) {
  e.preventDefault();
  licenseError.textContent = '';

  const licenseKey = licenseKeyInput.value.trim().toUpperCase();

  if (!licenseKey || licenseKey.length !== 19) {
    licenseError.textContent = 'Format de cle invalide (XXXX-XXXX-XXXX-XXXX)';
    return;
  }

  btnActivate.disabled = true;
  btnActivate.textContent = 'Validation...';

  try {
    const result = await window.electronAPI.validateLicense(licenseKey);

    if (result.valid) {
      currentLicense = result.license;
      showMainApp(result.license);
    } else {
      licenseError.textContent = result.message || 'Licence invalide';
    }
  } catch (error) {
    licenseError.textContent = 'Erreur: ' + error.message;
  } finally {
    btnActivate.disabled = false;
    btnActivate.textContent = 'Activer';
  }
}

// Show license screen
function showLicenseScreen(errorMessage = '') {
  licenseScreen.classList.remove('hidden');
  mainApp.classList.add('hidden');
  licenseBar.classList.add('hidden');

  if (errorMessage) {
    licenseError.textContent = errorMessage;
  }
}

// Show main application
async function showMainApp(license) {
  licenseScreen.classList.add('hidden');
  mainApp.classList.remove('hidden');

  // Update license bar
  updateLicenseBar(license);

  // Initialize main app
  await initMainApp();
}

// Update license status bar
function updateLicenseBar(license) {
  if (!license) {
    licenseBar.classList.add('hidden');
    return;
  }

  licenseBar.classList.remove('hidden');

  // Determine status
  const daysRemaining = license.daysRemaining || 0;
  const isGracePeriod = license.isInGracePeriod;
  const fromCache = license.fromCache;

  if (isGracePeriod) {
    licenseBar.className = 'license-bar error';
    licenseStatus.textContent = 'Licence expiree (periode de grace)';
    licenseExpiry.textContent = `${license.gracePeriodDays - Math.abs(daysRemaining)} jours restants`;
  } else if (daysRemaining <= 30) {
    licenseBar.className = 'license-bar warning';
    licenseStatus.textContent = 'Licence Active';
    licenseExpiry.textContent = `Expire dans ${daysRemaining} jours`;
  } else {
    licenseBar.className = 'license-bar';
    // Afficher le nom de l'établissement (nom configuré) dans la barre de licence
    const displayName = license.restaurantName || 'Établissement';
    licenseStatus.textContent = `${displayName} - Licence Active`;
    licenseExpiry.textContent = `Plan: ${license.plan || 'Basic'}`;
  }

  if (fromCache) {
    licenseExpiry.textContent += ' (Hors ligne)';
  }
}

// Initialize main application
async function initMainApp() {
  try {
    const info = await window.electronAPI.getSystemInfo();

    // Update UI with system info
    appVersion.textContent = `v${info.appVersion || '1.0.0'}`;
    hostname.textContent = info.hostname;
    serverPort.textContent = info.port;

    // Platform info
    const platformNames = {
      darwin: 'macOS',
      win32: 'Windows',
      linux: 'Linux'
    };
    platformInfo.textContent = platformNames[info.platform] || info.platform;

    // Check if server is already running
    if (info.serverRunning) {
      setServerRunning(true, info.ips, info.port, info.externalServer);
    }

    // Setup event listeners
    setupEventListeners();
    setupServerEvents();

    addLog('Application demarree', 'info');

    // Check for updates
    checkUpdates();

    // Sync stats periodically (every 30 minutes)
    setInterval(syncStats, 30 * 60 * 1000);
  } catch (error) {
    console.error('Erreur d\'initialisation:', error);
    addLog(`Erreur: ${error.message}`, 'error');
  }
}

// Check for updates
async function checkUpdates() {
  try {
    const update = await window.electronAPI.checkForUpdates();

    if (update.updateAvailable) {
      addLog(`Mise a jour disponible: v${update.version}`, 'info');
      currentUpdateInfo = update;

      if (update.isMandatory) {
        addLog('Cette mise a jour est obligatoire', 'warning');
        // Show modal immediately for mandatory updates
        showUpdateModal(update);
      } else {
        // For optional updates, show modal after a short delay
        setTimeout(() => showUpdateModal(update), 2000);
      }
    }
  } catch (error) {
    console.log('Erreur verification mises a jour:', error);
  }
}

// Show update modal
function showUpdateModal(update) {
  currentUpdateInfo = update;
  newVersion.textContent = update.version;
  releaseNotes.textContent = update.releaseNotes || '';

  // Reset modal state
  updateNotification.classList.remove('hidden');
  updateProgress.classList.add('hidden');
  updateComplete.classList.add('hidden');
  updateError.classList.add('hidden');

  // Hide "later" button for mandatory updates
  if (update.isMandatory) {
    btnLater.classList.add('hidden');
    updateModalTitle.textContent = 'Mise a jour obligatoire';
  } else {
    btnLater.classList.remove('hidden');
    updateModalTitle.textContent = 'Mise a jour disponible';
  }

  updateModal.classList.remove('hidden');
}

// Hide update modal
function hideUpdateModal() {
  updateModal.classList.add('hidden');
}

// Show download progress
function showDownloadProgress() {
  updateNotification.classList.add('hidden');
  updateProgress.classList.remove('hidden');
  updateComplete.classList.add('hidden');
  updateError.classList.add('hidden');
  progressBar.style.width = '0%';
  progressPercent.textContent = '0%';
  progressSize.textContent = '';
}

// Show download complete
function showDownloadComplete() {
  updateNotification.classList.add('hidden');
  updateProgress.classList.add('hidden');
  updateComplete.classList.remove('hidden');
  updateError.classList.add('hidden');
}

// Show download error
function showDownloadError(message) {
  updateNotification.classList.add('hidden');
  updateProgress.classList.add('hidden');
  updateComplete.classList.add('hidden');
  updateError.classList.remove('hidden');
  updateErrorMessage.textContent = message;
}

// Format file size
function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

// Handle download update
async function handleDownloadUpdate() {
  showDownloadProgress();
  addLog('Telechargement de la mise a jour...', 'info');

  try {
    const result = await window.electronAPI.downloadUpdate();

    if (!result.success) {
      throw new Error(result.error);
    }
  } catch (error) {
    addLog(`Erreur telechargement: ${error.message}`, 'error');
    showDownloadError(error.message);
  }
}

// Handle install update
async function handleInstallUpdate() {
  addLog('Installation de la mise a jour...', 'info');

  try {
    const result = await window.electronAPI.installUpdate();

    if (!result.success) {
      throw new Error(result.error);
    }
  } catch (error) {
    addLog(`Erreur installation: ${error.message}`, 'error');
    showDownloadError(error.message);
  }
}

// Sync stats with license server
async function syncStats() {
  try {
    await window.electronAPI.syncStats();
  } catch (error) {
    console.log('Erreur sync stats:', error);
  }
}

// Setup button event listeners
function setupEventListeners() {
  btnStartStop.addEventListener('click', handleStartStop);
  btnRestart.addEventListener('click', handleRestart);
  btnClearLogs.addEventListener('click', clearLogs);
  btnDataFolder.addEventListener('click', () => window.electronAPI.openDataFolder());
  btnResetLicense.addEventListener('click', handleResetLicense);
  btnQuit.addEventListener('click', handleQuit);

  // Update modal buttons
  btnLater.addEventListener('click', hideUpdateModal);
  btnDownloadUpdate.addEventListener('click', handleDownloadUpdate);
  btnInstallLater.addEventListener('click', hideUpdateModal);
  btnInstallNow.addEventListener('click', handleInstallUpdate);
  btnCloseError.addEventListener('click', hideUpdateModal);
  btnRetryDownload.addEventListener('click', handleDownloadUpdate);
}

// Setup server event listeners
function setupServerEvents() {
  window.electronAPI.onServerStarted((data) => {
    setServerRunning(true, data.ips, data.port, data.external);
    if (data.external) {
      addLog('Serveur externe detecte sur le port ' + data.port, 'success');
    } else {
      addLog('Serveur demarre avec succes', 'success');
    }
  });

  window.electronAPI.onServerStopped(() => {
    setServerRunning(false);
    addLog('Serveur arrete', 'info');
  });

  window.electronAPI.onServerLog((message) => {
    // Filter out noisy logs
    if (message.trim() && !message.includes('PRAGMA') && !message.includes('verbose')) {
      addLog(message.trim());
    }
  });

  window.electronAPI.onServerError((error) => {
    addLog(error, 'error');
  });

  window.electronAPI.onUpdateAvailable((data) => {
    addLog(`Nouvelle version disponible: v${data.version}`, 'info');
    currentUpdateInfo = data;
  });

  // Update download events
  window.electronAPI.onUpdateDownloadStarted((data) => {
    addLog(`Debut du telechargement: v${data.version}`, 'info');
    showDownloadProgress();
  });

  window.electronAPI.onUpdateDownloadProgress((data) => {
    progressBar.style.width = `${data.progress}%`;
    progressPercent.textContent = `${data.progress}%`;
    if (data.total) {
      progressSize.textContent = `${formatBytes(data.downloaded)} / ${formatBytes(data.total)}`;
    }
  });

  window.electronAPI.onUpdateDownloadComplete((data) => {
    addLog(`Telechargement termine: v${data.version}`, 'success');
    showDownloadComplete();
  });

  window.electronAPI.onUpdateDownloadError((data) => {
    addLog(`Erreur telechargement: ${data.error}`, 'error');
    showDownloadError(data.error);
  });

  window.electronAPI.onUpdateInstalling((data) => {
    progressStatus.textContent = data.message;
    addLog(data.message, 'info');
  });

  window.electronAPI.onUpdateInstallError((data) => {
    addLog(`Erreur installation: ${data.error}`, 'error');
    showDownloadError(data.error);
  });

  window.electronAPI.onLicenseError((error) => {
    addLog(`Erreur licence: ${error}`, 'error');
  });
}

// Handle start/stop button
async function handleStartStop() {
  if (isLoading) return;

  setLoading(true);

  try {
    if (isServerRunning) {
      addLog('Arret du serveur...', 'info');
      const result = await window.electronAPI.stopServer();
      if (!result.success) {
        throw new Error(result.error);
      }
    } else {
      addLog('Demarrage du serveur...', 'info');
      const result = await window.electronAPI.startServer();
      if (!result.success) {
        throw new Error(result.error);
      }
    }
  } catch (error) {
    addLog(`Erreur: ${error.message}`, 'error');
  } finally {
    setLoading(false);
  }
}

// Handle restart
async function handleRestart() {
  if (isLoading || !isServerRunning) return;

  setLoading(true);
  addLog('Redemarrage du serveur...', 'info');

  try {
    const result = await window.electronAPI.restartServer();
    if (!result.success) {
      throw new Error(result.error);
    }
  } catch (error) {
    addLog(`Erreur: ${error.message}`, 'error');
  } finally {
    setLoading(false);
  }
}

// Handle quit
async function handleQuit() {
  if (isServerRunning) {
    const confirmed = confirm('Le serveur est en cours d\'execution. Voulez-vous vraiment quitter?');
    if (!confirmed) return;
  }
  await window.electronAPI.quitApp();
}

// Handle reset license
async function handleResetLicense() {
  const confirmed = confirm('Voulez-vous vraiment changer de licence?\nVous devrez entrer une nouvelle cle de licence.');
  if (!confirmed) return;

  try {
    // Clear the cached license
    await window.electronAPI.clearLicense();

    // Reset current license
    currentLicense = null;

    // Clear the input field
    licenseKeyInput.value = '';
    licenseError.textContent = '';

    // Show the license screen
    showLicenseScreen();

    addLog('Licence reinitialise - Entrez une nouvelle cle', 'info');
  } catch (error) {
    console.error('Erreur lors de la reinitialisation de la licence:', error);
    addLog('Erreur: ' + error.message, 'error');
  }
}

// Set server running state
function setServerRunning(running, ips = [], port = 3000, external = false) {
  isServerRunning = running;
  isExternalServer = external;

  if (running) {
    statusIndicator.className = 'status-indicator running';
    if (external) {
      statusText.textContent = 'Serveur detecte (externe)';
      btnText.textContent = 'Connecte';
      btnStartStop.disabled = true;
      btnRestart.disabled = true;
    } else {
      statusText.textContent = 'Serveur en cours d\'execution';
      btnText.textContent = 'Arreter';
      btnStartStop.disabled = false;
      btnRestart.disabled = false;
    }
    btnIcon.innerHTML = '<rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect>';
    btnStartStop.classList.remove('btn-primary');
    btnStartStop.classList.add('btn-secondary');
    connectionCard.style.display = 'block';

    // Update IP list
    updateIPList(ips, port);
  } else {
    statusIndicator.className = 'status-indicator stopped';
    statusText.textContent = 'Serveur arrete';
    btnText.textContent = 'Demarrer';
    btnIcon.innerHTML = '<polygon points="5 3 19 12 5 21 5 3"></polygon>';
    btnStartStop.classList.remove('btn-secondary');
    btnStartStop.classList.add('btn-primary');
    btnStartStop.disabled = false;
    btnRestart.disabled = true;
    connectionCard.style.display = 'none';
  }
}

// Set loading state
function setLoading(loading) {
  isLoading = loading;
  btnStartStop.disabled = loading;
  btnRestart.disabled = loading || !isServerRunning;

  if (loading) {
    statusIndicator.className = 'status-indicator loading';
    statusText.textContent = 'Chargement...';
  }
}

// Update IP list
function updateIPList(ips, port) {
  ipList.innerHTML = '';

  if (ips.length === 0) {
    ipList.innerHTML = '<div class="ip-item"><span class="ip-item-address">Aucune adresse IP trouvee</span></div>';
    return;
  }

  // Use first IP for QR code
  const primaryIP = ips[0].address;
  const url = `http://${primaryIP}:${port}`;

  ips.forEach((ip, index) => {
    const fullUrl = `http://${ip.address}:${port}`;
    const item = document.createElement('div');
    item.className = 'ip-item';
    item.innerHTML = `
      <div>
        <div class="ip-item-name">${ip.name}</div>
        <div class="ip-item-address">${fullUrl}</div>
      </div>
      <button class="btn btn-secondary ip-item-copy" onclick="copyToClipboard('${fullUrl}')">
        Copier
      </button>
    `;
    ipList.appendChild(item);
  });

  // Generate QR code
  generateQRCode(url);
  qrUrl.textContent = url;
}

// Copy to clipboard
window.copyToClipboard = async function(text) {
  try {
    await navigator.clipboard.writeText(text);
    addLog(`Copie: ${text}`, 'success');
  } catch (error) {
    console.error('Erreur de copie:', error);
  }
};

// Generate QR code (simple implementation)
function generateQRCode(url) {
  // Simple QR code placeholder - in production, use a QR library
  const ctx = qrCanvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 150, 150);

  ctx.fillStyle = '#000000';
  ctx.font = '12px Arial';
  ctx.textAlign = 'center';
  ctx.fillText('QR Code', 75, 70);
  ctx.fillText(url.substring(0, 20), 75, 90);

  // Note: Pour un vrai QR code, integrer une librairie comme qrcode.js
}

// Add log entry
function addLog(message, type = 'default') {
  const now = new Date();
  const time = now.toLocaleTimeString('fr-FR');

  const entry = document.createElement('div');
  entry.className = `log-entry log-${type}`;
  entry.innerHTML = `
    <span class="log-time">${time}</span>
    <span class="log-message">${escapeHtml(message)}</span>
  `;

  logsContainer.appendChild(entry);
  logsContainer.scrollTop = logsContainer.scrollHeight;

  // Limit log entries
  while (logsContainer.children.length > 100) {
    logsContainer.removeChild(logsContainer.firstChild);
  }
}

// Clear logs
function clearLogs() {
  logsContainer.innerHTML = '';
  addLog('Journaux effaces', 'info');
}

// Escape HTML
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// ==================== TAB NAVIGATION ====================

// Tab Elements
const tabServer = document.getElementById('tabServer');
const tabAdmin = document.getElementById('tabAdmin');
const serverContent = document.getElementById('serverContent');
const adminContent = document.getElementById('adminContent');
const adminWebview = document.getElementById('adminWebview');
const adminLoading = document.getElementById('adminLoading');
const adminOffline = document.getElementById('adminOffline');
const btnGoToServer = document.getElementById('btnGoToServer');
const btnRefreshAdmin = document.getElementById('btnRefreshAdmin');

let currentTab = 'server';
let adminLoaded = false;

// Switch tab
function switchTab(tab) {
  currentTab = tab;

  // Update tab buttons
  tabServer.classList.toggle('active', tab === 'server');
  tabAdmin.classList.toggle('active', tab === 'admin');

  // Update tab content
  serverContent.classList.toggle('active', tab === 'server');
  adminContent.classList.toggle('active', tab === 'admin');

  // Show/hide refresh button
  btnRefreshAdmin.style.display = tab === 'admin' ? 'flex' : 'none';

  // Load admin if switching to admin tab
  if (tab === 'admin') {
    loadAdminInterface();
  }
}

// Load admin interface
function loadAdminInterface() {
  if (!isServerRunning) {
    // Show offline message
    adminLoading.classList.add('hidden');
    adminOffline.classList.remove('hidden');
    adminWebview.classList.add('hidden');
    return;
  }

  // Show loading
  adminLoading.classList.remove('hidden');
  adminOffline.classList.add('hidden');
  adminWebview.classList.add('hidden');

  // Determine admin URL
  const adminUrl = `http://localhost:${serverPort.textContent || 3000}/admin/`;

  // Set webview source
  if (!adminLoaded || adminWebview.src !== adminUrl) {
    adminWebview.src = adminUrl;
  }

  // Handle webview events
  adminWebview.addEventListener('did-start-loading', () => {
    adminLoading.classList.remove('hidden');
    adminWebview.classList.add('hidden');
  });

  adminWebview.addEventListener('did-finish-load', () => {
    adminLoading.classList.add('hidden');
    adminOffline.classList.add('hidden');
    adminWebview.classList.remove('hidden');
    adminLoaded = true;
  });

  adminWebview.addEventListener('did-fail-load', (event) => {
    console.error('Admin webview failed to load:', event);
    adminLoading.classList.add('hidden');
    adminOffline.classList.remove('hidden');
    adminWebview.classList.add('hidden');
    adminLoaded = false;
  });
}

// Setup tab event listeners
function setupTabListeners() {
  tabServer.addEventListener('click', () => switchTab('server'));
  tabAdmin.addEventListener('click', () => switchTab('admin'));

  btnGoToServer.addEventListener('click', () => switchTab('server'));

  btnRefreshAdmin.addEventListener('click', () => {
    adminLoaded = false;
    loadAdminInterface();
  });
}

// Override setServerRunning to handle admin tab
const originalSetServerRunning = setServerRunning;
setServerRunning = function(running, ips = [], port = 3000, external = false) {
  originalSetServerRunning(running, ips, port, external);

  // If admin tab is active and server state changed, refresh admin
  if (currentTab === 'admin') {
    adminLoaded = false;
    loadAdminInterface();
  }
};

// Initialize tabs after main init
const originalInitMainApp = initMainApp;
initMainApp = async function() {
  await originalInitMainApp();
  setupTabListeners();
};

// Start initialization
init();
