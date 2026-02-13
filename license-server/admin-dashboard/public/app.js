/**
 * Serveur Pro - Admin Dashboard App
 */

const API_URL = window.location.origin;

// Force clear invalid tokens on load
(function() {
  const token = localStorage.getItem('authToken');
  if (token) {
    // Verify token is valid JSON Web Token format
    const parts = token.split('.');
    if (parts.length !== 3) {
      console.log('Invalid token format, clearing...');
      localStorage.removeItem('authToken');
    }
  }
})();

let authToken = localStorage.getItem('authToken');
let currentAdmin = null;

// Elements
const loginScreen = document.getElementById('loginScreen');
const dashboard = document.getElementById('dashboard');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');
const btnLogout = document.getElementById('btnLogout');
const pageTitle = document.getElementById('pageTitle');
const adminName = document.getElementById('adminName');
const modal = document.getElementById('modal');
const modalTitle = document.getElementById('modalTitle');
const modalBody = document.getElementById('modalBody');
const modalClose = document.getElementById('modalClose');

// Initialize
async function init() {
  console.log('Initialisation du dashboard...');
  console.log('Token existant:', authToken ? 'Oui' : 'Non');

  if (authToken) {
    try {
      console.log('Vérification du token...');
      const response = await apiCall('/api/admin/verify');
      currentAdmin = response.admin;
      console.log('Token valide, affichage du dashboard');
      showDashboard();
    } catch (error) {
      console.log('Token invalide, nettoyage et affichage login');
      localStorage.removeItem('authToken');
      authToken = null;
      showLogin();
    }
  } else {
    console.log('Pas de token, affichage login');
    showLogin();
  }

  setupEventListeners();
  console.log('Initialisation terminée');
}

// Setup Event Listeners
function setupEventListeners() {
  // Login form
  loginForm.addEventListener('submit', handleLogin);

  // Logout
  btnLogout.addEventListener('click', handleLogout);

  // Navigation
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      const page = item.dataset.page;
      navigateTo(page);
    });
  });

  // Modal close
  modalClose.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  // Restaurant actions
  document.getElementById('btnAddRestaurant')?.addEventListener('click', showAddRestaurantModal);
  document.getElementById('restaurantSearch')?.addEventListener('input', debounce(loadRestaurants, 300));

  // License search
  document.getElementById('licenseSearch')?.addEventListener('input', debounce(loadLicenses, 300));

  // Version
  document.getElementById('btnAddVersion')?.addEventListener('click', showAddVersionModal);

  // Password form
  document.getElementById('passwordForm')?.addEventListener('submit', handleChangePassword);

  // Profile form
  document.getElementById('profileForm')?.addEventListener('submit', handleProfileUpdate);
}

// API Call helper
async function apiCall(endpoint, options = {}) {
  console.log('API Call:', endpoint);

  const headers = {
    'Content-Type': 'application/json',
    ...options.headers
  };

  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  try {
    const response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers
    });

    const data = await response.json();
    console.log('API Response:', endpoint, response.status);

    if (!response.ok) {
      throw new Error(data.error || 'Erreur API');
    }

    return data;
  } catch (error) {
    console.error('API Error:', endpoint, error);
    throw error;
  }
}

// Login
async function handleLogin(e) {
  e.preventDefault();
  loginError.textContent = '';

  const submitBtn = e.target.querySelector('button[type="submit"]');
  const originalText = submitBtn.textContent;
  submitBtn.disabled = true;
  submitBtn.textContent = 'Connexion...';

  const username = document.getElementById('username').value;
  const password = document.getElementById('password').value;

  console.log('Tentative de connexion pour:', username);

  try {
    const response = await apiCall('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });

    console.log('Connexion réussie:', response);
    authToken = response.token;
    currentAdmin = response.admin;
    localStorage.setItem('authToken', authToken);
    showDashboard();
  } catch (error) {
    console.error('Erreur de connexion:', error);
    loginError.textContent = error.message;
    submitBtn.disabled = false;
    submitBtn.textContent = originalText;
  }
}

// Logout
function handleLogout() {
  authToken = null;
  currentAdmin = null;
  localStorage.removeItem('authToken');
  showLogin();
}

// Show Login
function showLogin() {
  loginScreen.classList.remove('hidden');
  dashboard.classList.add('hidden');
}

// Show Dashboard
function showDashboard() {
  loginScreen.classList.add('hidden');
  dashboard.classList.remove('hidden');
  adminName.textContent = currentAdmin?.fullName || currentAdmin?.username || 'Admin';
  navigateTo('dashboard');
}

// Navigate to page
function navigateTo(page) {
  // Update nav
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.page === page);
  });

  // Update title
  const titles = {
    dashboard: 'Dashboard',
    restaurants: 'Etablissements',
    licenses: 'Licences',
    payments: 'Paiements',
    versions: 'Versions',
    settings: 'Parametres'
  };
  pageTitle.textContent = titles[page] || page;

  // Show page
  document.querySelectorAll('.page').forEach(p => p.classList.add('hidden'));
  document.getElementById(`${page}Page`)?.classList.remove('hidden');

  // Load page data
  switch (page) {
    case 'dashboard':
      loadDashboardStats();
      break;
    case 'restaurants':
      loadRestaurants();
      break;
    case 'licenses':
      loadLicenses();
      break;
    case 'payments':
      loadPayments();
      break;
    case 'versions':
      loadVersions();
      break;
    case 'settings':
      loadProfile();
      break;
  }
}

// Load Dashboard Stats
async function loadDashboardStats() {
  try {
    const stats = await apiCall('/api/stats/dashboard');

    // Update stat cards
    document.getElementById('statRestaurants').textContent = stats.overview.totalRestaurants;
    document.getElementById('statLicenses').textContent = stats.overview.activeLicenses;
    document.getElementById('statExpiring').textContent = stats.overview.expiringSoon;
    document.getElementById('statRevenue').textContent = formatCurrency(stats.revenue.monthly);

    // Charts
    renderPlanChart(stats.licensesByPlan);
    renderCountryChart(stats.restaurantsByCountry);

    // Expiring licenses table
    renderExpiringLicenses(stats.expiringLicenses);
  } catch (error) {
    console.error('Erreur chargement stats:', error);
  }
}

// Render Plan Chart
function renderPlanChart(data) {
  const ctx = document.getElementById('chartPlans').getContext('2d');

  if (window.planChart) {
    window.planChart.destroy();
  }

  window.planChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: data.map(d => d.plan.charAt(0).toUpperCase() + d.plan.slice(1)),
      datasets: [{
        data: data.map(d => d.count),
        backgroundColor: ['#6366f1', '#22c55e', '#f59e0b']
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: '#94a3b8' }
        }
      }
    }
  });
}

// Render Country Chart
function renderCountryChart(data) {
  const ctx = document.getElementById('chartCountries').getContext('2d');

  if (window.countryChart) {
    window.countryChart.destroy();
  }

  window.countryChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: data.map(d => d.country || 'Non defini'),
      datasets: [{
        data: data.map(d => d.count),
        backgroundColor: '#6366f1'
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { display: false }
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: { color: '#94a3b8' },
          grid: { color: '#334155' }
        },
        x: {
          ticks: { color: '#94a3b8' },
          grid: { display: false }
        }
      }
    }
  });
}

// Render Expiring Licenses
function renderExpiringLicenses(licenses) {
  const tbody = document.getElementById('expiringLicensesTable');
  tbody.innerHTML = licenses.length === 0
    ? '<tr><td colspan="5" style="text-align:center;color:var(--text-secondary)">Aucune licence expirant bientot</td></tr>'
    : licenses.map(l => `
      <tr>
        <td>${l.restaurant_name}</td>
        <td><span class="license-key">${l.license_key}</span></td>
        <td><span class="badge badge-${getPlanBadgeClass(l.plan)}">${l.plan}</span></td>
        <td>${formatDate(l.expiration_date)}</td>
        <td>
          <button class="btn btn-sm btn-success" onclick="renewLicense('${l.id}')">Renouveler</button>
        </td>
      </tr>
    `).join('');
}

// Load Restaurants
async function loadRestaurants() {
  try {
    const search = document.getElementById('restaurantSearch')?.value || '';
    const restaurants = await apiCall(`/api/restaurants?search=${encodeURIComponent(search)}&includeInactive=true`);

    const tbody = document.getElementById('restaurantsTable');
    tbody.innerHTML = restaurants.length === 0
      ? '<tr><td colspan="7" style="text-align:center;color:var(--text-secondary)">Aucun etablissement</td></tr>'
      : restaurants.map(r => {
        const typeInfo = ESTABLISHMENT_TYPES[r.establishment_type] || ESTABLISHMENT_TYPES.restaurant;
        return `
        <tr>
          <td><span title="${typeInfo.label}">${typeInfo.icon}</span></td>
          <td><strong>${r.name}</strong></td>
          <td>${r.owner_name}</td>
          <td>${r.country || '-'}</td>
          <td>${r.active_license_count || 0} / ${r.license_count || 0}</td>
          <td>
            <span class="badge ${r.is_active ? 'badge-success' : 'badge-danger'}">
              ${r.is_active ? 'Actif' : 'Bloque'}
            </span>
          </td>
          <td>
            <div class="action-buttons">
              <button class="btn btn-sm btn-secondary" onclick="viewRestaurant('${r.id}')">Voir</button>
              ${r.is_active
                ? `<button class="btn btn-sm btn-warning" onclick="blockRestaurant('${r.id}')">Bloquer</button>`
                : `<button class="btn btn-sm btn-success" onclick="unblockRestaurant('${r.id}')">Debloquer</button>`
              }
              <button class="btn btn-sm btn-danger" onclick="deleteRestaurant('${r.id}', '${r.name.replace(/'/g, "\\'")}')">Supprimer</button>
            </div>
          </td>
        </tr>
      `}).join('');
  } catch (error) {
    console.error('Erreur chargement restaurants:', error);
  }
}

// Load Licenses
async function loadLicenses() {
  try {
    const licenses = await apiCall('/api/licenses');

    const tbody = document.getElementById('licensesTable');
    tbody.innerHTML = licenses.length === 0
      ? '<tr><td colspan="6" style="text-align:center;color:var(--text-secondary)">Aucune licence</td></tr>'
      : licenses.map(l => `
        <tr>
          <td>
            <span class="license-key">${l.license_key}</span>
            <button class="copy-btn" onclick="copyToClipboard('${l.license_key}')">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
              </svg>
            </button>
          </td>
          <td>${l.restaurant_name}</td>
          <td><span class="badge badge-${getPlanBadgeClass(l.plan)}">${l.plan}</span></td>
          <td><span class="badge badge-${getStatusBadgeClass(l.status)}">${l.status}</span></td>
          <td>${formatDate(l.expiration_date)}</td>
          <td>
            <div class="action-buttons">
              ${l.status === 'active'
                ? `<button class="btn btn-sm btn-warning" onclick="suspendLicense('${l.id}')">Suspendre</button>`
                : l.status === 'suspended'
                  ? `<button class="btn btn-sm btn-success" onclick="activateLicense('${l.id}')">Activer</button>`
                  : ''
              }
              <button class="btn btn-sm btn-success" onclick="renewLicense('${l.id}')">Renouveler</button>
              <button class="btn btn-sm btn-secondary" onclick="transferLicense('${l.id}')">Transferer</button>
            </div>
          </td>
        </tr>
      `).join('');
  } catch (error) {
    console.error('Erreur chargement licences:', error);
  }
}

// Load Payments
async function loadPayments() {
  try {
    const { getDatabase } = await import('./database.js').catch(() => null);
    // For now, show empty state as payments need to be implemented
    const tbody = document.getElementById('paymentsTable');
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-secondary)">Aucun paiement enregistre</td></tr>';
  } catch (error) {
    console.error('Erreur chargement paiements:', error);
  }
}

// Load Versions
async function loadVersions() {
  try {
    const versions = await apiCall('/api/updates/versions');

    const tbody = document.getElementById('versionsTable');
    tbody.innerHTML = versions.length === 0
      ? '<tr><td colspan="5" style="text-align:center;color:var(--text-secondary)">Aucune version</td></tr>'
      : versions.map(v => `
        <tr>
          <td><strong>v${v.version}</strong></td>
          <td>${v.platform}</td>
          <td>${formatDate(v.created_at)}</td>
          <td>
            <span class="badge ${v.is_active ? 'badge-success' : 'badge-secondary'}">
              ${v.is_active ? 'Active' : 'Inactive'}
            </span>
            ${v.is_mandatory ? '<span class="badge badge-warning">Obligatoire</span>' : ''}
          </td>
          <td>
            <div class="action-buttons">
              <button class="btn btn-sm btn-secondary" onclick="toggleVersion('${v.id}')">
                ${v.is_active ? 'Desactiver' : 'Activer'}
              </button>
              <button class="btn btn-sm btn-danger" onclick="deleteVersion('${v.id}')">Supprimer</button>
            </div>
          </td>
        </tr>
      `).join('');
  } catch (error) {
    console.error('Erreur chargement versions:', error);
  }
}

// Modal Functions
function openModal(title, content) {
  modalTitle.textContent = title;
  modalBody.innerHTML = content;
  modal.classList.remove('hidden');
}

function closeModal() {
  modal.classList.add('hidden');
}

// Types d'établissements disponibles
const ESTABLISHMENT_TYPES = {
  restaurant: { label: 'Restaurant', icon: '🍽️' },
  bar: { label: 'Bar', icon: '🍺' },
  nightclub: { label: 'Boîte de nuit', icon: '🎉' },
  shisha_lounge: { label: 'Shisha Lounge', icon: '💨' },
  cafe: { label: 'Café', icon: '☕' },
  fast_food: { label: 'Fast Food', icon: '🍔' },
  hotel_restaurant: { label: 'Restaurant d\'hôtel', icon: '🏨' },
  other: { label: 'Autre', icon: '🏪' }
};

// Générer les options du select pour les types d'établissements
function getEstablishmentTypeOptions(selected = 'restaurant') {
  return Object.entries(ESTABLISHMENT_TYPES)
    .map(([value, { label, icon }]) =>
      `<option value="${value}" ${value === selected ? 'selected' : ''}>${icon} ${label}</option>`
    ).join('');
}

// Show Add Restaurant Modal
function showAddRestaurantModal() {
  openModal('Nouvel Etablissement', `
    <form id="addRestaurantForm">
      <h4 style="margin-bottom: 1rem; color: var(--primary);">Informations de l'Etablissement</h4>
      <div class="form-row">
        <div class="form-group">
          <label>Type d'etablissement *</label>
          <select name="establishmentType" required>
            ${getEstablishmentTypeOptions()}
          </select>
        </div>
        <div class="form-group">
          <label>Nom de l'etablissement *</label>
          <input type="text" name="name" required>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Proprietaire *</label>
          <input type="text" name="ownerName" required>
        </div>
        <div class="form-group">
          <label>Email</label>
          <input type="email" name="email">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Telephone</label>
          <input type="tel" name="phone">
        </div>
        <div class="form-group">
          <label>Pays</label>
          <input type="text" name="country" placeholder="Ex: Guinee, Senegal, Maroc...">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Ville</label>
          <input type="text" name="city">
        </div>
        <div class="form-group">
          <label>Devise</label>
          <select name="currency">
            <option value="GNF">GNF - Franc Guineen</option>
            <option value="XOF">XOF - Franc CFA (BCEAO)</option>
            <option value="XAF">XAF - Franc CFA (BEAC)</option>
            <option value="EUR">EUR - Euro</option>
            <option value="USD">USD - Dollar US</option>
            <option value="MAD">MAD - Dirham Marocain</option>
          </select>
        </div>
      </div>
      <div class="form-group">
        <label>Adresse</label>
        <textarea name="address" rows="2"></textarea>
      </div>

      <hr style="border-color: var(--border); margin: 1.5rem 0;">
      <h4 style="margin-bottom: 1rem; color: var(--primary);">Identifiants Admin du Restaurant *</h4>
      <p style="font-size: 0.875rem; color: var(--text-secondary); margin-bottom: 1rem;">
        Ces identifiants seront utilises par le restaurant pour se connecter a son systeme.
      </p>
      <div class="form-row">
        <div class="form-group">
          <label>Nom d'utilisateur Admin *</label>
          <input type="text" name="adminUsername" required placeholder="Ex: admin_restaurant1" minlength="3">
        </div>
        <div class="form-group">
          <label>Mot de passe Admin *</label>
          <input type="password" name="adminPassword" required placeholder="Min. 6 caracteres" minlength="6">
        </div>
      </div>

      <hr style="border-color: var(--border); margin: 1.5rem 0;">
      <h4 style="margin-bottom: 1rem; color: var(--primary);">Licence</h4>
      <div class="form-row">
        <div class="form-group">
          <label>Plan</label>
          <select name="plan">
            <option value="basic">Basic (5 utilisateurs)</option>
            <option value="pro">Pro (15 utilisateurs)</option>
            <option value="enterprise">Enterprise (Illimite)</option>
          </select>
        </div>
        <div class="form-group">
          <label>Duree (mois)</label>
          <select name="durationMonths">
            <option value="1">1 mois</option>
            <option value="3">3 mois</option>
            <option value="6">6 mois</option>
            <option value="12" selected>12 mois</option>
          </select>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Annuler</button>
        <button type="submit" class="btn btn-primary">Creer</button>
      </div>
    </form>
  `);

  document.getElementById('addRestaurantForm').addEventListener('submit', handleAddRestaurant);
}

// Handle Add Restaurant
async function handleAddRestaurant(e) {
  e.preventDefault();
  const form = e.target;
  const formData = new FormData(form);

  const establishmentType = formData.get('establishmentType');
  const typeInfo = ESTABLISHMENT_TYPES[establishmentType] || ESTABLISHMENT_TYPES.restaurant;

  const data = {
    name: formData.get('name'),
    ownerName: formData.get('ownerName'),
    establishmentType: establishmentType,
    email: formData.get('email'),
    phone: formData.get('phone'),
    country: formData.get('country'),
    city: formData.get('city'),
    address: formData.get('address'),
    currency: formData.get('currency'),
    adminUsername: formData.get('adminUsername'),
    adminPassword: formData.get('adminPassword'),
    plan: formData.get('plan'),
    durationMonths: parseInt(formData.get('durationMonths'))
  };

  try {
    const result = await apiCall('/api/restaurants/with-license', {
      method: 'POST',
      body: JSON.stringify(data)
    });

    closeModal();
    loadRestaurants();

    // Show license key and admin credentials
    openModal('Etablissement Cree avec Succes', `
      <div class="info-box">
        <h4 style="color: var(--success); margin-bottom: 1rem;">${typeInfo.icon} Etablissement cree!</h4>
        <p><strong>Type:</strong> ${typeInfo.label}</p>
        <p><strong>Nom:</strong> ${result.restaurant.name}</p>
        <p><strong>Devise:</strong> ${data.currency}</p>

        <hr style="border-color: var(--border); margin: 1rem 0;">

        <h4 style="margin-bottom: 0.5rem;">Cle de Licence</h4>
        <p style="font-size: 1.25rem; font-family: monospace; text-align: center; margin: 1rem 0; padding: 0.75rem; background: var(--bg-dark); border-radius: 0.5rem; color: var(--primary);">
          ${result.license.licenseKey}
        </p>
        <p style="text-align: center;">
          <button class="btn btn-primary btn-sm" onclick="copyToClipboard('${result.license.licenseKey}'); alert('Cle copiee!')">
            Copier la cle
          </button>
        </p>

        <hr style="border-color: var(--border); margin: 1rem 0;">

        <h4 style="margin-bottom: 0.5rem;">Identifiants Admin</h4>
        <p><strong>Nom d'utilisateur:</strong> <code style="background: var(--bg-dark); padding: 0.25rem 0.5rem; border-radius: 0.25rem;">${result.restaurant.adminUsername}</code></p>
        <p><strong>Mot de passe:</strong> <code style="background: var(--bg-dark); padding: 0.25rem 0.5rem; border-radius: 0.25rem;">${data.adminPassword}</code></p>

        <div style="margin-top: 1.5rem; padding: 1rem; background: rgba(34, 197, 94, 0.1); border-radius: 0.5rem; border: 1px solid rgba(34, 197, 94, 0.3);">
          <p style="font-size: 0.875rem; margin: 0;">
            <strong>Instructions pour le client:</strong><br>
            1. Installer l'application sur son serveur<br>
            2. Activer avec la cle de licence ci-dessus<br>
            3. Se connecter avec les identifiants admin
          </p>
        </div>
      </div>
    `);
  } catch (error) {
    alert('Erreur: ' + error.message);
  }
}

// View Restaurant
async function viewRestaurant(id) {
  try {
    const r = await apiCall(`/api/restaurants/${id}`);
    const typeInfo = ESTABLISHMENT_TYPES[r.establishment_type] || ESTABLISHMENT_TYPES.restaurant;

    openModal(`${typeInfo.icon} ${r.name}`, `
      <div class="info-box">
        <p><strong>Type:</strong> ${typeInfo.icon} ${typeInfo.label}</p>
        <p><strong>Proprietaire:</strong> ${r.owner_name}</p>
        <p><strong>Email:</strong> ${r.email || '-'}</p>
        <p><strong>Telephone:</strong> ${r.phone || '-'}</p>
        <p><strong>Pays:</strong> ${r.country || '-'}</p>
        <p><strong>Ville:</strong> ${r.city || '-'}</p>
        <p><strong>Devise:</strong> ${r.currency || 'GNF'}</p>
        <p><strong>Cree le:</strong> ${formatDate(r.created_at)}</p>
      </div>

      <h4 style="margin: 1.5rem 0 1rem;">Identifiants Admin</h4>
      <div class="info-box">
        <p><strong>Username:</strong> <code style="background: var(--bg-dark); padding: 0.25rem 0.5rem; border-radius: 0.25rem;">${r.admin_username || 'Non configure'}</code></p>
        <p style="margin-top: 0.5rem;">
          <button class="btn btn-sm btn-secondary" onclick="showEditAdminCredentials('${r.id}', '${r.admin_username || ''}')">
            Modifier les identifiants
          </button>
        </p>
      </div>

      <h4 style="margin: 1.5rem 0 1rem;">Licences (${r.licenses?.length || 0})</h4>
      ${r.licenses?.map(l => `
        <div style="background: var(--bg-dark); padding: 1rem; border-radius: 0.5rem; margin-bottom: 0.5rem;">
          <p><strong>Cle:</strong> <span class="license-key">${l.license_key}</span>
            <button class="copy-btn" onclick="copyToClipboard('${l.license_key}')">Copier</button>
          </p>
          <p><strong>Plan:</strong> ${l.plan} | <strong>Statut:</strong> ${l.status}</p>
          <p><strong>Expire:</strong> ${formatDate(l.expiration_date)}</p>
          ${l.hardware_id ? `<p><strong>Hardware ID:</strong> ${l.hardware_id.substring(0, 20)}...</p>` : '<p><em>Non active</em></p>'}
        </div>
      `).join('') || '<p style="color: var(--text-secondary)">Aucune licence</p>'}

      ${r.latestStats ? `
        <h4 style="margin: 1.5rem 0 1rem;">Statistiques</h4>
        <div class="info-box">
          <p><strong>Commandes:</strong> ${r.latestStats.total_orders}</p>
          <p><strong>Revenus:</strong> ${formatCurrency(r.latestStats.total_revenue)}</p>
          <p><strong>Utilisateurs:</strong> ${r.latestStats.total_users}</p>
          <p><strong>Version:</strong> ${r.latestStats.app_version || '-'}</p>
          <p><strong>Derniere sync:</strong> ${formatDate(r.latestStats.last_sync)}</p>
        </div>
      ` : ''}

      <div class="modal-footer">
        <button class="btn btn-secondary" onclick="showEditRestaurant('${r.id}')">Modifier Infos</button>
        <button class="btn btn-primary" onclick="addLicenseToRestaurant('${r.id}')">+ Ajouter Licence</button>
      </div>
    `);
  } catch (error) {
    alert('Erreur: ' + error.message);
  }
}

// Show Edit Admin Credentials Modal
function showEditAdminCredentials(restaurantId, currentUsername) {
  openModal('Modifier les Identifiants Admin', `
    <form id="editAdminForm">
      <p style="font-size: 0.875rem; color: var(--text-secondary); margin-bottom: 1rem;">
        Ces modifications seront synchronisees automatiquement avec le serveur de l'etablissement.
      </p>
      <div class="form-group">
        <label>Nom d'utilisateur Admin *</label>
        <input type="text" name="adminUsername" value="${currentUsername}" required minlength="3">
      </div>
      <div class="form-group">
        <label>Nouveau Mot de passe</label>
        <input type="password" name="adminPassword" placeholder="Laisser vide pour ne pas changer" minlength="6">
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" onclick="viewRestaurant('${restaurantId}')">Annuler</button>
        <button type="submit" class="btn btn-primary">Enregistrer</button>
      </div>
    </form>
  `);

  document.getElementById('editAdminForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);

    const data = {
      adminUsername: formData.get('adminUsername')
    };

    const password = formData.get('adminPassword');
    if (password && password.length >= 6) {
      data.adminPassword = password;
    } else if (password && password.length > 0) {
      alert('Le mot de passe doit contenir au moins 6 caracteres');
      return;
    }

    try {
      await apiCall(`/api/restaurants/${restaurantId}`, {
        method: 'PUT',
        body: JSON.stringify(data)
      });

      alert('Identifiants mis a jour! Les changements seront synchronises lors de la prochaine connexion de l\'etablissement.');
      viewRestaurant(restaurantId);
    } catch (error) {
      alert('Erreur: ' + error.message);
    }
  });
}

// Show Edit Restaurant Modal
async function showEditRestaurant(restaurantId) {
  try {
    const r = await apiCall(`/api/restaurants/${restaurantId}`);
    const typeInfo = ESTABLISHMENT_TYPES[r.establishment_type] || ESTABLISHMENT_TYPES.restaurant;

    openModal(`Modifier: ${typeInfo.icon} ${r.name}`, `
      <form id="editRestaurantForm">
        <div class="form-row">
          <div class="form-group">
            <label>Type d'etablissement</label>
            <select name="establishmentType">
              ${getEstablishmentTypeOptions(r.establishment_type || 'restaurant')}
            </select>
          </div>
          <div class="form-group">
            <label>Nom *</label>
            <input type="text" name="name" value="${r.name || ''}" required>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Proprietaire *</label>
            <input type="text" name="ownerName" value="${r.owner_name || ''}" required>
          </div>
          <div class="form-group">
            <label>Email</label>
            <input type="email" name="email" value="${r.email || ''}">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Telephone</label>
            <input type="tel" name="phone" value="${r.phone || ''}">
          </div>
          <div class="form-group">
            <label>Pays</label>
            <input type="text" name="country" value="${r.country || ''}">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Ville</label>
            <input type="text" name="city" value="${r.city || ''}">
          </div>
          <div class="form-group">
            <label>Devise</label>
            <select name="currency">
              <option value="GNF" ${r.currency === 'GNF' ? 'selected' : ''}>GNF - Franc Guineen</option>
              <option value="XOF" ${r.currency === 'XOF' ? 'selected' : ''}>XOF - Franc CFA (BCEAO)</option>
              <option value="XAF" ${r.currency === 'XAF' ? 'selected' : ''}>XAF - Franc CFA (BEAC)</option>
              <option value="EUR" ${r.currency === 'EUR' ? 'selected' : ''}>EUR - Euro</option>
              <option value="USD" ${r.currency === 'USD' ? 'selected' : ''}>USD - Dollar US</option>
              <option value="MAD" ${r.currency === 'MAD' ? 'selected' : ''}>MAD - Dirham Marocain</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>Adresse</label>
          <textarea name="address" rows="2">${r.address || ''}</textarea>
        </div>
        <div style="margin-top: 1rem; padding: 0.75rem; background: rgba(99, 102, 241, 0.1); border-radius: 0.5rem; border: 1px solid rgba(99, 102, 241, 0.3);">
          <p style="font-size: 0.875rem; margin: 0; color: var(--text-secondary);">
            <strong>Note:</strong> Ces modifications seront synchronisees automatiquement avec le serveur de l'etablissement lors de sa prochaine connexion.
          </p>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" onclick="viewRestaurant('${restaurantId}')">Annuler</button>
          <button type="submit" class="btn btn-primary">Enregistrer</button>
        </div>
      </form>
    `);

    document.getElementById('editRestaurantForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const formData = new FormData(e.target);

      const data = {
        name: formData.get('name'),
        ownerName: formData.get('ownerName'),
        establishmentType: formData.get('establishmentType'),
        email: formData.get('email'),
        phone: formData.get('phone'),
        country: formData.get('country'),
        city: formData.get('city'),
        address: formData.get('address'),
        currency: formData.get('currency')
      };

      try {
        await apiCall(`/api/restaurants/${restaurantId}`, {
          method: 'PUT',
          body: JSON.stringify(data)
        });

        alert('Etablissement mis a jour! Les changements seront synchronises lors de la prochaine connexion.');
        loadRestaurants();
        closeModal();
      } catch (error) {
        alert('Erreur: ' + error.message);
      }
    });
  } catch (error) {
    alert('Erreur: ' + error.message);
  }
}

// Block Restaurant
async function blockRestaurant(id) {
  if (!confirm('Bloquer cet etablissement? Toutes ses licences seront desactivees.')) return;

  try {
    await apiCall(`/api/restaurants/${id}/block`, { method: 'POST' });
    loadRestaurants();
  } catch (error) {
    alert('Erreur: ' + error.message);
  }
}

// Unblock Restaurant
async function unblockRestaurant(id) {
  try {
    await apiCall(`/api/restaurants/${id}/unblock`, { method: 'POST' });
    loadRestaurants();
  } catch (error) {
    alert('Erreur: ' + error.message);
  }
}

// Delete Restaurant
async function deleteRestaurant(id, name) {
  // Première confirmation
  if (!confirm(`Voulez-vous vraiment supprimer l'etablissement "${name}" ?`)) {
    return;
  }

  // Deuxième confirmation pour les données
  if (!confirm(
    `⚠️ ATTENTION: Cette action est IRREVERSIBLE!\n\n` +
    `Toutes les données seront supprimées:\n` +
    `- Licences\n` +
    `- Statistiques\n` +
    `- Paiements\n` +
    `- Historique\n\n` +
    `Confirmer la suppression définitive ?`
  )) {
    return;
  }

  try {
    const result = await apiCall(`/api/restaurants/${id}`, { method: 'DELETE' });
    console.log('Suppression réussie:', result);
    loadRestaurants();
    loadDashboardStats();
    alert('Etablissement supprime avec succes!');
  } catch (error) {
    console.error('Erreur suppression:', error);
    alert('Erreur: ' + error.message);
  }
}

// Add License to Restaurant
async function addLicenseToRestaurant(restaurantId) {
  closeModal();

  openModal('Nouvelle Licence', `
    <form id="addLicenseForm">
      <input type="hidden" name="restaurantId" value="${restaurantId}">
      <div class="form-row">
        <div class="form-group">
          <label>Plan</label>
          <select name="plan">
            <option value="basic">Basic</option>
            <option value="pro">Pro</option>
            <option value="enterprise">Enterprise</option>
          </select>
        </div>
        <div class="form-group">
          <label>Duree (mois)</label>
          <select name="durationMonths">
            <option value="1">1 mois</option>
            <option value="3">3 mois</option>
            <option value="6">6 mois</option>
            <option value="12" selected>12 mois</option>
          </select>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Annuler</button>
        <button type="submit" class="btn btn-primary">Creer</button>
      </div>
    </form>
  `);

  document.getElementById('addLicenseForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);

    try {
      const result = await apiCall(`/api/restaurants/${formData.get('restaurantId')}/licenses`, {
        method: 'POST',
        body: JSON.stringify({
          plan: formData.get('plan'),
          durationMonths: parseInt(formData.get('durationMonths'))
        })
      });

      closeModal();
      openModal('Licence Creee', `
        <div class="info-box">
          <p style="font-size: 1.5rem; font-family: monospace; text-align: center; color: var(--primary);">
            ${result.licenseKey}
          </p>
          <p style="text-align: center; margin-top: 1rem;">
            <button class="btn btn-primary" onclick="copyToClipboard('${result.licenseKey}'); alert('Copie!')">Copier</button>
          </p>
        </div>
      `);
    } catch (error) {
      alert('Erreur: ' + error.message);
    }
  });
}

// License Actions
async function suspendLicense(id) {
  if (!confirm('Suspendre cette licence?')) return;
  try {
    await apiCall(`/api/licenses/${id}/suspend`, { method: 'POST' });
    loadLicenses();
  } catch (error) {
    alert('Erreur: ' + error.message);
  }
}

async function activateLicense(id) {
  try {
    await apiCall(`/api/licenses/${id}/activate`, { method: 'POST' });
    loadLicenses();
  } catch (error) {
    alert('Erreur: ' + error.message);
  }
}

async function renewLicense(id) {
  const months = prompt('Nombre de mois a ajouter:', '12');
  if (!months) return;

  try {
    await apiCall(`/api/licenses/${id}/renew`, {
      method: 'POST',
      body: JSON.stringify({ months: parseInt(months) })
    });
    loadLicenses();
    loadDashboardStats();
    alert('Licence renouvelee!');
  } catch (error) {
    alert('Erreur: ' + error.message);
  }
}

async function transferLicense(id) {
  if (!confirm('Reinitialiser cette licence pour permettre une activation sur un nouvel ordinateur?')) return;

  try {
    await apiCall(`/api/licenses/${id}/transfer`, { method: 'POST' });
    loadLicenses();
    alert('Licence reinitialisee, prete pour une nouvelle activation.');
  } catch (error) {
    alert('Erreur: ' + error.message);
  }
}

// Version functions
function showAddVersionModal() {
  openModal('Nouvelle Version', `
    <form id="addVersionForm" enctype="multipart/form-data">
      <div class="form-row">
        <div class="form-group">
          <label>Version *</label>
          <input type="text" name="version" placeholder="Ex: 1.2.0" required>
        </div>
        <div class="form-group">
          <label>Plateforme</label>
          <select name="platform">
            <option value="all">Toutes (Desktop)</option>
            <option value="windows">Windows</option>
            <option value="mac">macOS</option>
            <option value="linux">Linux</option>
            <option value="android">Android (Mobile)</option>
          </select>
        </div>
      </div>

      <div class="form-group">
        <label>Source du fichier</label>
        <div class="radio-group">
          <label class="radio-label">
            <input type="radio" name="sourceType" value="upload" checked onchange="toggleSourceType()">
            Uploader un fichier
          </label>
          <label class="radio-label">
            <input type="radio" name="sourceType" value="url" onchange="toggleSourceType()">
            URL externe
          </label>
        </div>
      </div>

      <div class="form-group" id="fileUploadGroup">
        <label>Fichier d'installation *</label>
        <input type="file" name="file" id="updateFile" accept=".dmg,.exe,.AppImage,.deb,.zip,.msi,.apk">
        <small class="form-help">Formats acceptes: .dmg, .exe, .AppImage, .deb, .apk, .zip, .msi (max 500MB)</small>
      </div>

      <div class="form-group hidden" id="urlGroup">
        <label>URL de telechargement</label>
        <input type="url" name="downloadUrl" placeholder="https://...">
      </div>

      <div class="form-group">
        <label>Notes de version</label>
        <textarea name="releaseNotes" rows="4" placeholder="- Nouvelle fonctionnalite..."></textarea>
      </div>

      <div class="form-group">
        <label>
          <input type="checkbox" name="isMandatory"> Mise a jour obligatoire
        </label>
      </div>

      <div id="uploadProgress" class="upload-progress hidden">
        <div class="progress-bar-container">
          <div class="progress-bar" id="uploadProgressBar" style="width: 0%"></div>
        </div>
        <span id="uploadProgressText">0%</span>
      </div>

      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Annuler</button>
        <button type="submit" class="btn btn-primary" id="btnPublish">Publier</button>
      </div>
    </form>
  `);

  document.getElementById('addVersionForm').addEventListener('submit', handleVersionSubmit);
}

// Toggle entre upload et URL
function toggleSourceType() {
  const sourceType = document.querySelector('input[name="sourceType"]:checked').value;
  const fileGroup = document.getElementById('fileUploadGroup');
  const urlGroup = document.getElementById('urlGroup');

  if (sourceType === 'upload') {
    fileGroup.classList.remove('hidden');
    urlGroup.classList.add('hidden');
  } else {
    fileGroup.classList.add('hidden');
    urlGroup.classList.remove('hidden');
  }
}

// Gestion de la soumission du formulaire de version
async function handleVersionSubmit(e) {
  e.preventDefault();
  const form = e.target;
  const sourceType = document.querySelector('input[name="sourceType"]:checked').value;
  const btnPublish = document.getElementById('btnPublish');

  btnPublish.disabled = true;
  btnPublish.textContent = 'Publication...';

  try {
    if (sourceType === 'upload') {
      // Upload avec fichier
      const fileInput = document.getElementById('updateFile');
      if (!fileInput.files.length) {
        throw new Error('Veuillez selectionner un fichier');
      }

      const formData = new FormData();
      formData.append('file', fileInput.files[0]);
      formData.append('version', form.version.value);
      formData.append('platform', form.platform.value);
      formData.append('releaseNotes', form.releaseNotes.value);
      formData.append('isMandatory', form.isMandatory.checked);

      // Upload avec progression
      await uploadWithProgress('/api/updates/upload', formData);
    } else {
      // URL externe
      await apiCall('/api/updates/versions', {
        method: 'POST',
        body: JSON.stringify({
          version: form.version.value,
          platform: form.platform.value,
          downloadUrl: form.downloadUrl.value,
          releaseNotes: form.releaseNotes.value,
          isMandatory: form.isMandatory.checked
        })
      });
    }

    closeModal();
    loadVersions();
  } catch (error) {
    alert('Erreur: ' + error.message);
    btnPublish.disabled = false;
    btnPublish.textContent = 'Publier';
  }
}

// Upload avec barre de progression
function uploadWithProgress(url, formData) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const progressDiv = document.getElementById('uploadProgress');
    const progressBar = document.getElementById('uploadProgressBar');
    const progressText = document.getElementById('uploadProgressText');

    progressDiv.classList.remove('hidden');

    xhr.upload.addEventListener('progress', (e) => {
      if (e.lengthComputable) {
        const percent = Math.round((e.loaded / e.total) * 100);
        progressBar.style.width = `${percent}%`;
        progressText.textContent = `${percent}%`;
      }
    });

    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const response = JSON.parse(xhr.responseText);
          resolve(response);
        } catch (e) {
          resolve(xhr.responseText);
        }
      } else {
        try {
          const error = JSON.parse(xhr.responseText);
          reject(new Error(error.error || 'Erreur upload'));
        } catch (e) {
          reject(new Error('Erreur upload'));
        }
      }
    });

    xhr.addEventListener('error', () => {
      reject(new Error('Erreur reseau'));
    });

    xhr.open('POST', `${API_URL}${url}`);
    if (authToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${authToken}`);
    }
    xhr.send(formData);
  });
}

async function toggleVersion(id) {
  try {
    await apiCall(`/api/updates/versions/${id}/toggle`, { method: 'POST' });
    loadVersions();
  } catch (error) {
    alert('Erreur: ' + error.message);
  }
}

async function deleteVersion(id) {
  if (!confirm('Supprimer cette version?')) return;
  try {
    await apiCall(`/api/updates/versions/${id}`, { method: 'DELETE' });
    loadVersions();
  } catch (error) {
    alert('Erreur: ' + error.message);
  }
}

// Load Profile
function loadProfile() {
  if (currentAdmin) {
    document.getElementById('profileUsername').value = currentAdmin.username || '';
    document.getElementById('profileFullName').value = currentAdmin.fullName || '';
    document.getElementById('profileEmail').value = currentAdmin.email || '';
  }
}

// Handle Profile Update
async function handleProfileUpdate(e) {
  e.preventDefault();

  const username = document.getElementById('profileUsername').value;
  const fullName = document.getElementById('profileFullName').value;
  const email = document.getElementById('profileEmail').value;

  try {
    const result = await apiCall('/api/admin/profile', {
      method: 'PUT',
      body: JSON.stringify({ username, fullName, email })
    });

    // Mettre à jour les données locales
    currentAdmin = result.admin;
    adminName.textContent = currentAdmin.fullName || currentAdmin.username || 'Admin';

    alert('Profil mis a jour avec succes');
  } catch (error) {
    alert('Erreur: ' + error.message);
  }
}

// Change Password
async function handleChangePassword(e) {
  e.preventDefault();

  const currentPassword = document.getElementById('currentPassword').value;
  const newPassword = document.getElementById('newPassword').value;
  const confirmPassword = document.getElementById('confirmPassword').value;

  if (newPassword !== confirmPassword) {
    alert('Les mots de passe ne correspondent pas');
    return;
  }

  if (newPassword.length < 6) {
    alert('Le mot de passe doit contenir au moins 6 caracteres');
    return;
  }

  try {
    await apiCall('/api/admin/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword })
    });
    alert('Mot de passe change avec succes');
    e.target.reset();
  } catch (error) {
    alert('Erreur: ' + error.message);
  }
}

// Utility Functions
function formatDate(timestamp) {
  if (!timestamp) return '-';
  return new Date(timestamp).toLocaleDateString('fr-FR', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

function formatCurrency(amount) {
  return new Intl.NumberFormat('fr-GN', {
    style: 'currency',
    currency: 'GNF',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(amount || 0);
}

function getPlanBadgeClass(plan) {
  switch (plan) {
    case 'enterprise': return 'warning';
    case 'pro': return 'success';
    default: return 'secondary';
  }
}

function getStatusBadgeClass(status) {
  switch (status) {
    case 'active': return 'success';
    case 'expired': return 'danger';
    case 'suspended': return 'warning';
    default: return 'secondary';
  }
}

function copyToClipboard(text) {
  navigator.clipboard.writeText(text);
}

function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

// Make functions available globally
window.viewRestaurant = viewRestaurant;
window.blockRestaurant = blockRestaurant;
window.unblockRestaurant = unblockRestaurant;
window.deleteRestaurant = deleteRestaurant;
window.addLicenseToRestaurant = addLicenseToRestaurant;
window.showEditAdminCredentials = showEditAdminCredentials;
window.showEditRestaurant = showEditRestaurant;
window.suspendLicense = suspendLicense;
window.activateLicense = activateLicense;
window.renewLicense = renewLicense;
window.transferLicense = transferLicense;
window.toggleVersion = toggleVersion;
window.deleteVersion = deleteVersion;
window.copyToClipboard = copyToClipboard;
window.closeModal = closeModal;

// Initialize
init();
