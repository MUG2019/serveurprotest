/**
 * Configuration de la navigation de l'application
 */

import React from 'react';
import { Platform } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';

// Setup
import DeviceSetupScreen from '../screens/Setup/DeviceSetupScreen';

// Serveur
import TableSelectionScreen from '../screens/Server/TableSelectionScreen';
import MenuScreen from '../screens/Server/MenuScreen';
import CartScreen from '../screens/Server/CartScreen';
import ActiveOrdersScreen from '../screens/Server/ActiveOrdersScreen';
import BillSessionScreen from '../screens/Server/BillSessionScreen';
import TakeawayOrderScreen from '../screens/Server/TakeawayOrderScreen';

// Cuisine
import KitchenDashboardScreen from '../screens/Kitchen/KitchenDashboardScreen';

// Admin
import SettingsScreen from '../screens/Admin/SettingsScreen';
import RestaurantInfoScreen from '../screens/Admin/RestaurantInfoScreen';
import TablesManagementScreen from '../screens/Admin/TablesManagementScreen';
import MenuManagementScreen from '../screens/Admin/MenuManagementScreen';
import SalesHistoryScreen from '../screens/Admin/SalesHistoryScreen';

// Nouveaux ecrans Admin
import PaymentMethodsScreen from '../screens/Admin/PaymentMethodsScreen';
import CashManagementScreen from '../screens/Admin/CashManagementScreen';
import ExpensesScreen from '../screens/Admin/ExpensesScreen';
import ExpenseCategoriesScreen from '../screens/Admin/ExpenseCategoriesScreen';
import AlertsScreen from '../screens/Admin/AlertsScreen';
import AdminDashboardScreen from '../screens/Admin/AdminDashboardScreen';
import UsersManagementScreen from '../screens/Admin/UsersManagementScreen';
import CategoriesManagementScreen from '../screens/Admin/CategoriesManagementScreen';
import BackupsScreen from '../screens/Admin/BackupsScreen';
import AuditLogsScreen from '../screens/Admin/AuditLogsScreen';
import StaffPerformanceScreen from '../screens/Admin/StaffPerformanceScreen';
import ZonesManagementScreen from '../screens/Admin/ZonesManagementScreen';
import ConnectedDevicesScreen from '../screens/Admin/ConnectedDevicesScreen';
import FinanceScreen from '../screens/Admin/FinanceScreen';
import StockStatsScreen from '../screens/Admin/StockStatsScreen';

// Serveur - Paiement
import OrderPaymentScreen from '../screens/Server/OrderPaymentScreen';

// Login
import LoginScreen from '../screens/LoginScreen';

// Stock Manager
import {
  StockDashboardScreen,
  IngredientsScreen,
  StockEntryScreen,
  StockMovementsScreen,
  LowStockScreen,
  StockInventoryScreen,
  StockCashScreen,
  StockPurchasesScreen,
  StockPurchaseDetailScreen,
  StockOutputScreen,
  StockOutputsScreen,
  StockOutputDetailScreen,
  SuppliersScreen,
  StockWasteScreen,
  ExpiringBatchesScreen,
  PurchaseOrdersScreen,
  SupplierReturnsScreen,
  SupplierEvaluationsScreen,
  StockAnalyticsScreen,
  StockValuationScreen,
  StockBudgetScreen,
  StockLocationsScreen,
  StockNotificationsScreen,
  StockAlertsScreen,
  UnitConversionsScreen,
  SeasonalProfilesScreen,
  IngredientCategoriesScreen,
  StockAuditLogScreen,
  BatchesScreen,
  RecipesScreen,
  FoodCostScreen,
  QualityCheckScreen,
  PurchaseApprovalsScreen,
  AutoPurchaseOrdersScreen,
  BarcodeScanScreen,
  StockPDFExportScreen,
  StockKPIDashboardScreen,
  PackagingUnitsScreen,
  SupplierPriceComparisonScreen,
  DynamicThresholdsScreen,
  ComparativeDashboardScreen,
  OfflineModeScreen,
  PushNotificationsScreen,
} from '../screens/Stock';

// Admin Stock Audit
import StockAuditScreen from '../screens/Admin/StockAuditScreen';

// Profile
import {
  ProfileScreen,
  EditProfileScreen,
  ChangePasswordScreen,
} from '../screens/Profile';

import colors from '../theme/colors';
import { isSmallScreen, screenHeight } from '../utils/responsive';

const Stack = createStackNavigator();
const Tab = createBottomTabNavigator();

/**
 * Navigation pour les serveurs
 */
const ServerNavigator = ({ onLogout, currentUser }) => (
  <Stack.Navigator
    screenOptions={{
      headerShown: false,
    }}
  >
    <Stack.Screen name="TableSelection">
      {(props) => <TableSelectionScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="Menu">
      {(props) => <MenuScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="Cart">
      {(props) => <CartScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="ActiveOrders">
      {(props) => <ActiveOrdersScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="OrderPayment">
      {(props) => <OrderPaymentScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="BillSession">
      {(props) => <BillSessionScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="TakeawayOrders">
      {(props) => <TakeawayOrderScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    {/* Profil */}
    <Stack.Screen name="Profile">
      {(props) => <ProfileScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="EditProfile">
      {(props) => <EditProfileScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="ChangePassword">
      {(props) => <ChangePasswordScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
  </Stack.Navigator>
);

/**
 * Tabs pour Admin - utilise SafeAreaInsets pour gérer la navigation Android
 */
const AdminTabNavigator = ({ onLogout, currentUser }) => {
  const insets = useSafeAreaInsets();

  // Hauteur de base + inset bottom pour éviter la barre de navigation Android
  const tabBarHeight = 60 + insets.bottom;
  const tabBarPaddingBottom = 8 + insets.bottom;

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textLight,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: tabBarHeight,
          paddingBottom: tabBarPaddingBottom,
          paddingTop: 8,
        },
        tabBarLabelStyle: {
          fontSize: isSmallScreen ? 9 : 11,
          marginBottom: 4,
        },
        tabBarIconStyle: {
          marginTop: 4,
        },
      }}
    >
      <Tab.Screen
        name="Dashboard"
        options={{
          tabBarLabel: 'Dashboard',
          tabBarIcon: ({ color, focused }) => (
            <Feather name="grid" size={isSmallScreen ? 20 : 22} color={color} />
          ),
        }}
      >
        {(props) => <AdminDashboardScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
      </Tab.Screen>
      <Tab.Screen
        name="SalesHistory"
        options={{
          tabBarLabel: 'Ventes',
          tabBarIcon: ({ color, focused }) => (
            <Feather name="trending-up" size={isSmallScreen ? 20 : 22} color={color} />
          ),
        }}
      >
        {(props) => <SalesHistoryScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
      </Tab.Screen>
      <Tab.Screen
        name="CashManagement"
        options={{
          tabBarLabel: 'Caisse',
          tabBarIcon: ({ color, focused }) => (
            <Feather name="briefcase" size={isSmallScreen ? 20 : 22} color={color} />
          ),
        }}
      >
        {(props) => <CashManagementScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
      </Tab.Screen>
      <Tab.Screen
        name="MenuManagement"
        options={{
          tabBarLabel: 'Menu',
          tabBarIcon: ({ color, focused }) => (
            <Feather name="book-open" size={isSmallScreen ? 20 : 22} color={color} />
          ),
        }}
      >
        {(props) => <MenuManagementScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
      </Tab.Screen>
      <Tab.Screen
        name="Settings"
        options={{
          tabBarLabel: 'Plus',
          tabBarIcon: ({ color, focused }) => (
            <Feather name="more-horizontal" size={isSmallScreen ? 20 : 22} color={color} />
          ),
        }}
      >
        {(props) => <SettingsScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
      </Tab.Screen>
    </Tab.Navigator>
  );
};

/**
 * Stack Navigator Admin (pour ecrans supplementaires)
 */
const AdminStackNavigator = ({ onLogout, currentUser }) => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="AdminTabs">
      {(props) => <AdminTabNavigator {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="RestaurantInfo">
      {(props) => <RestaurantInfoScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="TablesManagement">
      {(props) => <TablesManagementScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="PaymentMethods">
      {(props) => <PaymentMethodsScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="Expenses">
      {(props) => <ExpensesScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="ExpenseCategories">
      {(props) => <ExpenseCategoriesScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="Alerts">
      {(props) => <AlertsScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="UsersManagement">
      {(props) => <UsersManagementScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="CategoriesManagement">
      {(props) => <CategoriesManagementScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="Backups">
      {(props) => <BackupsScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="AuditLogs">
      {(props) => <AuditLogsScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="StaffPerformance">
      {(props) => <StaffPerformanceScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="ZonesManagement">
      {(props) => <ZonesManagementScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="ConnectedDevices">
      {(props) => <ConnectedDevicesScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    {/* Statistiques Stock (lecture seule pour Admin) */}
    <Stack.Screen name="StockStats">
      {(props) => <StockStatsScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    {/* Audit Stock pour Admin */}
    <Stack.Screen name="StockAudit">
      {(props) => <StockAuditScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="Finance">
      {(props) => <FinanceScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    {/* Profil */}
    <Stack.Screen name="Profile">
      {(props) => <ProfileScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="EditProfile">
      {(props) => <EditProfileScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="ChangePassword">
      {(props) => <ChangePasswordScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
  </Stack.Navigator>
);

/**
 * Navigation pour le gestionnaire de stock
 */
const StockManagerNavigator = ({ onLogout, currentUser }) => (
  <Stack.Navigator
    screenOptions={{
      headerShown: false,
    }}
  >
    <Stack.Screen name="StockDashboard">
      {(props) => <StockDashboardScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="Ingredients">
      {(props) => <IngredientsScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="StockEntry">
      {(props) => <StockEntryScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="StockMovements">
      {(props) => <StockMovementsScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="LowStock">
      {(props) => <LowStockScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="StockInventory">
      {(props) => <StockInventoryScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="StockCash">
      {(props) => <StockCashScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="StockPurchases">
      {(props) => <StockPurchasesScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="StockPurchaseDetail">
      {(props) => <StockPurchaseDetailScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="StockOutput">
      {(props) => <StockOutputScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="StockOutputs">
      {(props) => <StockOutputsScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="StockOutputDetail">
      {(props) => <StockOutputDetailScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    {/* Nouveaux écrans de gestion avancée */}
    <Stack.Screen name="Suppliers">
      {(props) => <SuppliersScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="StockWaste">
      {(props) => <StockWasteScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="ExpiringBatches">
      {(props) => <ExpiringBatchesScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    {/* Écrans pro */}
    <Stack.Screen name="PurchaseOrders">
      {(props) => <PurchaseOrdersScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="SupplierReturns">
      {(props) => <SupplierReturnsScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="SupplierEvaluations">
      {(props) => <SupplierEvaluationsScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="StockAnalytics">
      {(props) => <StockAnalyticsScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="StockValuation">
      {(props) => <StockValuationScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="StockBudget">
      {(props) => <StockBudgetScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="StockLocations">
      {(props) => <StockLocationsScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="StockNotifications">
      {(props) => <StockNotificationsScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="StockAlerts">
      {(props) => <StockAlertsScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="UnitConversions">
      {(props) => <UnitConversionsScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="SeasonalProfiles">
      {(props) => <SeasonalProfilesScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="IngredientCategories">
      {(props) => <IngredientCategoriesScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="StockAuditLog">
      {(props) => <StockAuditLogScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    {/* Nouveaux écrans V3 */}
    <Stack.Screen name="Batches">
      {(props) => <BatchesScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="Recipes">
      {(props) => <RecipesScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="FoodCost">
      {(props) => <FoodCostScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="QualityCheck">
      {(props) => <QualityCheckScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="PurchaseApprovals">
      {(props) => <PurchaseApprovalsScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="AutoPurchaseOrders">
      {(props) => <AutoPurchaseOrdersScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="BarcodeScan">
      {(props) => <BarcodeScanScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="StockPDFExport">
      {(props) => <StockPDFExportScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="StockKPIDashboard">
      {(props) => <StockKPIDashboardScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="PackagingUnits">
      {(props) => <PackagingUnitsScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="SupplierPriceComparison">
      {(props) => <SupplierPriceComparisonScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="DynamicThresholds">
      {(props) => <DynamicThresholdsScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="ComparativeDashboard">
      {(props) => <ComparativeDashboardScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="OfflineMode">
      {(props) => <OfflineModeScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="PushNotifications">
      {(props) => <PushNotificationsScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    {/* Profil */}
    <Stack.Screen name="Profile">
      {(props) => <ProfileScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="EditProfile">
      {(props) => <EditProfileScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="ChangePassword">
      {(props) => <ChangePasswordScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
  </Stack.Navigator>
);

/**
 * Navigation pour la cuisine
 */
const KitchenNavigator = ({ onLogout, currentUser }) => (
  <Stack.Navigator
    screenOptions={{
      headerShown: false,
    }}
  >
    <Stack.Screen name="KitchenDashboard">
      {(props) => <KitchenDashboardScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    {/* Profil */}
    <Stack.Screen name="Profile">
      {(props) => <ProfileScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="EditProfile">
      {(props) => <EditProfileScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
    <Stack.Screen name="ChangePassword">
      {(props) => <ChangePasswordScreen {...props} onLogout={onLogout} currentUser={currentUser} />}
    </Stack.Screen>
  </Stack.Navigator>
);

/**
 * Navigation principale basée sur le rôle de l'utilisateur
 */
const MainTabNavigator = ({ userRole, onLogout, currentUser }) => {
  // Navigation basée sur le rôle de l'utilisateur connecté
  if (userRole === 'server') {
    return <ServerNavigator onLogout={onLogout} currentUser={currentUser} />;
  }

  if (userRole === 'kitchen') {
    return <KitchenNavigator onLogout={onLogout} currentUser={currentUser} />;
  }

  if (userRole === 'stock_manager') {
    return <StockManagerNavigator onLogout={onLogout} currentUser={currentUser} />;
  }

  // Pour les admins (ou rôle non reconnu), navigation complete
  return <AdminStackNavigator onLogout={onLogout} currentUser={currentUser} />;
};

/**
 * Navigation principale de l'application
 * La navigation est basée sur le rôle de l'utilisateur connecté, pas sur le type d'appareil
 */
const AppNavigator = ({ isConfigured, userRole, currentUser, onConfigurationComplete, onLoginSuccess, onLogout }) => {
  return (
    <NavigationContainer>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
        }}
      >
        {!isConfigured ? (
          <Stack.Screen name="Setup">
            {(props) => <DeviceSetupScreen {...props} onConfigurationComplete={onConfigurationComplete} />}
          </Stack.Screen>
        ) : !currentUser ? (
          <Stack.Screen name="Login">
            {(props) => <LoginScreen {...props} onLoginSuccess={onLoginSuccess} />}
          </Stack.Screen>
        ) : (
          <Stack.Screen name="Main">
            {() => <MainTabNavigator userRole={userRole} onLogout={onLogout} currentUser={currentUser} />}
          </Stack.Screen>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};

export default AppNavigator;
