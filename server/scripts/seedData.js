/**
 * Script de peuplement de la base de données avec des données de démonstration
 * Crée des catégories et des articles de menu
 */

const DatabaseService = require('../src/services/databaseService');
const { v4: uuidv4 } = require('uuid');

const DB_PATH = process.env.DB_PATH || './database.sqlite';

console.log('🌱 Peuplement de la base de données...');

try {
  const db = new DatabaseService(DB_PATH);

  // Créer les catégories
  console.log('\n📂 Création des catégories...');
  const categories = [
    { name: 'Entrées', icon: '🥗', sort_order: 1 },
    { name: 'Plats', icon: '🍝', sort_order: 2 },
    { name: 'Accompagnements', icon: '🍟', sort_order: 3 },
    { name: 'Boissons', icon: '🥤', sort_order: 4 },
    { name: 'Desserts', icon: '🍰', sort_order: 5 }
  ];

  categories.forEach(cat => {
    db.createCategory({ ...cat, id: uuidv4() });
    console.log(`  ✓ ${cat.icon} ${cat.name}`);
  });

  // Créer les articles de menu
  console.log('\n🍽️  Création des articles de menu...');

  const menuItems = [
    // Entrées
    { name: 'Salade César', category: 'Entrées', price: 8.50, description: 'Salade romaine, croûtons, parmesan, sauce César' },
    { name: 'Salade Niçoise', category: 'Entrées', price: 9.00, description: 'Thon, œufs, olives, tomates, haricots verts' },
    { name: 'Soupe du jour', category: 'Entrées', price: 6.50, description: 'Soupe fraîche préparée quotidiennement' },
    { name: 'Carpaccio de bœuf', category: 'Entrées', price: 11.00, description: 'Fines tranches de bœuf, roquette, parmesan, citron' },
    { name: 'Bruschetta', category: 'Entrées', price: 7.00, description: 'Pain grillé, tomates, basilic, huile d\'olive' },

    // Plats
    { name: 'Pizza Margherita', category: 'Plats', price: 12.00, description: 'Tomate, mozzarella, basilic' },
    { name: 'Pizza Reine', category: 'Plats', price: 13.50, description: 'Tomate, mozzarella, jambon, champignons' },
    { name: 'Pizza 4 Fromages', category: 'Plats', price: 14.00, description: 'Mozzarella, gorgonzola, chèvre, parmesan' },
    { name: 'Pizza Végétarienne', category: 'Plats', price: 13.00, description: 'Tomate, mozzarella, légumes grillés' },
    { name: 'Pâtes Carbonara', category: 'Plats', price: 13.00, description: 'Pâtes, lardons, crème, parmesan, œuf' },
    { name: 'Pâtes Bolognaise', category: 'Plats', price: 12.50, description: 'Pâtes, sauce bolognaise maison' },
    { name: 'Lasagnes', category: 'Plats', price: 14.00, description: 'Lasagnes maison à la viande' },
    { name: 'Burger Classique', category: 'Plats', price: 13.50, description: 'Bœuf, salade, tomate, oignon, cornichon, sauce' },
    { name: 'Burger Bacon', category: 'Plats', price: 15.00, description: 'Bœuf, bacon, cheddar, sauce BBQ' },
    { name: 'Burger Végétarien', category: 'Plats', price: 12.50, description: 'Steak végétal, crudités, sauce' },
    { name: 'Steak Frites', category: 'Plats', price: 16.00, description: 'Entrecôte 250g, frites maison' },
    { name: 'Poulet Rôti', category: 'Plats', price: 14.50, description: 'Demi-poulet rôti, pommes de terre' },

    // Accompagnements
    { name: 'Frites', category: 'Accompagnements', price: 4.00, description: 'Frites fraîches maison' },
    { name: 'Salade verte', category: 'Accompagnements', price: 3.50, description: 'Salade de saison' },
    { name: 'Légumes grillés', category: 'Accompagnements', price: 5.00, description: 'Assortiment de légumes de saison grillés' },
    { name: 'Riz', category: 'Accompagnements', price: 3.00, description: 'Riz basmati' },
    { name: 'Purée', category: 'Accompagnements', price: 3.50, description: 'Purée maison' },

    // Boissons
    { name: 'Coca-Cola', category: 'Boissons', price: 3.50, description: '33cl' },
    { name: 'Coca-Cola Zero', category: 'Boissons', price: 3.50, description: '33cl' },
    { name: 'Orangina', category: 'Boissons', price: 3.50, description: '33cl' },
    { name: 'Ice Tea', category: 'Boissons', price: 3.50, description: '33cl' },
    { name: 'Eau minérale', category: 'Boissons', price: 2.50, description: '50cl' },
    { name: 'Eau pétillante', category: 'Boissons', price: 3.00, description: '50cl' },
    { name: 'Jus d\'orange', category: 'Boissons', price: 4.00, description: 'Pressé frais 25cl' },
    { name: 'Café', category: 'Boissons', price: 2.00, description: 'Expresso' },
    { name: 'Cappuccino', category: 'Boissons', price: 3.50, description: 'Café, lait, mousse' },
    { name: 'Thé', category: 'Boissons', price: 2.50, description: 'Sélection de thés' },

    // Desserts
    { name: 'Tiramisu', category: 'Desserts', price: 6.50, description: 'Tiramisu maison' },
    { name: 'Panna Cotta', category: 'Desserts', price: 6.00, description: 'Panna cotta aux fruits rouges' },
    { name: 'Mousse au chocolat', category: 'Desserts', price: 5.50, description: 'Mousse au chocolat maison' },
    { name: 'Tarte au citron', category: 'Desserts', price: 6.00, description: 'Tarte au citron meringuée' },
    { name: 'Fondant au chocolat', category: 'Desserts', price: 7.00, description: 'Fondant au chocolat, cœur coulant' },
    { name: 'Salade de fruits', category: 'Desserts', price: 5.00, description: 'Fruits frais de saison' },
    { name: 'Glace vanille', category: 'Desserts', price: 4.50, description: '2 boules' },
    { name: 'Glace chocolat', category: 'Desserts', price: 4.50, description: '2 boules' },
    { name: 'Glace fraise', category: 'Desserts', price: 4.50, description: '2 boules' }
  ];

  menuItems.forEach((item, index) => {
    db.createMenuItem({
      ...item,
      id: uuidv4(),
      sort_order: index,
      available: 1,
      created_at: Date.now(),
      updated_at: Date.now()
    });
  });

  console.log(`✅ ${menuItems.length} articles de menu créés`);

  db.close();

  console.log('\n✅ Base de données peuplée avec succès!');
  console.log('💡 Vous pouvez maintenant démarrer le serveur avec "npm start"');

} catch (error) {
  console.error('\n❌ Erreur lors du peuplement:', error);
  process.exit(1);
}
