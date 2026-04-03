# reset_db.py
import os
import sqlite3

# Supprimer l'ancienne base
db_file = 'scada.db'
if os.path.exists(db_file):
    os.remove(db_file)
    print(f"✅ Ancienne base supprimée: {db_file}")

# Laisser Flask la recréer au prochain démarrage
print("✅ Base supprimée. Relance 'python app.py' pour la recréer.")