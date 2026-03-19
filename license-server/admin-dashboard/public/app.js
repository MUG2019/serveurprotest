/**
 * Serveur Pro - Admin Dashboard App
 */

const API_URL = window.location.origin;

// Toggle Password Visibility
function togglePassword(inputId, button) {
  const input = document.getElementById(inputId);
  if (!input) return;

  if (input.type === 'password') {
    input.type = 'text';
    button.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
      <line x1="1" y1="1" x2="23" y2="23"></line>
    </svg>`;
  } else {
    input.type = 'password';
    button.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
      <circle cx="12" cy="12" r="3"></circle>
    </svg>`;
  }
}

// Toggle Mobile Sidebar
function toggleSidebar() {
  const sidebar = document.querySelector('.sidebar');
  const overlay = document.getElementById('sidebarOverlay');

  if (sidebar && overlay) {
    sidebar.classList.toggle('open');
    overlay.classList.toggle('active');
  }
}

// Close sidebar when navigating (mobile)
function closeSidebarOnMobile() {
  if (window.innerWidth <= 768) {
    const sidebar = document.querySelector('.sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    if (sidebar && overlay) {
      sidebar.classList.remove('open');
      overlay.classList.remove('active');
    }
  }
}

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

  // Subscription filter
  document.getElementById('subscriptionFilter')?.addEventListener('change', loadRestaurants);

  // Subscription stats clickable filters
  document.querySelectorAll('.sub-stat').forEach(stat => {
    stat.addEventListener('click', () => {
      const filter = stat.dataset.filter;
      const filterSelect = document.getElementById('subscriptionFilter');
      if (filterSelect) {
        filterSelect.value = filter;
        loadRestaurants();
      }
      // Highlight selected stat
      document.querySelectorAll('.sub-stat').forEach(s => s.classList.remove('selected'));
      stat.classList.add('selected');
    });
  });

  // License search removed - using max_devices now

  // Version
  document.getElementById('btnAddVersion')?.addEventListener('click', showAddVersionModal);

  // Payments
  document.getElementById('btnAddPayment')?.addEventListener('click', () => showAddPaymentModal());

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

    // Gerer les erreurs reseau et CORS
    let data;
    try {
      data = await response.json();
    } catch (parseError) {
      console.error('Erreur parsing JSON:', parseError);
      throw new Error('Erreur de communication avec le serveur');
    }

    console.log('API Response:', endpoint, response.status);

    if (!response.ok) {
      // Token expire - deconnecter
      if (response.status === 401) {
        console.log('Token expire, deconnexion...');
        localStorage.removeItem('authToken');
        authToken = null;
        showLogin();
        throw new Error('Session expiree, veuillez vous reconnecter');
      }
      throw new Error(data.error || `Erreur ${response.status}`);
    }

    return data;
  } catch (error) {
    console.error('API Error:', endpoint, error);
    // Erreur reseau
    if (error.name === 'TypeError' && error.message.includes('fetch')) {
      throw new Error('Impossible de contacter le serveur. Verifiez votre connexion.');
    }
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
  // Close mobile sidebar
  closeSidebarOnMobile();

  // Update nav
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.page === page);
  });

  // Update title
  const titles = {
    dashboard: 'Dashboard',
    restaurants: 'Etablissements',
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
    const stats = await apiCall('/api/admin/dashboard');

    // Update stat cards
    document.getElementById('statRestaurants').textContent = stats.overview?.totalRestaurants || 0;
    document.getElementById('statDevices').textContent = stats.overview?.activeDevices || 0;
    document.getElementById('statActiveRestaurants').textContent = stats.overview?.activeToday || 0;
    document.getElementById('statRevenue').textContent = formatCurrency(stats.revenue?.monthly || 0);

    // Charts
    renderTypeChart(stats.restaurantsByType || []);
    renderCountryChart(stats.restaurantsByCountry || []);

    // Recent restaurants table
    renderRecentRestaurants(stats.recentRestaurants || []);
  } catch (error) {
    console.error('Erreur chargement stats:', error);
    // Afficher des valeurs par defaut en cas d'erreur
    document.getElementById('statRestaurants').textContent = '-';
    document.getElementById('statDevices').textContent = '-';
    document.getElementById('statActiveRestaurants').textContent = '-';
    document.getElementById('statRevenue').textContent = '-';
  }
}

// Render Type Chart (by establishment type)
function renderTypeChart(data) {
  const ctx = document.getElementById('chartTypes').getContext('2d');

  if (window.typeChart) {
    window.typeChart.destroy();
  }

  // Map type to labels
  const typeLabels = {
    restaurant: 'Restaurant',
    bar: 'Bar',
    nightclub: 'Boite de nuit',
    shisha_lounge: 'Shisha Lounge',
    cafe: 'Cafe',
    fast_food: 'Fast Food',
    hotel_restaurant: 'Hotel Restaurant',
    other: 'Autre'
  };

  window.typeChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: data.map(d => typeLabels[d.type] || d.type || 'Non defini'),
      datasets: [{
        data: data.map(d => d.count),
        backgroundColor: ['#6366f1', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#84cc16']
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

// Render Recent Restaurants
function renderRecentRestaurants(restaurants) {
  const tbody = document.getElementById('recentRestaurantsTable');
  tbody.innerHTML = restaurants.length === 0
    ? '<tr><td colspan="5" style="text-align:center;color:var(--text-secondary)">Aucun etablissement recent</td></tr>'
    : restaurants.map(r => {
      const typeInfo = ESTABLISHMENT_TYPES[r.establishment_type] || ESTABLISHMENT_TYPES.restaurant;
      return `
        <tr>
          <td><span title="${typeInfo.label}">${typeInfo.icon}</span></td>
          <td><strong>${r.name}</strong></td>
          <td>${r.owner_name || '-'}</td>
          <td>${r.country || '-'}</td>
          <td>${formatDate(r.created_at)}</td>
        </tr>
      `;
    }).join('');
}

// Load Subscription Stats
async function loadSubscriptionStats() {
  try {
    const stats = await apiCall('/api/admin/subscription-stats');
    document.getElementById('subStatActive').textContent = stats.active || 0;
    document.getElementById('subStatExpiring').textContent = stats.expiringSoon || 0;
    document.getElementById('subStatExpired').textContent = stats.expired || 0;
    document.getElementById('subStatNeverPaid').textContent = stats.neverPaid || 0;
  } catch (error) {
    console.error('Erreur chargement stats abonnements:', error);
  }
}

// Get subscription badge HTML
function getSubscriptionBadge(status, daysRemaining) {
  const badges = {
    active: { label: 'Actif', icon: '●' },
    expiring_soon: { label: `Expire dans ${daysRemaining}j`, icon: '⚠' },
    expired: { label: 'Expire', icon: '✕' },
    never_paid: { label: 'Jamais paye', icon: '○' }
  };
  const badge = badges[status] || badges.never_paid;
  return `<span class="subscription-badge ${status}">${badge.icon} ${badge.label}</span>`;
}

// Get subscription type label
function getSubscriptionTypeLabel(type) {
  const types = {
    monthly: '1 Mois',
    semi_annual: '6 Mois',
    annual: '1 An'
  };
  return types[type] || '-';
}

// Load Restaurants with subscription status
async function loadRestaurants() {
  try {
    const search = document.getElementById('restaurantSearch')?.value || '';
    const subscriptionFilter = document.getElementById('subscriptionFilter')?.value || '';

    // Charger les stats d'abonnement
    loadSubscriptionStats();

    // Utiliser la nouvelle route avec les statuts d'abonnement
    let url = `/api/admin/restaurants-subscriptions?search=${encodeURIComponent(search)}`;
    if (subscriptionFilter) {
      url += `&subscriptionStatus=${subscriptionFilter}`;
    }

    const restaurants = await apiCall(url);

    const tbody = document.getElementById('restaurantsTable');
    tbody.innerHTML = restaurants.length === 0
      ? '<tr><td colspan="8" style="text-align:center;color:var(--text-secondary)">Aucun etablissement</td></tr>'
      : restaurants.map(r => {
        const typeInfo = ESTABLISHMENT_TYPES[r.establishment_type] || ESTABLISHMENT_TYPES.restaurant;
        const subscriptionStatus = r.subscription_status || 'never_paid';
        const daysRemaining = r.days_remaining;

        // Formater la date d'expiration
        let expirationText = '-';
        if (r.subscription_end) {
          const expDate = new Date(r.subscription_end);
          expirationText = expDate.toLocaleDateString('fr-FR');
          if (daysRemaining !== null && daysRemaining <= 7 && daysRemaining > 0) {
            expirationText += ` <span class="days-remaining warning">(${daysRemaining}j)</span>`;
          } else if (daysRemaining !== null && daysRemaining <= 0) {
            expirationText = `<span class="days-remaining urgent">${expDate.toLocaleDateString('fr-FR')}</span>`;
          }
        }

        return `
        <tr>
          <td><span title="${typeInfo.label}">${typeInfo.icon}</span></td>
          <td><strong>${r.name}</strong></td>
          <td>${r.owner_name}</td>
          <td>${r.country || '-'}</td>
          <td>
            ${r.subscription_type
              ? `<span class="subscription-type ${r.subscription_type}">${getSubscriptionTypeLabel(r.subscription_type)}</span>`
              : '-'
            }
          </td>
          <td>${expirationText}</td>
          <td>${getSubscriptionBadge(subscriptionStatus, daysRemaining)}</td>
          <td>
            <div class="action-buttons">
              <button class="btn btn-sm btn-secondary" onclick="viewRestaurant('${r.id}')">Voir</button>
              <button class="btn btn-sm btn-primary" onclick="showAddPaymentForRestaurant('${r.id}', '${r.name.replace(/'/g, "\\'")}')">Payer</button>
              ${r.is_active
                ? `<button class="btn btn-sm btn-warning" onclick="blockRestaurant('${r.id}')">Bloquer</button>`
                : `<button class="btn btn-sm btn-success" onclick="unblockRestaurant('${r.id}')">Debloquer</button>`
              }
            </div>
          </td>
        </tr>
      `}).join('');
  } catch (error) {
    console.error('Erreur chargement restaurants:', error);
  }
}

// Show Edit Max Devices Modal
function showEditMaxDevices(restaurantId, currentMax) {
  openModal('Modifier le Nombre d\'Appareils', `
    <form id="editMaxDevicesForm">
      <p style="font-size: 0.875rem; color: var(--text-secondary); margin-bottom: 1rem;">
        Modifiez le nombre maximum d'appareils pouvant se connecter simultanement pour cet etablissement.
      </p>
      <div class="form-group">
        <label>Nombre max d'appareils</label>
        <select name="maxDevices">
          <option value="3" ${currentMax === 3 ? 'selected' : ''}>3 appareils</option>
          <option value="5" ${currentMax === 5 ? 'selected' : ''}>5 appareils</option>
          <option value="10" ${currentMax === 10 ? 'selected' : ''}>10 appareils</option>
          <option value="20" ${currentMax === 20 ? 'selected' : ''}>20 appareils</option>
          <option value="50" ${currentMax === 50 ? 'selected' : ''}>50 appareils</option>
          <option value="999" ${currentMax >= 999 ? 'selected' : ''}>Illimite</option>
        </select>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" onclick="viewRestaurant('${restaurantId}')">Annuler</button>
        <button type="submit" class="btn btn-primary">Enregistrer</button>
      </div>
    </form>
  `);

  document.getElementById('editMaxDevicesForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);

    try {
      await apiCall(`/api/restaurants/${restaurantId}/max-devices`, {
        method: 'PATCH',
        body: JSON.stringify({
          maxDevices: parseInt(formData.get('maxDevices'))
        })
      });

      alert('Nombre d\'appareils mis a jour!');
      viewRestaurant(restaurantId);
    } catch (error) {
      alert('Erreur: ' + error.message);
    }
  });
}

// Load Payments with subscription info
async function loadPayments() {
  try {
    const payments = await apiCall('/api/admin/payments');
    const tbody = document.getElementById('paymentsTable');

    if (!payments || payments.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-secondary)">Aucun paiement enregistre</td></tr>';
      return;
    }

    tbody.innerHTML = payments.map(p => {
      const startDate = p.subscription_start ? new Date(p.subscription_start).toLocaleDateString('fr-FR') : '-';
      const endDate = p.subscription_end ? new Date(p.subscription_end).toLocaleDateString('fr-FR') : '-';
      const subscriptionStatus = p.subscription_status || 'unknown';

      return `
        <tr>
          <td>${formatDate(p.created_at)}</td>
          <td>${p.restaurant_name || 'N/A'}</td>
          <td><strong>${formatCurrency(p.amount, p.currency)}</strong></td>
          <td>
            ${p.subscription_type
              ? `<span class="subscription-type ${p.subscription_type}">${getSubscriptionTypeLabel(p.subscription_type)}</span>`
              : '-'
            }
          </td>
          <td>${startDate}</td>
          <td>${endDate}</td>
          <td>${getSubscriptionBadge(subscriptionStatus, p.days_remaining)}</td>
        </tr>
      `;
    }).join('');
  } catch (error) {
    console.error('Erreur chargement paiements:', error);
    const tbody = document.getElementById('paymentsTable');
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--danger)">Erreur de chargement</td></tr>';
  }
}

function getPaymentMethodLabel(method) {
  const labels = {
    cash: 'Espèces',
    card: 'Carte bancaire',
    transfer: 'Virement',
    mobile: 'Mobile Money',
    check: 'Chèque',
    other: 'Autre'
  };
  return labels[method] || method || 'N/A';
}

// Modal pour enregistrer un paiement
async function showAddPaymentModal(preselectedRestaurantId = null, preselectedRestaurantName = null) {
  // Charger la liste des restaurants
  let restaurants = [];
  try {
    restaurants = await apiCall('/api/restaurants');
  } catch (e) {
    console.error('Erreur chargement restaurants:', e);
  }

  const restaurantOptions = restaurants.map(r =>
    `<option value="${r.id}" ${r.id === preselectedRestaurantId ? 'selected' : ''}>${r.name} (${r.owner_name || 'N/A'})</option>`
  ).join('');

  openModal('Enregistrer un Paiement', `
    <form id="addPaymentForm">
      <div class="form-group">
        <label>Etablissement *</label>
        <select name="restaurantId" required ${preselectedRestaurantId ? 'disabled' : ''}>
          <option value="">-- Selectionner --</option>
          ${restaurantOptions}
        </select>
        ${preselectedRestaurantId ? `<input type="hidden" name="restaurantId" value="${preselectedRestaurantId}">` : ''}
      </div>

      <div class="form-group">
        <label>Duree de l'abonnement *</label>
        <div class="subscription-options">
          <div class="subscription-option" data-value="monthly" onclick="selectSubscription(this)">
            <div class="duration">1</div>
            <div class="label">Mois</div>
          </div>
          <div class="subscription-option selected" data-value="semi_annual" onclick="selectSubscription(this)">
            <div class="duration">6</div>
            <div class="label">Mois</div>
            <div class="discount">Recommande</div>
          </div>
          <div class="subscription-option" data-value="annual" onclick="selectSubscription(this)">
            <div class="duration">12</div>
            <div class="label">Mois</div>
            <div class="discount">Meilleure offre</div>
          </div>
        </div>
        <input type="hidden" name="subscriptionType" id="subscriptionTypeInput" value="semi_annual">
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Montant *</label>
          <input type="number" name="amount" required min="0" step="0.01" placeholder="0.00">
        </div>
        <div class="form-group">
          <label>Devise</label>
          <select name="currency">
            <option value="EUR">EUR</option>
            <option value="USD">USD</option>
            <option value="XOF">XOF (CFA)</option>
            <option value="GNF" selected>GNF</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Methode de paiement</label>
          <select name="paymentMethod">
            <option value="cash">Especes</option>
            <option value="card">Carte bancaire</option>
            <option value="transfer">Virement</option>
            <option value="mobile">Mobile Money</option>
            <option value="check">Cheque</option>
            <option value="other">Autre</option>
          </select>
        </div>
        <div class="form-group">
          <label>Statut</label>
          <select name="status">
            <option value="completed">Complete</option>
            <option value="pending">En attente</option>
          </select>
        </div>
      </div>
      <div class="form-group">
        <label>Reference</label>
        <input type="text" name="paymentReference" placeholder="N de transaction, cheque, etc.">
      </div>
      <div class="form-group">
        <label>Notes</label>
        <textarea name="notes" rows="2" placeholder="Notes additionnelles..."></textarea>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Annuler</button>
        <button type="submit" class="btn btn-primary">Enregistrer le paiement</button>
      </div>
    </form>
  `);

  document.getElementById('addPaymentForm').addEventListener('submit', handleAddPayment);
}

// Fonction pour payer directement un restaurant
function showAddPaymentForRestaurant(restaurantId, restaurantName) {
  showAddPaymentModal(restaurantId, restaurantName);
}

// Selectionner le type d'abonnement
function selectSubscription(element) {
  document.querySelectorAll('.subscription-option').forEach(el => el.classList.remove('selected'));
  element.classList.add('selected');
  document.getElementById('subscriptionTypeInput').value = element.dataset.value;
}

async function handleAddPayment(e) {
  e.preventDefault();
  const form = e.target;
  const formData = new FormData(form);
  const submitBtn = form.querySelector('button[type="submit"]');

  submitBtn.disabled = true;
  submitBtn.textContent = 'Enregistrement...';

  try {
    const subscriptionType = formData.get('subscriptionType') || 'semi_annual';
    const result = await apiCall('/api/admin/payments', {
      method: 'POST',
      body: JSON.stringify({
        restaurantId: formData.get('restaurantId'),
        amount: formData.get('amount'),
        currency: formData.get('currency'),
        paymentMethod: formData.get('paymentMethod'),
        paymentReference: formData.get('paymentReference'),
        notes: formData.get('notes'),
        status: formData.get('status'),
        subscriptionType: subscriptionType
      })
    });

    closeModal();
    loadPayments();
    loadRestaurants();
    loadDashboardStats();

    // Afficher un message de confirmation avec les dates
    const startDate = new Date(result.payment.subscriptionStart).toLocaleDateString('fr-FR');
    const endDate = new Date(result.payment.subscriptionEnd).toLocaleDateString('fr-FR');
    const durationLabels = { monthly: '1 mois', semi_annual: '6 mois', annual: '1 an' };

    alert(`Paiement enregistre avec succes!\n\nAbonnement: ${durationLabels[subscriptionType]}\nDebut: ${startDate}\nExpiration: ${endDate}`);
  } catch (error) {
    alert('Erreur: ' + error.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Enregistrer le paiement';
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
        Ces identifiants seront utilises pour se connecter sur l'App Mobile ET le Portail Web.
      </p>
      <div class="form-row">
        <div class="form-group">
          <label>Nom d'utilisateur Admin *</label>
          <input type="text" name="adminUsername" required placeholder="Ex: restaurant_paris" minlength="3">
        </div>
        <div class="form-group">
          <label>Mot de passe Admin *</label>
          <div class="password-wrapper">
            <input type="password" name="adminPassword" id="modalAdminPassword" required placeholder="Min. 6 caracteres" minlength="6">
            <button type="button" class="password-toggle" onclick="togglePassword('modalAdminPassword', this)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                <circle cx="12" cy="12" r="3"></circle>
              </svg>
            </button>
          </div>
        </div>
      </div>

      <hr style="border-color: var(--border); margin: 1.5rem 0;">
      <h4 style="margin-bottom: 1rem; color: var(--primary);">Configuration Abonnement</h4>
      <div class="form-row">
        <div class="form-group">
          <label>Nombre max d'utilisateurs *</label>
          <select name="maxUsers">
            <option value="4" selected>4 utilisateurs</option>
            <option value="6">6 utilisateurs</option>
            <option value="10">10 utilisateurs</option>
            <option value="15">15 utilisateurs</option>
            <option value="20">20 utilisateurs</option>
            <option value="50">50 utilisateurs</option>
            <option value="999">Illimite</option>
          </select>
        </div>
        <div class="form-group">
          <label>&nbsp;</label>
          <p style="font-size: 0.875rem; color: var(--text-secondary); margin-top: 0.5rem;">
            Limite d'utilisateurs pour cet etablissement (admin inclus, min. 4)
          </p>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Nombre max d'appareils</label>
          <select name="maxDevices">
            <option value="3">3 appareils</option>
            <option value="5" selected>5 appareils</option>
            <option value="10">10 appareils</option>
            <option value="20">20 appareils</option>
            <option value="999">Illimite</option>
          </select>
        </div>
        <div class="form-group">
          <label>&nbsp;</label>
          <p style="font-size: 0.875rem; color: var(--text-secondary); margin-top: 0.5rem;">
            Limite d'appareils connectes simultanement
          </p>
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
    maxDevices: parseInt(formData.get('maxDevices')),
    maxUsers: parseInt(formData.get('maxUsers')) || 4
  };

  try {
    const result = await apiCall('/api/restaurants', {
      method: 'POST',
      body: JSON.stringify(data)
    });

    closeModal();
    loadRestaurants();

    // Show admin credentials (identifiants unifies)
    openModal('Etablissement Cree avec Succes', `
      <div class="info-box">
        <h4 style="color: var(--success); margin-bottom: 1rem;">${typeInfo.icon} Etablissement cree!</h4>
        <p><strong>Type:</strong> ${typeInfo.label}</p>
        <p><strong>Nom:</strong> ${result.name}</p>
        <p><strong>Devise:</strong> ${data.currency}</p>
        <p><strong>Max appareils:</strong> ${data.maxDevices}</p>

        <hr style="border-color: var(--border); margin: 1rem 0;">

        <h4 style="margin-bottom: 0.5rem;">Identifiants de Connexion</h4>
        <p style="font-size: 0.875rem; color: var(--text-secondary); margin-bottom: 0.75rem;">
          Ces identifiants fonctionnent pour <strong>l'application mobile</strong> ET le <strong>portail web</strong>:
        </p>
        <div style="background: var(--bg-dark); padding: 1rem; border-radius: 0.5rem; margin-bottom: 1rem;">
          <p style="margin-bottom: 0.5rem;"><strong>Email:</strong></p>
          <code style="display: block; padding: 0.5rem; background: var(--bg-card); border-radius: 0.25rem; font-size: 1.1rem;">${data.email || result.email}</code>
          <p style="margin: 0.75rem 0 0.5rem;"><strong>Mot de passe:</strong></p>
          <code style="display: block; padding: 0.5rem; background: var(--bg-card); border-radius: 0.25rem; font-size: 1.1rem;">${data.adminPassword}</code>
        </div>

        <div style="padding: 1rem; background: rgba(34, 197, 94, 0.1); border-radius: 0.5rem; border: 1px solid rgba(34, 197, 94, 0.3);">
          <p style="font-size: 0.875rem; margin: 0;">
            <strong>Instructions pour le client:</strong><br><br>
            <strong>Mobile:</strong> Ouvrir l'app > Mode Cloud > Se connecter avec email/mot de passe<br><br>
            <strong>Portail Web:</strong> Aller sur /portal > Se connecter avec email/mot de passe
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
    const maxDevices = r.max_devices || 5;
    const maxUsers = r.max_users || 4;

    // Fetch devices info
    let devicesInfo = { devices: [], activeDevices: 0 };
    try {
      devicesInfo = await apiCall(`/api/restaurants/${id}/devices`);
    } catch (e) {
      console.warn('Could not fetch devices info');
    }

    // Fetch users count
    let usersInfo = { currentUsers: 0, maxUsers: maxUsers };
    try {
      usersInfo = await apiCall(`/api/restaurants/${id}/users-count`);
    } catch (e) {
      console.warn('Could not fetch users count');
    }

    const userCountDisplay = usersInfo.currentUsers || 0;
    const userLimitReached = userCountDisplay >= maxUsers;

    openModal(`${typeInfo.icon} ${r.name}`, `
      <div class="info-box">
        <p><strong>Type:</strong> ${typeInfo.icon} ${typeInfo.label}</p>
        <p><strong>Proprietaire:</strong> ${r.owner_name}</p>
        <p><strong>Email:</strong> ${r.email || '-'}</p>
        <p><strong>Telephone:</strong> ${r.phone || '-'}</p>
        <p><strong>Pays:</strong> ${r.country || '-'}</p>
        <p><strong>Ville:</strong> ${r.city || '-'}</p>
        <p><strong>Devise:</strong> ${r.currency || 'GNF'}</p>
        <p><strong>Max appareils:</strong> ${maxDevices}</p>
        <p><strong>Utilisateurs:</strong>
          <span class="${userLimitReached ? 'text-warning' : ''}">${userCountDisplay} / ${maxUsers}</span>
          ${userLimitReached ? '<span class="badge badge-warning" style="margin-left: 0.5rem;">Limite atteinte</span>' : ''}
        </p>
        <p><strong>Cree le:</strong> ${formatDate(r.created_at)}</p>
      </div>

      <h4 style="margin: 1.5rem 0 1rem;">Identifiants Admin</h4>
      <div class="info-box">
        <p><strong>Email (connexion cloud):</strong> <code style="background: var(--bg-dark); padding: 0.25rem 0.5rem; border-radius: 0.25rem;">${r.email || 'Non configure'}</code></p>
        <p><strong>Username (portail web):</strong> <code style="background: var(--bg-dark); padding: 0.25rem 0.5rem; border-radius: 0.25rem;">${r.admin_username || 'Non configure'}</code></p>
        <p style="margin-top: 0.5rem;">
          <button class="btn btn-sm btn-secondary" onclick="showEditAdminCredentials('${r.id}', '${r.admin_username || ''}')">
            Modifier les identifiants
          </button>
        </p>
      </div>

      <h4 style="margin: 1.5rem 0 1rem;">Appareils Connectes (${devicesInfo.activeDevices || 0} / ${maxDevices})</h4>
      ${devicesInfo.devices?.length > 0 ? devicesInfo.devices.map(d => `
        <div style="background: var(--bg-dark); padding: 1rem; border-radius: 0.5rem; margin-bottom: 0.5rem;">
          <p><strong>${d.device_name || 'Appareil'}</strong> - ${d.device_type || 'mobile'}</p>
          <p style="font-size: 0.875rem; color: var(--text-secondary);">
            Utilisateur: ${d.user_name || '-'} | IP: ${d.ip_address || '-'}
          </p>
          <p style="font-size: 0.875rem; color: var(--text-secondary);">
            <span class="badge ${d.is_online ? 'badge-success' : 'badge-secondary'}">${d.is_online ? 'En ligne' : 'Hors ligne'}</span>
            Derniere activite: ${formatDate(d.last_ping)}
          </p>
        </div>
      `).join('') : '<p style="color: var(--text-secondary)">Aucun appareil connecte</p>'}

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
        <button class="btn btn-warning" onclick="showEditMaxDevices('${r.id}', ${maxDevices})">Modifier Max Appareils</button>
        <button class="btn btn-primary" onclick="showEditMaxUsers('${r.id}', ${maxUsers})">Modifier Max Utilisateurs</button>
      </div>
    `);
  } catch (error) {
    alert('Erreur: ' + error.message);
  }
}

// Show Edit Max Users Modal
function showEditMaxUsers(restaurantId, currentMax) {
  openModal('Modifier le Nombre d\'Utilisateurs', \`
    <form id="editMaxUsersForm">
      <p style="font-size: 0.875rem; color: var(--text-secondary); margin-bottom: 1rem;">
        Modifiez le nombre maximum d'utilisateurs pour cet etablissement (admin inclus).
      </p>
      <div class="form-group">
        <label>Nombre max d'utilisateurs</label>
        <select name="maxUsers">
          <option value="4" \${currentMax === 4 ? 'selected' : ''}>4 utilisateurs</option>
          <option value="6" \${currentMax === 6 ? 'selected' : ''}>6 utilisateurs</option>
          <option value="10" \${currentMax === 10 ? 'selected' : ''}>10 utilisateurs</option>
          <option value="15" \${currentMax === 15 ? 'selected' : ''}>15 utilisateurs</option>
          <option value="20" \${currentMax === 20 ? 'selected' : ''}>20 utilisateurs</option>
          <option value="50" \${currentMax === 50 ? 'selected' : ''}>50 utilisateurs</option>
          <option value="999" \${currentMax >= 999 ? 'selected' : ''}>Illimite</option>
        </select>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" onclick="viewRestaurant('\${restaurantId}')">Annuler</button>
        <button type="submit" class="btn btn-primary">Enregistrer</button>
      </div>
    </form>
  \`);

  document.getElementById('editMaxUsersForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);

    try {
      await apiCall(\`/api/restaurants/\${restaurantId}/max-users\`, {
        method: 'PATCH',
        body: JSON.stringify({
          maxUsers: parseInt(formData.get('maxUsers'))
        })
      });

      alert('Nombre d\\'utilisateurs mis a jour!');
      viewRestaurant(restaurantId);
    } catch (error) {
      alert('Erreur: ' + error.message);
    }
  });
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
        <div class="password-wrapper">
          <input type="password" name="adminPassword" id="editAdminPassword" placeholder="Laisser vide pour ne pas changer" minlength="6">
          <button type="button" class="password-toggle" onclick="togglePassword('editAdminPassword', this)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
              <circle cx="12" cy="12" r="3"></circle>
            </svg>
          </button>
        </div>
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

// License functions removed - using max_devices system now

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

function formatCurrency(amount, currency = 'GNF') {
  const currencyConfig = {
    GNF: { locale: 'fr-GN', decimals: 0 },
    XOF: { locale: 'fr-SN', decimals: 0 },
    EUR: { locale: 'fr-FR', decimals: 2 },
    USD: { locale: 'en-US', decimals: 2 }
  };
  const config = currencyConfig[currency] || currencyConfig.GNF;
  return new Intl.NumberFormat(config.locale, {
    style: 'currency',
    currency: currency || 'GNF',
    minimumFractionDigits: config.decimals,
    maximumFractionDigits: config.decimals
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
window.showEditAdminCredentials = showEditAdminCredentials;
window.showEditRestaurant = showEditRestaurant;
window.showEditMaxDevices = showEditMaxDevices;
window.showEditMaxUsers = showEditMaxUsers;
window.toggleVersion = toggleVersion;
window.deleteVersion = deleteVersion;
window.copyToClipboard = copyToClipboard;
window.closeModal = closeModal;

// Initialize
init();
