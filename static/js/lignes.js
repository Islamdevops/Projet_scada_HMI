/**
 * SCADA HMI - Gestion des lignes de production
 * Version 3.0
 */

class LignesManager {
    constructor() {
        this.initializeElements();
        this.initializeEvents();
        this.initializeSystem();
        this.startAutoRefresh();
    }
    
    initializeElements() {
        this.lignesGrid = document.getElementById('lignesGrid');
        this.currentTime = document.getElementById('currentTime');
        this.refreshBtn = document.getElementById('refreshBtn');
        this.totalProduction = document.getElementById('totalProduction');
        this.systemEfficiency = document.getElementById('systemEfficiency');
        this.productionHours = document.getElementById('productionHours');
        this.lastMaintenance = document.getElementById('lastMaintenance');
        this.lastUpdate = document.getElementById('lastUpdate');
        this.activeAlarms = document.getElementById('activeAlarms');
        this.startAllBtn = document.getElementById('startAllBtn');
        this.stopAllBtn = document.getElementById('stopAllBtn');
        this.resetFaultsBtn = document.getElementById('resetFaultsBtn');
        
        // Modal
        this.modal = document.getElementById('lineDetailModal');
        this.modalCloseBtn = document.getElementById('modalCloseBtn');
        this.modalLineTitle = document.getElementById('modalLineTitle');
        this.modalStatus = document.getElementById('modalStatus');
        this.modalProduction = document.getElementById('modalProduction');
        this.modalPower = document.getElementById('modalPower');
        this.modalCurrent = document.getElementById('modalCurrent');
        this.modalTemperature = document.getElementById('modalTemperature');
        this.modalActions = document.getElementById('modalActions');
        
        this.selectedLine = null;
    }
    
    initializeEvents() {
        this.refreshBtn.addEventListener('click', () => this.loadData());
        window.addEventListener('systemStateUpdated', () => this.loadData());
        
        this.startAllBtn.addEventListener('click', () => this.startAllLines());
        this.stopAllBtn.addEventListener('click', () => this.stopAllLines());
        this.resetFaultsBtn.addEventListener('click', () => this.resetAllFaults());
        
        this.modalCloseBtn.addEventListener('click', () => this.closeModal());
        this.modal.addEventListener('click', (e) => {
            if (e.target === this.modal) this.closeModal();
        });
        
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') this.closeModal();
        });
    }
    
    initializeSystem() {
        this.updateClock();
        setInterval(() => this.updateClock(), 1000);
        this.loadData();
    }
    
    updateClock() {
        const now = new Date();
        const timeString = now.toLocaleTimeString('fr-FR');
        const dateString = now.toLocaleDateString('fr-FR', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
        this.currentTime.textContent = `${dateString} - ${timeString}`;
    }
    
    async loadData() {
        try {
            const response = await fetch('/api/lignes');
            const data = await response.json();
            
            if (data.success) {
                this.updateLignesGrid(data.lignes);
                this.updateSystemStats(data.lignes);
                this.updateAlarmCount(data.lignes);
                
                const updateTime = new Date();
                this.lastUpdate.textContent = updateTime.toLocaleTimeString('fr-FR');
            }
        } catch (error) {
            console.error('Erreur chargement:', error);
            this.showNotification('Erreur de chargement des données', 'error');
        }
    }
    
    updateLignesGrid(lignes) {
        if (!this.lignesGrid) return;
        
        if (!lignes || lignes.length === 0) {
            this.lignesGrid.innerHTML = '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> Aucune ligne trouvée</div>';
            return;
        }
        
        this.lignesGrid.innerHTML = lignes.map(ligne => this.createLigneCard(ligne)).join('');
        
        // Ajouter les événements de clic
        document.querySelectorAll('.ligne-card').forEach(card => {
            const lineId = card.dataset.id;
            const line = lignes.find(l => l.id == lineId);
            if (line) {
                card.addEventListener('click', () => this.showLineDetails(line));
            }
        });
    }
    
    createLigneCard(ligne) {
        const statusClass = ligne.status.toLowerCase();
        const tempColor = this.getTemperatureColor(ligne.temperature);
        const icon = this.getStatusIcon(ligne.status);
        
        return `
            <div class="ligne-card ${statusClass}" data-id="${ligne.id}">
                <div class="ligne-header">
                    <div class="ligne-title">
                        <i class="${icon}"></i>
                        <span>${ligne.nom}</span>
                    </div>
                    <div class="status-badge ${statusClass}">${this.getStatusText(ligne.status)}</div>
                </div>
                
                <div class="ligne-stats">
                    <div class="ligne-stat">
                        <label>Production</label>
                        <div class="value ${ligne.production > 90 ? 'green' : ligne.production > 70 ? 'orange' : 'red'}">
                            ${ligne.production}%
                        </div>
                        <div class="progress-bar">
                            <div class="progress-fill" style="width: ${ligne.production}%"></div>
                        </div>
                    </div>
                    
                    <div class="ligne-stat">
                        <label>Puissance</label>
                        <div class="value green">${ligne.puissance} MW</div>
                    </div>
                    
                    <div class="ligne-stat">
                        <label>Courant</label>
                        <div class="value ${ligne.courant > 400 ? 'yellow' : 'green'}">${ligne.courant} A</div>
                    </div>
                    
                    <div class="ligne-stat">
                        <label>Température</label>
                        <div class="value ${tempColor}">${ligne.temperature}°C</div>
                    </div>
                </div>
                
                ${ligne.fault_code ? `
                    <div class="fault-info">
                        <i class="fas fa-exclamation-circle"></i>
                        Code Défaut: <strong>${ligne.fault_code}</strong>
                    </div>
                ` : ''}
            </div>
        `;
    }
    
    updateSystemStats(lignes) {
        if (!lignes || lignes.length === 0) return;
        
        const totalPower = lignes.reduce((sum, l) => sum + (l.puissance || 0), 0);
        const runningCount = lignes.filter(l => l.status === 'RUN').length;
        const avgEfficiency = lignes.filter(l => l.status === 'RUN').reduce((sum, l) => sum + (l.production || 0), 0) / (runningCount || 1);
        
        this.totalProduction.textContent = `${Math.round(totalPower)} MW`;
        this.systemEfficiency.textContent = `${Math.round(avgEfficiency)}%`;
    }
    
    updateAlarmCount(lignes) {
        const faults = lignes.filter(l => l.status === 'FAULT').length;
        this.activeAlarms.textContent = faults;
        
        const alarmIndicator = document.querySelector('.alarm-indicator');
        if (alarmIndicator) {
            if (faults > 0) {
                alarmIndicator.style.animation = 'pulse 1s infinite';
            } else {
                alarmIndicator.style.animation = 'none';
            }
        }
    }
    
    showLineDetails(line) {
        this.selectedLine = line;
        
        this.modalLineTitle.textContent = `Détails - ${line.nom}`;
        this.modalStatus.textContent = this.getStatusText(line.status);
        this.modalStatus.className = `status-badge ${line.status.toLowerCase()}`;
        this.modalProduction.textContent = `${line.production}%`;
        this.modalPower.textContent = `${line.puissance} MW`;
        this.modalCurrent.textContent = `${line.courant} A`;
        this.modalTemperature.textContent = `${line.temperature}°C`;
        
        this.updateModalActions(line.status);
        
        this.modal.classList.add('active');
    }
    
    updateModalActions(status) {
        if (!this.modalActions) return;
        
        this.modalActions.innerHTML = '';
        
        const actions = [
            { 
                text: 'Démarrer', 
                class: 'btn-run', 
                icon: 'fas fa-play',
                visible: ['STOP', 'STANDBY'].includes(status),
                action: () => this.changeLineStatus('RUN')
            },
            { 
                text: 'Arrêter', 
                class: 'btn-stop', 
                icon: 'fas fa-stop',
                visible: ['RUN', 'STANDBY'].includes(status),
                action: () => this.changeLineStatus('STOP')
            },
            { 
                text: 'Maintenance', 
                class: 'btn-reset', 
                icon: 'fas fa-tools',
                visible: ['RUN', 'STOP', 'FAULT'].includes(status),
                action: () => this.changeLineStatus('MAINTENANCE')
            },
            { 
                text: 'Réinitialiser Défaut', 
                class: 'btn-reset', 
                icon: 'fas fa-redo',
                visible: status === 'FAULT',
                action: () => this.resetLineFault()
            }
        ];
        
        actions.forEach(action => {
            if (action.visible) {
                const btn = document.createElement('button');
                btn.className = `btn ${action.class}`;
                btn.innerHTML = `<i class="${action.icon}"></i> ${action.text}`;
                btn.addEventListener('click', action.action);
                this.modalActions.appendChild(btn);
            }
        });
    }
    
    async changeLineStatus(newStatus) {
        if (!this.selectedLine) return;
        
        try {
            const response = await fetch(`/api/lignes/${this.selectedLine.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: newStatus })
            });
            const data = await response.json();
            
            if (data.success) {
                this.showNotification(`Ligne ${this.selectedLine.nom} passée en ${this.getStatusText(newStatus)}`, 'success');
                this.closeModal();
                this.loadData();
            }
        } catch (error) {
            console.error('Erreur:', error);
            this.showNotification('Erreur lors du changement de statut', 'error');
        }
    }
    
    async resetLineFault() {
        if (!this.selectedLine) return;
        
        try {
            const response = await fetch(`/api/lignes/${this.selectedLine.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: 'STOP', fault_code: null })
            });
            const data = await response.json();
            
            if (data.success) {
                this.showNotification(`Défaut réinitialisé sur ${this.selectedLine.nom}`, 'success');
                this.closeModal();
                this.loadData();
            }
        } catch (error) {
            console.error('Erreur:', error);
            this.showNotification('Erreur lors de la réinitialisation', 'error');
        }
    }
    
    async startAllLines() {
        try {
            const response = await fetch('/api/controle/start-lines', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ lignes: ['all'] })
            });
            const data = await response.json();
            
            if (data.success) {
                this.showNotification('Toutes les lignes ont été démarrées', 'success');
                this.loadData();
            }
        } catch (error) {
            console.error('Erreur:', error);
            this.showNotification('Erreur lors du démarrage', 'error');
        }
    }
    
    async stopAllLines() {
        try {
            const response = await fetch('/api/controle/emergency-stop', {
                method: 'POST'
            });
            const data = await response.json();
            
            if (data.success) {
                this.showNotification('Toutes les lignes ont été arrêtées', 'success');
                this.loadData();
            }
        } catch (error) {
            console.error('Erreur:', error);
            this.showNotification('Erreur lors de l\'arrêt', 'error');
        }
    }
    
    async resetAllFaults() {
        try {
            const lignes = await this.fetchLignes();
            for (const ligne of lignes) {
                if (ligne.status === 'FAULT') {
                    await fetch(`/api/lignes/${ligne.id}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ status: 'STOP', fault_code: null })
                    });
                }
            }
            this.showNotification('Tous les défauts ont été réinitialisés', 'success');
            this.loadData();
        } catch (error) {
            console.error('Erreur:', error);
            this.showNotification('Erreur lors de la réinitialisation', 'error');
        }
    }
    
    async fetchLignes() {
        try {
            const response = await fetch('/api/lignes');
            const data = await response.json();
            return data.success ? data.lignes : [];
        } catch (error) {
            return [];
        }
    }
    
    closeModal() {
        this.modal.classList.remove('active');
        this.selectedLine = null;
    }
    
    getStatusIcon(status) {
        const icons = {
            'RUN': 'fas fa-play-circle',
            'STOP': 'fas fa-stop-circle',
            'FAULT': 'fas fa-exclamation-circle',
            'MAINTENANCE': 'fas fa-tools',
            'STANDBY': 'fas fa-pause-circle'
        };
        return icons[status] || 'fas fa-question-circle';
    }
    
    getStatusText(status) {
        const texts = {
            'RUN': 'FONCTION',
            'STOP': 'ARRÊT',
            'FAULT': 'DÉFAUT',
            'MAINTENANCE': 'MAINT.',
            'STANDBY': 'ATTENTE'
        };
        return texts[status] || status;
    }
    
    getTemperatureColor(temp) {
        if (temp <= 40) return 'green';
        if (temp <= 70) return 'orange';
        return 'red';
    }
    
    showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.innerHTML = `
            <i class="fas fa-${type === 'error' ? 'exclamation-triangle' : type === 'success' ? 'check-circle' : 'info-circle'}"></i>
            <span>${message}</span>
        `;
        
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 12px 20px;
            background: ${type === 'error' ? '#e53e3e' : type === 'success' ? '#38a169' : '#4299e1'};
            color: white;
            border-radius: 8px;
            display: flex;
            align-items: center;
            gap: 10px;
            z-index: 10000;
            animation: slideIn 0.3s ease;
        `;
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.style.animation = 'slideOut 0.3s ease';
            setTimeout(() => notification.remove(), 300);
        }, 3000);
    }
    
    startAutoRefresh() {
        setInterval(() => this.loadData(), 30000);
    }
}

// Initialisation
document.addEventListener('DOMContentLoaded', () => {
    new LignesManager();
    
    const style = document.createElement('style');
    style.textContent = `
        @keyframes slideIn {
            from { transform: translateX(100%); opacity: 0; }
            to { transform: translateX(0); opacity: 1; }
        }
        @keyframes slideOut {
            from { transform: translateX(0); opacity: 1; }
            to { transform: translateX(100%); opacity: 0; }
        }
    `;
    document.head.appendChild(style);
});