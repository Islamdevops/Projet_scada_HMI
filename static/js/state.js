/**
 * SCADA HMI - Gestion d'état partagé
 * Version 3.0
 */

class SystemState {
    constructor() {
        this.state = {
            lignes: {},
            systeme: {
                totalProduction: 0,
                efficacite: 0,
                disponibilite: 0,
                qualite: 0,
                oee: 0
            },
            lastUpdate: new Date().toISOString()
        };
        
        this.loadFromStorage();
        this.initDefaultData();
    }
    
    initDefaultData() {
        if (Object.keys(this.state.lignes).length === 0) {
            this.state.lignes = {
                'Ligne 1': { status: 'RUN', production: 95, puissance: 150, courant: 420, temperature: 65 },
                'Ligne 2': { status: 'RUN', production: 88, puissance: 145, courant: 410, temperature: 62 },
                'Ligne 3': { status: 'STOP', production: 0, puissance: 0, courant: 0, temperature: 28 },
                'Ligne 4': { status: 'FAULT', production: 0, puissance: 0, courant: 0, temperature: 85, faultCode: 'E-101' },
                'Ligne 5': { status: 'RUN', production: 92, puissance: 148, courant: 415, temperature: 60 },
                'Ligne 6': { status: 'MAINTENANCE', production: 0, puissance: 0, courant: 0, temperature: 32 },
                'Ligne 7': { status: 'RUN', production: 96, puissance: 152, courant: 425, temperature: 63 },
                'Ligne 8': { status: 'STANDBY', production: 0, puissance: 0, courant: 5, temperature: 35 }
            };
            
            this.state.systeme = {
                totalProduction: 371,
                efficacite: 87.4,
                disponibilite: 94.7,
                qualite: 95.6,
                oee: 80.1
            };
            
            this.saveToStorage();
        }
    }
    
    saveToStorage() {
        try {
            localStorage.setItem('systemState', JSON.stringify(this.state));
        } catch (e) {
            console.warn('Erreur sauvegarde:', e);
        }
    }
    
    loadFromStorage() {
        try {
            const saved = localStorage.getItem('systemState');
            if (saved) {
                this.state = JSON.parse(saved);
            }
        } catch (e) {
            console.warn('Erreur chargement:', e);
        }
    }
    
    updateLigne(id, updates) {
        if (this.state.lignes[id]) {
            Object.assign(this.state.lignes[id], updates);
            this.state.lastUpdate = new Date().toISOString();
            this.saveToStorage();
            this.dispatchUpdateEvent();
        }
    }
    
    getAllLignes() {
        return this.state.lignes;
    }
    
    getSystemStats() {
        return this.state.systeme;
    }
    
    getLastUpdate() {
        return this.state.lastUpdate;
    }
    
    dispatchUpdateEvent() {
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('systemStateUpdated'));
        }
    }
}

// Instance globale
if (typeof window !== 'undefined') {
    window.systemState = new SystemState();
}