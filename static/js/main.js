/**
 * SCADA HMI - Main JavaScript
 * Gestion des interactions, API calls, et mise à jour temps réel
 * Version 3.0
 */

// ============================================
// CONSTANTES ET VARIABLES GLOBALES
// ============================================
let updateInterval = 5000;
let refreshTimer = null;
let currentUser = null;
let currentFilters = {
    priority: ['critical', 'warning'],
    acknowledged: 'pending'
};
let trendsChart = null;

// ============================================
// UTILITAIRES
// ============================================
function showNotification(message, type = 'info', timeout = 3500) {
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
        <div class="notification-icon">
            <i class="fas ${type === 'success' ? 'fa-check-circle' : type === 'danger' ? 'fa-exclamation-circle' : 'fa-info-circle'}"></i>
        </div>
        <div class="notification-content">
            <p>${message}</p>
        </div>
        <button class="notification-close">&times;</button>
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => notification.classList.add('show'), 10);
    
    notification.querySelector('.notification-close').addEventListener('click', () => {
        notification.classList.remove('show');
        setTimeout(() => notification.remove(), 300);
    });
    
    setTimeout(() => {
        notification.classList.remove('show');
        setTimeout(() => notification.remove(), 300);
    }, timeout);
}

function formatDate(date) {
    return new Date(date).toLocaleString('fr-FR');
}

function formatNumber(num, decimals = 1) {
    return parseFloat(num).toFixed(decimals);
}

// ============================================
// API CALLS
// ============================================
async function fetchData(endpoint) {
    try {
        const response = await fetch(endpoint);
        const data = await response.json();
        return data;
    } catch (error) {
        console.error('Erreur API:', error);
        showNotification('Erreur de connexion au serveur', 'danger');
        return null;
    }
}

async function fetchRealTimeData() {
    return fetchData('/api/donnees_temps_reel');
}

async function fetchTrendsData(period = 24) {
    return fetchData(`/api/donnees_historiques?periode=${period}`);
}

async function fetchOEEData(days = 30) {
    return fetchData(`/api/kpi?period=${days === 30 ? 'month' : days === 7 ? 'week' : 'day'}`);
}

async function fetchAlarms() {
    const ackFilter = currentFilters.acknowledged === 'pending' ? 'false' : 
                     currentFilters.acknowledged === 'acknowledged' ? 'true' : 'all';
    return fetchData(`/api/alarmes?acknowledged=${ackFilter}`);
}

async function acknowledgeAlarm(alarmId) {
    try {
        const response = await fetch(`/api/alarmes/${alarmId}/acknowledge`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user: currentUser?.username || 'operateur' })
        });
        const data = await response.json();
        if (data.success) {
            showNotification('Alarme acquittée', 'success');
            updateAlarms();
        }
        return data;
    } catch (error) {
        console.error('Erreur:', error);
        return null;
    }
}

async function acknowledgeAllAlarms() {
    try {
        const response = await fetch('/api/alarmes/acknowledge-all', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user: currentUser?.username || 'operateur' })
        });
        const data = await response.json();
        if (data.success) {
            showNotification('Toutes les alarmes acquittées', 'success');
            updateAlarms();
        }
        return data;
    } catch (error) {
        console.error('Erreur:', error);
        return null;
    }
}

async function emergencyStop() {
    try {
        const response = await fetch('/api/controle/emergency-stop', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });
        const data = await response.json();
        if (data.success) {
            showNotification('ARRÊT D\'URGENCE DÉCLENCHÉ', 'danger');
            updateRealTimeData();
        }
        return data;
    } catch (error) {
        console.error('Erreur:', error);
        return null;
    }
}

async function startLine() {
    try {
        const response = await fetch('/api/controle/start-lines', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ lignes: ['all'] })
        });
        const data = await response.json();
        if (data.success) {
            showNotification('Ligne démarrée', 'success');
            updateRealTimeData();
        }
        return data;
    } catch (error) {
        console.error('Erreur:', error);
        return null;
    }
}

// ============================================
// MISE À JOUR DE L'UI
// ============================================
function updateClock() {
    const now = new Date();
    document.getElementById('current-time').textContent = now.toLocaleTimeString('fr-FR');
    document.getElementById('current-date').textContent = now.toLocaleDateString('fr-FR', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
}

async function updateRealTimeData() {
    const data = await fetchRealTimeData();
    if (!data || !data.success) return;
    
    // Mettre à jour les KPI
    document.getElementById('kpi-production').textContent = Math.round(data.kpis.production).toLocaleString();
    document.getElementById('kpi-efficiency').textContent = formatNumber(data.kpis.efficacite) + '%';
    document.getElementById('kpi-alarms').textContent = data.alarmes_count;
    document.getElementById('kpi-availability').textContent = formatNumber(data.kpis.disponibilite) + '%';
    
    // Mettre à jour les badges
    document.getElementById('alarms-badge').textContent = data.alarmes_count;
    document.getElementById('sidebar-alarms-count').textContent = data.alarmes_count;
    document.getElementById('alarms-count').textContent = data.alarmes_count;
    
    // Mettre à jour les variables
    document.getElementById('current-temp').textContent = formatNumber(data.variables.temperature);
    document.getElementById('current-pressure').textContent = formatNumber(data.variables.pression);
    document.getElementById('current-flow').textContent = formatNumber(data.variables.debit);
    
    // Mettre à jour les tags
    document.getElementById('tag-temp').textContent = formatNumber(data.variables.temperature);
    document.getElementById('tag-pressure').textContent = formatNumber(data.variables.pression);
    document.getElementById('tag-flow').textContent = formatNumber(data.variables.debit);
    
    const now = new Date();
    const timeStr = now.toLocaleTimeString('fr-FR');
    document.getElementById('tag-temp-time').textContent = timeStr;
    document.getElementById('tag-pressure-time').textContent = timeStr;
    document.getElementById('tag-flow-time').textContent = timeStr;
    document.getElementById('tag-speed-time').textContent = timeStr;
    
    // Mettre à jour les progress bars
    const productionPercent = (data.kpis.production / 1200) * 100;
    document.getElementById('production-fill').style.width = Math.min(productionPercent, 100) + '%';
    document.getElementById('efficiency-fill').style.width = data.kpis.efficacite + '%';
    
    // Mettre à jour les métriques
    document.getElementById('metric-availability').textContent = formatNumber(data.kpis.disponibilite) + '%';
    document.getElementById('metric-performance').textContent = formatNumber(data.kpis.efficacite) + '%';
    document.getElementById('metric-quality').textContent = formatNumber(data.kpis.qualite) + '%';
    document.getElementById('metric-oee').textContent = formatNumber(data.kpis.oee) + '%';
    
    // Mettre à jour la liste des équipements
    updateEquipmentList(data.lignes);
}

function updateEquipmentList(lignes) {
    const container = document.getElementById('equipment-list');
    if (!container) return;
    
    if (!lignes || lignes.length === 0) {
        container.innerHTML = '<div class="equipment-loading"><i class="fas fa-spinner fa-spin"></i> Aucun équipement trouvé</div>';
        return;
    }
    
    container.innerHTML = lignes.map(ligne => `
        <div class="equipment-item ${ligne.status.toLowerCase()}">
            <div class="equipment-icon">
                <i class="fas ${getEquipmentIcon(ligne.status)}"></i>
            </div>
            <div class="equipment-info">
                <h4>${ligne.nom}</h4>
                <p>Ligne de production</p>
                <div class="equipment-stats">
                    <span><i class="fas fa-thermometer-half"></i> ${formatNumber(ligne.temperature)}°C</span>
                    <span><i class="fas fa-bolt"></i> ${formatNumber(ligne.puissance)} MW</span>
                    <span><i class="fas fa-tachometer-alt"></i> ${formatNumber(ligne.courant)} A</span>
                </div>
            </div>
            <div class="equipment-status">
                <span class="status-badge ${ligne.status.toLowerCase()}">${getStatusText(ligne.status)}</span>
                <div class="status-time">${ligne.fault_code ? `Défaut: ${ligne.fault_code}` : `Prod: ${formatNumber(ligne.production)}%`}</div>
            </div>
        </div>
    `).join('');
}

function getEquipmentIcon(status) {
    const icons = {
        'RUN': 'fa-play-circle',
        'STOP': 'fa-stop-circle',
        'FAULT': 'fa-exclamation-triangle',
        'MAINTENANCE': 'fa-tools',
        'STANDBY': 'fa-pause-circle'
    };
    return icons[status] || 'fa-question-circle';
}

function getStatusText(status) {
    const texts = {
        'RUN': 'FONCTION',
        'STOP': 'ARRÊT',
        'FAULT': 'DÉFAUT',
        'MAINTENANCE': 'MAINT.',
        'STANDBY': 'ATTENTE'
    };
    return texts[status] || status;
}

async function updateAlarms() {
    const data = await fetchAlarms();
    if (!data || !data.success) return;
    
    const alarms = data.alarmes;
    const container = document.getElementById('alarms-list');
    
    // Filtrer les alarmes
    let filteredAlarms = alarms;
    if (currentFilters.priority.length < 3) {
        filteredAlarms = alarms.filter(a => currentFilters.priority.includes(a.type));
    }
    
    if (filteredAlarms.length === 0) {
        container.innerHTML = '<div class="alarm-loading"><i class="fas fa-check-circle"></i> Aucune alarme active</div>';
    } else {
        container.innerHTML = filteredAlarms.map(alarme => `
            <div class="alarm-item ${alarme.type}" data-id="${alarme.id}">
                <div class="alarm-icon">
                    <i class="fas ${alarme.type === 'critical' ? 'fa-exclamation-triangle' : 'fa-exclamation-circle'}"></i>
                </div>
                <div class="alarm-content">
                    <h4>${alarme.message}</h4>
                    <p>${alarme.valeur ? `Valeur: ${alarme.valeur} / Seuil: ${alarme.seuil}` : ''}</p>
                    <div class="alarm-meta">
                        <span><i class="fas fa-clock"></i> ${formatDate(alarme.created_at)}</span>
                        ${alarme.ligne_id ? `<span><i class="fas fa-cogs"></i> Ligne ${alarme.ligne_id}</span>` : ''}
                    </div>
                </div>
                <button class="btn-alarm-ack" data-id="${alarme.id}" title="Acquitter">
                    <i class="fas fa-check"></i>
                </button>
            </div>
        `).join('');
        
        // Ajouter les événements d'acquittement
        document.querySelectorAll('.btn-alarm-ack').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const alarmId = btn.dataset.id;
                acknowledgeAlarm(alarmId);
            });
        });
    }
    
    // Mettre à jour les statistiques
    const criticalCount = alarms.filter(a => a.type === 'critical').length;
    const warningCount = alarms.filter(a => a.type === 'warning').length;
    const infoCount = alarms.filter(a => a.type === 'info').length;
    
    document.getElementById('stat-critical').textContent = criticalCount;
    document.getElementById('stat-warning').textContent = warningCount;
    document.getElementById('stat-info').textContent = infoCount;
    document.getElementById('critical-count').textContent = criticalCount;
    document.getElementById('warning-count').textContent = warningCount;
    document.getElementById('info-count').textContent = infoCount;
}

async function loadTrendsChart(period = 24) {
    const response = await fetch(`/api/graphique_tendances?periode=${period}`);
    const data = await response.json();
    
    if (data.success && data.graphique) {
        const graphData = JSON.parse(data.graphique);
        Plotly.newPlot('plotly-trend-chart', graphData.data, graphData.layout, {
            responsive: true,
            displayModeBar: false
        });
    }
}

async function loadOEEChart(days = 30) {
    const response = await fetch(`/api/graphique_oee?jours=${days}`);
    const data = await response.json();
    
    if (data.success && data.graphique) {
        const graphData = JSON.parse(data.graphique);
        Plotly.newPlot('plotly-oee-chart', graphData.data, graphData.layout, {
            responsive: true,
            displayModeBar: false
        });
    }
}

// ============================================
// GESTION DES INTERACTIONS
// ============================================
function setupNavigation() {
    const menuItems = document.querySelectorAll('.menu-item');
    const sections = ['dashboard-section', 'equipment-section', 'control-section', 
                     'trends-section', 'alarms-section', 'performance-section', 'opc-section'];
    
    menuItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const targetId = item.dataset.target;
            
            if (targetId && sections.includes(targetId)) {
                const targetElement = document.getElementById(targetId);
                if (targetElement) {
                    targetElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    
                    // Animation de highlight
                    targetElement.classList.add('highlight');
                    setTimeout(() => targetElement.classList.remove('highlight'), 800);
                }
            } else if (item.getAttribute('href') === '/lignes') {
                window.location.href = '/lignes';
            }
            
            // Mettre à jour la classe active
            menuItems.forEach(m => m.classList.remove('active'));
            item.classList.add('active');
        });
    });
}

function setupControls() {
    // Sidebar toggle
    const btnToggle = document.getElementById('btn-toggle-sidebar');
    const sidebar = document.getElementById('sidebar');
    if (btnToggle && sidebar) {
        btnToggle.addEventListener('click', () => {
            sidebar.classList.toggle('active');
        });
    }
    
    // Refresh button
    const btnRefresh = document.getElementById('btn-refresh-equipment');
    if (btnRefresh) {
        btnRefresh.addEventListener('click', () => {
            updateRealTimeData();
            showNotification('Données rafraîchies', 'success');
        });
    }
    
    // Acknowledge all alarms
    const btnAckAll = document.getElementById('btn-acknowledge-alarms');
    if (btnAckAll) {
        btnAckAll.addEventListener('click', () => {
            if (confirm('Acquitter toutes les alarmes ?')) {
                acknowledgeAllAlarms();
            }
        });
    }
    
    // Emergency stop
    const btnEmergency = document.getElementById('btn-emergency');
    if (btnEmergency) {
        btnEmergency.addEventListener('click', () => {
            if (confirm('⚠️ ARRÊT D\'URGENCE ⚠️\nVoulez-vous vraiment arrêter toutes les lignes ?')) {
                emergencyStop();
            }
        });
    }
    
    // Start line
    const btnStart = document.getElementById('btn-start');
    if (btnStart) {
        btnStart.addEventListener('click', () => {
            startLine();
        });
    }
    
    // Mode toggle
    const modeToggle = document.getElementById('mode-toggle');
    const modeLabel = document.getElementById('mode-label');
    if (modeToggle && modeLabel) {
        modeToggle.addEventListener('change', () => {
            modeLabel.textContent = modeToggle.checked ? 'Auto' : 'Manuel';
            showNotification(`Mode ${modeLabel.textContent}`, 'info');
        });
    }
    
    // Speed slider
    const speedSlider = document.getElementById('line-speed');
    const speedValue = document.getElementById('line-speed-value');
    if (speedSlider && speedValue) {
        speedSlider.addEventListener('input', () => {
            speedValue.textContent = speedSlider.value + '%';
        });
    }
    
    // Temperature controls
    const tempInc = document.getElementById('temp-inc');
    const tempDec = document.getElementById('temp-dec');
    const targetTemp = document.getElementById('target-temp');
    if (tempInc && tempDec && targetTemp) {
        tempInc.addEventListener('click', () => {
            targetTemp.value = parseInt(targetTemp.value) + 5;
        });
        tempDec.addEventListener('click', () => {
            targetTemp.value = Math.max(100, parseInt(targetTemp.value) - 5);
        });
    }
    
    // Pressure controls
    const pressInc = document.getElementById('press-inc');
    const pressDec = document.getElementById('press-dec');
    const targetPressure = document.getElementById('target-pressure');
    if (pressInc && pressDec && targetPressure) {
        pressInc.addEventListener('click', () => {
            targetPressure.value = parseInt(targetPressure.value) + 1;
        });
        pressDec.addEventListener('click', () => {
            targetPressure.value = Math.max(50, parseInt(targetPressure.value) - 1);
        });
    }
    
    // Trend period change
    const trendPeriod = document.getElementById('trend-period');
    if (trendPeriod) {
        trendPeriod.addEventListener('change', () => {
            loadTrendsChart(trendPeriod.value);
        });
    }
    
    // OEE period change
    const oeePeriod = document.getElementById('oee-period');
    if (oeePeriod) {
        oeePeriod.addEventListener('change', () => {
            loadOEEChart(oeePeriod.value);
        });
    }
    
    // Refresh trends button
    const btnRefreshTrends = document.getElementById('btn-refresh-trends');
    if (btnRefreshTrends) {
        btnRefreshTrends.addEventListener('click', () => {
            const period = document.getElementById('trend-period').value;
            loadTrendsChart(period);
            showNotification('Graphique des tendances mis à jour', 'success');
        });
    }
    
    // Fullscreen button
    const btnFullscreen = document.getElementById('btn-trend-fullscreen');
    if (btnFullscreen) {
        btnFullscreen.addEventListener('click', () => {
            const chart = document.getElementById('plotly-trend-chart');
            if (chart.requestFullscreen) {
                chart.requestFullscreen();
            }
        });
    }
}

function setupModals() {
    // Login modal
    const loginModal = document.getElementById('login-modal');
    const loginBtn = document.getElementById('btn-login-submit');
    
    if (loginBtn) {
        loginBtn.addEventListener('click', () => {
            const username = document.getElementById('login-username').value;
            const password = document.getElementById('login-password').value;
            const role = document.getElementById('login-role').value;
            
            if (username && password) {
                currentUser = { username, role };
                localStorage.setItem('scada_user', JSON.stringify(currentUser));
                
                document.getElementById('user-name').textContent = username;
                document.getElementById('config-username').textContent = username;
                document.getElementById('config-role').textContent = 
                    role === 'admin' ? 'Administrateur' : role === 'superviseur' ? 'Superviseur' : 'Opérateur';
                
                loginModal.classList.remove('active');
                showNotification(`Bienvenue ${username}`, 'success');
            } else {
                showNotification('Veuillez remplir tous les champs', 'warning');
            }
        });
    }
    
    // Check saved session
    const savedUser = localStorage.getItem('scada_user');
    if (savedUser && loginModal) {
        try {
            currentUser = JSON.parse(savedUser);
            loginModal.classList.remove('active');
            document.getElementById('user-name').textContent = currentUser.username;
            document.getElementById('config-username').textContent = currentUser.username;
        } catch (e) {}
    } else if (loginModal) {
        setTimeout(() => loginModal.classList.add('active'), 500);
    }
    
    // Alarm modal
    const btnAlarms = document.getElementById('btn-alarms');
    const alarmModal = document.getElementById('alarm-modal');
    const alarmModalClose = document.getElementById('alarm-modal-close');
    
    if (btnAlarms && alarmModal) {
        btnAlarms.addEventListener('click', () => {
            alarmModal.classList.add('active');
        });
        alarmModalClose.addEventListener('click', () => {
            alarmModal.classList.remove('active');
        });
        alarmModal.addEventListener('click', (e) => {
            if (e.target === alarmModal) alarmModal.classList.remove('active');
        });
    }
    
    // Config panel
    const btnOpenConfig = document.getElementById('btn-open-config');
    const configPanel = document.getElementById('config-panel');
    const btnCloseConfig = document.getElementById('btn-close-config');
    const btnSaveConfig = document.getElementById('btn-save-config');
    
    if (btnOpenConfig && configPanel) {
        btnOpenConfig.addEventListener('click', () => {
            configPanel.classList.add('active');
        });
        if (btnCloseConfig) {
            btnCloseConfig.addEventListener('click', () => {
                configPanel.classList.remove('active');
            });
        }
        if (btnSaveConfig) {
            btnSaveConfig.addEventListener('click', () => {
                const interval = document.getElementById('update-interval-config').value;
                updateInterval = parseInt(interval) * 1000;
                document.getElementById('update-interval').textContent = interval + 's';
                
                if (refreshTimer) clearInterval(refreshTimer);
                refreshTimer = setInterval(updateRealTimeData, updateInterval);
                
                configPanel.classList.remove('active');
                showNotification('Configuration sauvegardée', 'success');
            });
        }
    }
    
    // Filters panel
    const btnOpenFilters = document.getElementById('btn-open-filters');
    const filtersPanel = document.getElementById('filters-panel');
    const btnCloseFilters = document.getElementById('btn-close-filters');
    const btnApplyFilters = document.getElementById('btn-apply-filters');
    const btnResetFilters = document.getElementById('btn-reset-filters');
    
    if (btnOpenFilters && filtersPanel) {
        btnOpenFilters.addEventListener('click', () => {
            filtersPanel.classList.add('active');
        });
        if (btnCloseFilters) {
            btnCloseFilters.addEventListener('click', () => {
                filtersPanel.classList.remove('active');
            });
        }
        if (btnApplyFilters) {
            btnApplyFilters.addEventListener('click', () => {
                currentFilters.priority = [];
                if (document.getElementById('filter-critical').checked) currentFilters.priority.push('critical');
                if (document.getElementById('filter-warning').checked) currentFilters.priority.push('warning');
                
                currentFilters.acknowledged = document.getElementById('filter-acknowledged').value;
                
                updateAlarms();
                filtersPanel.classList.remove('active');
                showNotification('Filtres appliqués', 'success');
            });
        }
        if (btnResetFilters) {
            btnResetFilters.addEventListener('click', () => {
                document.getElementById('filter-critical').checked = true;
                document.getElementById('filter-warning').checked = true;
                document.getElementById('filter-acknowledged').value = 'pending';
                currentFilters = {
                    priority: ['critical', 'warning'],
                    acknowledged: 'pending'
                };
                updateAlarms();
                showNotification('Filtres réinitialisés', 'info');
            });
        }
    }
    
    // Logout
    const btnLogout = document.getElementById('btn-logout-action');
    if (btnLogout) {
        btnLogout.addEventListener('click', () => {
            localStorage.removeItem('scada_user');
            currentUser = null;
            loginModal.classList.add('active');
            showNotification('Déconnexion réussie', 'info');
        });
    }
    
    // User profile click
    const userProfile = document.getElementById('user-profile');
    if (userProfile && configPanel) {
        userProfile.addEventListener('click', () => {
            configPanel.classList.add('active');
        });
    }
}

function setupThemes() {
    const savedTheme = localStorage.getItem('scada_theme') || 'industrial-dark';
    document.body.classList.add(savedTheme);
    
    document.querySelectorAll('.theme-option').forEach(btn => {
        btn.addEventListener('click', () => {
            const theme = btn.dataset.theme;
            document.body.classList.remove('industrial-dark', 'industrial-light');
            document.body.classList.add(theme);
            localStorage.setItem('scada_theme', theme);
            
            document.querySelectorAll('.theme-option').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            showNotification(`Thème ${theme === 'industrial-dark' ? 'sombre' : 'clair'} appliqué`, 'success');
        });
    });
}

function setupExport() {
    document.querySelectorAll('.btn-export').forEach(btn => {
        btn.addEventListener('click', async () => {
            const format = btn.dataset.format;
            if (format === 'csv') {
                const data = await fetchRealTimeData();
                if (data && data.success) {
                    let csv = 'Variable,Valeur,Unité,Timestamp\n';
                    csv += `Production,${data.kpis.production},unités,${new Date().toISOString()}\n`;
                    csv += `Efficacité,${data.kpis.efficacite},%,${new Date().toISOString()}\n`;
                    csv += `Température,${data.variables.temperature},°C,${new Date().toISOString()}\n`;
                    csv += `Pression,${data.variables.pression},bar,${new Date().toISOString()}\n`;
                    csv += `Débit,${data.variables.debit},m³/h,${new Date().toISOString()}\n`;
                    
                    const blob = new Blob([csv], { type: 'text/csv' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `scada_export_${new Date().toISOString().slice(0,19)}.csv`;
                    a.click();
                    URL.revokeObjectURL(url);
                    showNotification('Export CSV terminé', 'success');
                }
            } else if (format === 'print') {
                window.print();
            }
        });
    });
}

function setupSearch() {
    const searchInput = document.getElementById('search-input');
    if (searchInput) {
        searchInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                const query = searchInput.value.toLowerCase();
                if (query) {
                    showNotification(`Recherche: "${query}" - Fonctionnalité à venir`, 'info');
                }
            }
        });
    }
}

// ============================================
// INITIALISATION
// ============================================
document.addEventListener('DOMContentLoaded', () => {
    // Horloge
    updateClock();
    setInterval(updateClock, 1000);
    
    // Chargement initial des données
    updateRealTimeData();
    updateAlarms();
    loadTrendsChart(24);
    loadOEEChart(30);
    
    // Configuration des intervalles
    refreshTimer = setInterval(updateRealTimeData, updateInterval);
    setInterval(updateAlarms, 10000);
    
    // Configuration des interactions
    setupNavigation();
    setupControls();
    setupModals();
    setupThemes();
    setupExport();
    setupSearch();
    
    console.log('SCADA HMI - Application initialisée');
});