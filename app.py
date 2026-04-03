"""
Application SCADA HMI - Serveur Flask avec base de données SQLite
Version corrigée - Gestion des erreurs de base de données
"""
import os
import json
import random
from datetime import datetime, timedelta
from flask import Flask, render_template, jsonify, request, send_from_directory
from flask_sqlalchemy import SQLAlchemy
from flask_cors import CORS
from sqlalchemy import func, desc
import numpy as np
import plotly
import plotly.graph_objs as go

# Configuration de l'application
app = Flask(__name__, static_folder='static', template_folder='templates')
app.config['SECRET_KEY'] = 'scada_hmi_secret_key_2024'

# Utilisation de SQLite (pas besoin de MySQL)
basedir = os.path.abspath(os.path.dirname(__file__))
db_path = os.path.join(basedir, 'scada.db')
app.config['SQLALCHEMY_DATABASE_URI'] = f'sqlite:///{db_path}'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['JSON_AS_ASCII'] = False

# Initialisation des extensions
db = SQLAlchemy(app)
CORS(app)

# ============================================
# MODÈLES DE BASE DE DONNÉES
# ============================================

class Utilisateur(db.Model):
    """Table des utilisateurs"""
    __tablename__ = 'utilisateurs'
    
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(50), unique=True, nullable=False)
    password = db.Column(db.String(200), nullable=False)
    role = db.Column(db.String(20), default='operateur')
    email = db.Column(db.String(100))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    last_login = db.Column(db.DateTime)
    
    def to_dict(self):
        return {
            'id': self.id,
            'username': self.username,
            'role': self.role,
            'email': self.email,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }

class LigneProduction(db.Model):
    """Table des lignes de production"""
    __tablename__ = 'lignes_production'
    
    id = db.Column(db.Integer, primary_key=True)
    nom = db.Column(db.String(50), nullable=False)
    status = db.Column(db.String(20), default='STOP')
    production = db.Column(db.Float, default=0)
    puissance = db.Column(db.Float, default=0)
    courant = db.Column(db.Float, default=0)
    temperature = db.Column(db.Float, default=25)
    fault_code = db.Column(db.String(10))
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    def to_dict(self):
        return {
            'id': self.id,
            'nom': self.nom,
            'status': self.status,
            'production': self.production,
            'puissance': self.puissance,
            'courant': self.courant,
            'temperature': self.temperature,
            'fault_code': self.fault_code,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }

class DonneeHistorique(db.Model):
    """Table des données historiques"""
    __tablename__ = 'donnees_historiques'
    
    id = db.Column(db.Integer, primary_key=True)
    ligne_id = db.Column(db.Integer, db.ForeignKey('lignes_production.id'))
    temperature = db.Column(db.Float)
    pression = db.Column(db.Float)
    debit = db.Column(db.Float)
    production = db.Column(db.Float)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)
    
    def to_dict(self):
        return {
            'id': self.id,
            'ligne_id': self.ligne_id,
            'temperature': self.temperature,
            'pression': self.pression,
            'debit': self.debit,
            'production': self.production,
            'timestamp': self.timestamp.isoformat() if self.timestamp else None
        }

class Alarme(db.Model):
    """Table des alarmes"""
    __tablename__ = 'alarmes'
    
    id = db.Column(db.Integer, primary_key=True)
    ligne_id = db.Column(db.Integer, db.ForeignKey('lignes_production.id'))
    type = db.Column(db.String(20))  # critical, warning, info
    message = db.Column(db.String(200))
    valeur = db.Column(db.Float)
    seuil = db.Column(db.Float)
    acknowledged = db.Column(db.Boolean, default=False)
    acknowledged_by = db.Column(db.String(50))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    acknowledged_at = db.Column(db.DateTime)
    
    def to_dict(self):
        return {
            'id': self.id,
            'ligne_id': self.ligne_id,
            'type': self.type,
            'message': self.message,
            'valeur': self.valeur,
            'seuil': self.seuil,
            'acknowledged': self.acknowledged,
            'acknowledged_by': self.acknowledged_by,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }

class KPIMetrics(db.Model):
    """Table des KPI"""
    __tablename__ = 'kpi_metrics'
    
    id = db.Column(db.Integer, primary_key=True)
    production_shift = db.Column(db.Float, default=0)
    efficacite = db.Column(db.Float, default=0)
    disponibilite = db.Column(db.Float, default=0)
    qualite = db.Column(db.Float, default=0)
    oee = db.Column(db.Float, default=0)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)
    
    def to_dict(self):
        return {
            'id': self.id,
            'production_shift': self.production_shift,
            'efficacite': self.efficacite,
            'disponibilite': self.disponibilite,
            'qualite': self.qualite,
            'oee': self.oee,
            'timestamp': self.timestamp.isoformat() if self.timestamp else None
        }

# ============================================
# FONCTIONS UTILITAIRES
# ============================================

def generate_donnees_simulees():
    """Génère des données simulées pour le système SCADA"""
    return {
        'temperature': round(random.uniform(50, 95), 1),
        'pression': round(random.uniform(120, 185), 1),
        'debit': round(random.uniform(35, 55), 1),
        'production': round(random.uniform(800, 1400), 0),
        'efficacite': round(random.uniform(80, 98), 1),
        'disponibilite': round(random.uniform(90, 99), 1),
        'qualite': round(random.uniform(92, 99), 1)
    }

def calculer_oee(disponibilite, performance, qualite):
    """Calcule l'OEE (Overall Equipment Effectiveness)"""
    return round((disponibilite / 100) * (performance / 100) * (qualite / 100) * 100, 1)

# ============================================
# ROUTES PRINCIPALES
# ============================================

@app.route('/')
def index():
    """Page d'accueil - Tableau de bord SCADA"""
    return render_template('index.html')

@app.route('/lignes')
def lignes():
    """Page des lignes de production"""
    return render_template('lignes.html')

@app.route('/dashboard')
def dashboard():
    """Tableau de bord détaillé"""
    return render_template('dashboard.html')

# ============================================
# API ROUTES
# ============================================

@app.route('/api/donnees_temps_reel')
def get_donnees_temps_reel():
    """Récupère les données en temps réel"""
    donnees = generate_donnees_simulees()
    
    # Récupérer les lignes de la base de données
    lignes = LigneProduction.query.all()
    lignes_data = [ligne.to_dict() for ligne in lignes]
    
    # Récupérer les alarmes actives
    alarmes_actives = Alarme.query.filter_by(acknowledged=False).order_by(Alarme.created_at.desc()).limit(10).all()
    
    return jsonify({
        'success': True,
        'timestamp': datetime.now().isoformat(),
        'kpis': {
            'production': donnees['production'],
            'efficacite': donnees['efficacite'],
            'disponibilite': donnees['disponibilite'],
            'qualite': donnees['qualite'],
            'oee': calculer_oee(donnees['efficacite'], donnees['disponibilite'], donnees['qualite'])
        },
        'variables': {
            'temperature': donnees['temperature'],
            'pression': donnees['pression'],
            'debit': donnees['debit']
        },
        'lignes': lignes_data,
        'alarmes': [alarme.to_dict() for alarme in alarmes_actives],
        'alarmes_count': len(alarmes_actives)
    })

@app.route('/api/donnees_historiques')
def get_donnees_historiques():
    """Récupère les données historiques pour les graphiques"""
    periode = request.args.get('periode', '24')  # heures
    ligne_id = request.args.get('ligne_id', None)
    
    # Calculer la date de début
    debut = datetime.now() - timedelta(hours=int(periode))
    
    query = DonneeHistorique.query.filter(DonneeHistorique.timestamp >= debut)
    
    if ligne_id:
        query = query.filter_by(ligne_id=int(ligne_id))
    
    donnees = query.order_by(DonneeHistorique.timestamp.asc()).all()
    
    return jsonify({
        'success': True,
        'donnees': [d.to_dict() for d in donnees]
    })

@app.route('/api/graphique_tendances')
def get_graphique_tendances():
    """Génère un graphique des tendances avec Plotly"""
    periode = request.args.get('periode', '24')
    debut = datetime.now() - timedelta(hours=int(periode))
    
    donnees = DonneeHistorique.query.filter(
        DonneeHistorique.timestamp >= debut
    ).order_by(DonneeHistorique.timestamp.asc()).all()
    
    if not donnees:
        # Générer des données simulées si la base est vide
        dates = [datetime.now() - timedelta(hours=i) for i in range(int(periode), 0, -1)]
        temperatures = [60 + np.sin(i/10)*15 + random.uniform(-2, 2) for i in range(int(periode))]
        pressions = [140 + np.cos(i/8)*20 + random.uniform(-3, 3) for i in range(int(periode))]
        debits = [45 + np.sin(i/12)*8 + random.uniform(-1, 1) for i in range(int(periode))]
    else:
        dates = [d.timestamp for d in donnees]
        temperatures = [d.temperature for d in donnees]
        pressions = [d.pression for d in donnees]
        debits = [d.debit for d in donnees]
    
    # Créer le graphique avec Plotly
    fig = go.Figure()
    
    fig.add_trace(go.Scatter(
        x=dates,
        y=temperatures,
        name='Température (°C)',
        line=dict(color='#E53E3E', width=2),
        fill='tozeroy',
        fillcolor='rgba(229, 62, 62, 0.1)'
    ))
    
    fig.add_trace(go.Scatter(
        x=dates,
        y=pressions,
        name='Pression (bar)',
        line=dict(color='#3182CE', width=2),
        fill='tozeroy',
        fillcolor='rgba(49, 130, 206, 0.1)'
    ))
    
    fig.add_trace(go.Scatter(
        x=dates,
        y=debits,
        name='Débit (m³/h)',
        line=dict(color='#38A169', width=2),
        fill='tozeroy',
        fillcolor='rgba(56, 161, 105, 0.1)'
    ))
    
    fig.update_layout(
        title='Tendances des Variables',
        xaxis_title='Temps',
        yaxis_title='Valeur',
        template='plotly_dark',
        hovermode='x unified',
        legend=dict(
            orientation="h",
            yanchor="bottom",
            y=1.02,
            xanchor="right",
            x=1
        ),
        plot_bgcolor='rgba(13, 40, 66, 0.5)',
        paper_bgcolor='rgba(13, 40, 66, 0)',
        height=400
    )
    
    graph_json = json.dumps(fig, cls=plotly.utils.PlotlyJSONEncoder)
    return jsonify({'success': True, 'graphique': graph_json})

@app.route('/api/graphique_oee')
def get_graphique_oee():
    """Génère un graphique de l'OEE"""
    jours = request.args.get('jours', 7)
    
    debut = datetime.now() - timedelta(days=int(jours))
    
    kpis = KPIMetrics.query.filter(KPIMetrics.timestamp >= debut).order_by(KPIMetrics.timestamp.asc()).all()
    
    if not kpis:
        # Données simulées
        dates = [datetime.now() - timedelta(days=i) for i in range(int(jours), 0, -1)]
        oee_values = [75 + np.sin(i/5)*12 + random.uniform(-3, 3) for i in range(int(jours))]
        disponibilite = [88 + np.cos(i/4)*8 + random.uniform(-2, 2) for i in range(int(jours))]
        performance = [82 + np.sin(i/6)*10 + random.uniform(-2, 2) for i in range(int(jours))]
        qualite = [90 + np.sin(i/7)*6 + random.uniform(-1, 1) for i in range(int(jours))]
    else:
        dates = [k.timestamp for k in kpis]
        oee_values = [k.oee for k in kpis]
        disponibilite = [k.disponibilite for k in kpis]
        performance = [k.efficacite for k in kpis]
        qualite = [k.qualite for k in kpis]
    
    fig = go.Figure()
    
    fig.add_trace(go.Bar(
        name='Disponibilité',
        x=dates,
        y=disponibilite,
        marker_color='#60A5FA'
    ))
    
    fig.add_trace(go.Bar(
        name='Performance',
        x=dates,
        y=performance,
        marker_color='#F59E0B'
    ))
    
    fig.add_trace(go.Bar(
        name='Qualité',
        x=dates,
        y=qualite,
        marker_color='#34D399'
    ))
    
    fig.add_trace(go.Scatter(
        name='OEE Global',
        x=dates,
        y=oee_values,
        mode='lines+markers',
        line=dict(color='#E94560', width=3),
        marker=dict(size=8)
    ))
    
    fig.update_layout(
        title='Performance OEE',
        xaxis_title='Date',
        yaxis_title='Pourcentage (%)',
        template='plotly_dark',
        barmode='group',
        hovermode='x unified',
        plot_bgcolor='rgba(13, 40, 66, 0.5)',
        paper_bgcolor='rgba(13, 40, 66, 0)',
        height=350
    )
    
    graph_json = json.dumps(fig, cls=plotly.utils.PlotlyJSONEncoder)
    return jsonify({'success': True, 'graphique': graph_json})

@app.route('/api/lignes')
def get_lignes():
    """Récupère toutes les lignes de production"""
    lignes = LigneProduction.query.all()
    return jsonify({
        'success': True,
        'lignes': [ligne.to_dict() for ligne in lignes]
    })

@app.route('/api/lignes/<int:ligne_id>', methods=['PUT'])
def update_ligne(ligne_id):
    """Met à jour une ligne de production"""
    ligne = LigneProduction.query.get_or_404(ligne_id)
    data = request.json
    
    if 'status' in data:
        ligne.status = data['status']
    if 'production' in data:
        ligne.production = data['production']
    if 'puissance' in data:
        ligne.puissance = data['puissance']
    if 'courant' in data:
        ligne.courant = data['courant']
    if 'temperature' in data:
        ligne.temperature = data['temperature']
    if 'fault_code' in data:
        ligne.fault_code = data['fault_code']
    
    ligne.updated_at = datetime.utcnow()
    db.session.commit()
    
    # Créer une entrée dans l'historique
    historique = DonneeHistorique(
        ligne_id=ligne.id,
        temperature=ligne.temperature,
        pression=0,
        debit=0,
        production=ligne.production
    )
    db.session.add(historique)
    db.session.commit()
    
    return jsonify({'success': True, 'ligne': ligne.to_dict()})

@app.route('/api/alarmes')
def get_alarmes():
    """Récupère les alarmes"""
    acknowledged = request.args.get('acknowledged', 'false')
    
    query = Alarme.query
    if acknowledged == 'false':
        query = query.filter_by(acknowledged=False)
    elif acknowledged == 'true':
        query = query.filter_by(acknowledged=True)
    
    alarmes = query.order_by(Alarme.created_at.desc()).limit(50).all()
    
    return jsonify({
        'success': True,
        'alarmes': [alarme.to_dict() for alarme in alarmes]
    })

@app.route('/api/alarmes/<int:alarme_id>/acknowledge', methods=['POST'])
def acknowledge_alarme(alarme_id):
    """Acquitte une alarme"""
    alarme = Alarme.query.get_or_404(alarme_id)
    data = request.json
    
    alarme.acknowledged = True
    alarme.acknowledged_by = data.get('user', 'operateur')
    alarme.acknowledged_at = datetime.utcnow()
    db.session.commit()
    
    return jsonify({'success': True, 'alarme': alarme.to_dict()})

@app.route('/api/alarmes/acknowledge-all', methods=['POST'])
def acknowledge_all_alarmes():
    """Acquitte toutes les alarmes"""
    data = request.json
    Alarme.query.filter_by(acknowledged=False).update({
        'acknowledged': True,
        'acknowledged_by': data.get('user', 'operateur'),
        'acknowledged_at': datetime.utcnow()
    })
    db.session.commit()
    
    return jsonify({'success': True})

@app.route('/api/kpi')
def get_kpi():
    """Récupère les KPI"""
    period = request.args.get('period', 'day')
    
    if period == 'day':
        debut = datetime.now() - timedelta(days=1)
    elif period == 'week':
        debut = datetime.now() - timedelta(weeks=1)
    elif period == 'month':
        debut = datetime.now() - timedelta(days=30)
    else:
        debut = datetime.now() - timedelta(days=1)
    
    kpis = KPIMetrics.query.filter(KPIMetrics.timestamp >= debut).order_by(KPIMetrics.timestamp.asc()).all()
    
    return jsonify({
        'success': True,
        'kpis': [kpi.to_dict() for kpi in kpis]
    })

@app.route('/api/controle/emergency-stop', methods=['POST'])
def emergency_stop():
    """Arrêt d'urgence - Arrête toutes les lignes"""
    LigneProduction.query.update({'status': 'STOP', 'production': 0, 'puissance': 0})
    db.session.commit()
    
    # Créer une alarme d'urgence
    alarme = Alarme(
        type='critical',
        message='ARRÊT D\'URGENCE - Toutes les lignes arrêtées',
        acknowledged=False
    )
    db.session.add(alarme)
    db.session.commit()
    
    return jsonify({'success': True, 'message': 'Arrêt d\'urgence déclenché'})

@app.route('/api/controle/start-lines', methods=['POST'])
def start_lines():
    """Démarre les lignes sélectionnées"""
    lignes = request.json.get('lignes', [])
    
    if not lignes or 'all' in lignes:
        LigneProduction.query.update({'status': 'RUN'})
    else:
        for ligne_id in lignes:
            ligne = LigneProduction.query.get(ligne_id)
            if ligne:
                ligne.status = 'RUN'
    
    db.session.commit()
    return jsonify({'success': True, 'message': 'Lignes démarrées'})

# ============================================
# ROUTES STATIQUES
# ============================================

@app.route('/static/<path:filename>')
def serve_static(filename):
    """Sert les fichiers statiques"""
    return send_from_directory('static', filename)

# ============================================
# INITIALISATION DE LA BASE DE DONNÉES
# ============================================

def init_database():
    """Initialise la base de données avec des données de test"""
    try:
        # Vérifier si la base existe déjà avec des données
        if os.path.exists(db_path) and LigneProduction.query.count() > 0:
            print("Base de données déjà existante et non vide. Conservation des données.")
            return
    except Exception:
        pass
    
    try:
        # Créer les tables si elles n'existent pas
        db.create_all()
        print("Tables créées avec succès")
    except Exception as e:
        print(f"Erreur lors de la création des tables: {e}")
        return
    
    # Vérifier si des données existent déjà
    if LigneProduction.query.count() > 0:
        print("Des données existent déjà. Pas d'initialisation.")
        return
    
    print("Initialisation de la base de données avec des données de test...")
    
    # Créer les lignes de production
    lignes = [
        LigneProduction(nom='Ligne 1', status='RUN', production=95, puissance=150, courant=420, temperature=65),
        LigneProduction(nom='Ligne 2', status='RUN', production=88, puissance=145, courant=410, temperature=62),
        LigneProduction(nom='Ligne 3', status='STOP', production=0, puissance=0, courant=0, temperature=28),
        LigneProduction(nom='Ligne 4', status='FAULT', production=0, puissance=0, courant=0, temperature=85, fault_code='E-101'),
        LigneProduction(nom='Ligne 5', status='RUN', production=92, puissance=148, courant=415, temperature=60),
        LigneProduction(nom='Ligne 6', status='MAINTENANCE', production=0, puissance=0, courant=0, temperature=32),
        LigneProduction(nom='Ligne 7', status='RUN', production=96, puissance=152, courant=425, temperature=63),
        LigneProduction(nom='Ligne 8', status='STANDBY', production=0, puissance=0, courant=5, temperature=35)
    ]
    
    for ligne in lignes:
        db.session.add(ligne)
    print(f"{len(lignes)} lignes créées")
    
    # Créer un utilisateur par défaut
    utilisateur = Utilisateur(
        username='admin',
        password='admin123',
        role='admin',
        email='admin@scada.local'
    )
    db.session.add(utilisateur)
    
    utilisateur2 = Utilisateur(
        username='operateur',
        password='operateur123',
        role='operateur',
        email='operateur@scada.local'
    )
    db.session.add(utilisateur2)
    print("Utilisateurs créés")
    
    # Créer quelques KPI initiaux
    for i in range(30):
        kpi = KPIMetrics(
            production_shift=random.uniform(1000, 1400),
            efficacite=random.uniform(82, 96),
            disponibilite=random.uniform(90, 99),
            qualite=random.uniform(92, 98),
            oee=random.uniform(75, 88),
            timestamp=datetime.now() - timedelta(hours=i)
        )
        db.session.add(kpi)
    print("KPI créés")
    
    # Créer quelques données historiques
    for ligne in lignes:
        for i in range(72):
            historique = DonneeHistorique(
                ligne_id=ligne.id,
                temperature=ligne.temperature + random.uniform(-10, 10),
                pression=140 + random.uniform(-20, 20),
                debit=45 + random.uniform(-5, 5),
                production=ligne.production + random.uniform(-10, 10),
                timestamp=datetime.now() - timedelta(hours=i)
            )
            db.session.add(historique)
    print("Données historiques créées")
    
    # Créer quelques alarmes
    alarmes = [
        Alarme(ligne_id=1, type='critical', message='Pression critique détectée', valeur=182, seuil=175),
        Alarme(ligne_id=2, type='warning', message='Température élevée', valeur=95, seuil=90),
        Alarme(ligne_id=4, type='critical', message='Défaut moteur', valeur=0, seuil=0),
        Alarme(ligne_id=5, type='warning', message='Usure détectée', valeur=85, seuil=80)
    ]
    
    for alarme in alarmes:
        db.session.add(alarme)
    print("Alarmes créées")
    
    try:
        db.session.commit()
        print("Base de données initialisée avec succès!")
    except Exception as e:
        db.session.rollback()
        print(f"Erreur lors de l'insertion des données: {e}")

# ============================================
# LANCEMENT DE L'APPLICATION
# ============================================

if __name__ == '__main__':
    with app.app_context():
        init_database()
    print("\n" + "="*50)
    print("Serveur SCADA HMI démarré!")
    print("Accédez à: http://localhost:5000")
    print("Identifiants: admin / admin123")
    print("="*50 + "\n")
    app.run(debug=True, host='0.0.0.0', port=5000)